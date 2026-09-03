// @vitest-environment node

import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  AccountStatus,
  FlightPlanStatus,
  PublicationStatus,
  Simulator,
  SupportTicketSeverity,
  SupportTicketType,
  UserRole,
} from "@/generated/prisma/client";

import {
  adminAnnouncementSchema,
  createAdminAnnouncement,
  createAdminRelease,
  transitionAdminAnnouncement,
  transitionAdminRelease,
  updateAdminAnnouncement,
  updateAdminRelease,
} from "./admin";
import { getAchievements } from "./achievements";
import {
  authenticateRequest,
  loginUser,
  requireAdmin,
  type AuthenticatedRequest,
} from "./auth";
import { getCurrentDownload, getPublishedAnnouncements } from "./content";
import { getDatabase } from "./db";
import { closeServerRedis, getServerRedis } from "./redis-client";
import { getNotificationFeed, markAllNotificationsRead } from "./notifications";
import {
  listContentRevisions,
  rollbackContentRevision,
} from "./admin-revisions";
import {
  getUserSettings,
  updateNotificationPreferences,
  updatePrivacyPreferences,
} from "./preferences";
import { hashPassword } from "./security";
import { createContactTicket } from "./support";
import { persistTicketMessageWithQuota } from "./tickets";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const testTargetIsSafe = Boolean(
  testDatabaseUrl && /(?:test|schema=auth_test)/i.test(testDatabaseUrl),
);

process.env.DATABASE_URL =
  testDatabaseUrl ?? "postgresql://test:test@localhost:5432/avl_network_test";
process.env.AUTH_ACCESS_TOKEN_SECRET ??=
  "integration-access-secret-with-at-least-32-characters";
process.env.AUTH_TOKEN_HASH_SECRET ??=
  "integration-token-hash-secret-with-32-characters";
process.env.NETWORK_TICKET_HASH_SECRET ??=
  "integration-network-ticket-secret-with-32-characters";
process.env.AUTH_ISSUER ??= "avl-network-integration";
process.env.APP_URL ??= "http://localhost:3000";
process.env.MAIL_TRANSPORT ??= "development";

const content = [
  {
    heading: "Operational notice",
    paragraphs: ["This is persisted structured content for integration tests."],
    bullets: ["No raw markup is stored."],
  },
];

describe.skipIf(!testTargetIsSafe)("live content integration", () => {
  const database = getDatabase();

  afterEach(() => vi.unstubAllGlobals());

  async function signedInUser(
    email: string,
    role: UserRole = UserRole.PILOT,
  ): Promise<{ auth: AuthenticatedRequest; request: Request }> {
    await database.user.create({
      data: {
        email,
        passwordHash: await hashPassword("Flightdeck2026!"),
        status: AccountStatus.ACTIVE,
        role,
        emailVerifiedAt: new Date(),
        rulesAcceptedAt: new Date(),
        profile: {
          create: {
            realName: "Integration Pilot",
            displayName: email.split("@")[0]!,
            countryCode: "TR",
            preferredSimulator: Simulator.MSFS_2024,
          },
        },
      },
    });
    const login = await loginUser(
      { email, password: "Flightdeck2026!", rememberMe: false },
      "WEB",
      "127.0.0.41",
      "vitest",
    );
    const request = new Request("http://localhost:3000/api/v1/test", {
      headers: { authorization: `Bearer ${login.issued.accessToken}` },
    });
    return {
      auth: await authenticateRequest(request, ["web"]),
      request,
    };
  }

  beforeEach(async () => {
    await (await getServerRedis()).flushDb();
    await database.contentRevision.deleteMany();
    await database.notification.deleteMany();
    await database.announcement.deleteMany();
    await database.clientRelease.deleteMany();
    await database.faqArticle.deleteMany();
    await database.supportTicket.deleteMany();
    await database.auditLog.deleteMany();
    await database.rateLimitBucket.deleteMany();
    await database.user.deleteMany();
    await database.clientPolicy.update({
      where: { id: "avlpilot-stable" },
      data: {
        minimumVersion: "0.9.0",
        latestVersion: "0.9.0",
        downloadUrl: null,
      },
    });
  });

  afterAll(async () => {
    await closeServerRedis();
    await database.$disconnect();
  });

  it("keeps drafts private and creates notification reads in one published lifecycle", async () => {
    const { auth } = await signedInUser(
      "admin-content@live-content-test.invalid",
      UserRole.STAFF_ADMIN,
    );
    const draft = await createAdminAnnouncement(auth, {
      sourceLocale: "en",
      slug: "integration-release-notice",
      title: "Integration release notice",
      excerpt:
        "A persisted integration announcement used to verify visibility.",
      category: "network",
      author: "AVL Network Operations",
      featured: false,
      content,
    });

    expect(
      (await getPublishedAnnouncements({ page: 1, pageSize: 20 })).items,
    ).toHaveLength(0);
    await database.announcement.update({
      where: { id: draft.id },
      data: { translationStatus: "APPROVED" },
    });
    const published = await transitionAdminAnnouncement(
      auth,
      draft.id,
      "publish",
      draft.revision,
    );
    expect(
      (await getPublishedAnnouncements({ page: 1, pageSize: 20 })).items[0],
    ).toMatchObject({ slug: "integration-release-notice" });
    expect(await getNotificationFeed(auth.user.id)).toMatchObject({
      unreadCount: 1,
    });

    const read = await markAllNotificationsRead(auth.user.id);
    expect(read.unreadCount).toBe(0);
    expect(await database.announcementRead.count()).toBe(1);
    expect(await database.notificationRead.count()).toBe(1);

    const archived = await transitionAdminAnnouncement(
      auth,
      draft.id,
      "archive",
      published.revision,
    );
    expect(
      (await getPublishedAnnouncements({ page: 1, pageSize: 20 })).items,
    ).toHaveLength(0);
    await expect(
      updateAdminAnnouncement(auth, draft.id, {
        revision: archived.revision,
        title: "Cannot be changed",
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(await listContentRevisions("announcement", draft.id)).toMatchObject([
      { revision: archived.revision, action: "ARCHIVE" },
      { revision: published.revision, action: "PUBLISH" },
      { revision: draft.revision, action: "CREATE" },
    ]);
    const restored = await rollbackContentRevision(
      auth,
      "announcement",
      draft.id,
      {
        revision: draft.revision,
        expectedRevision: archived.revision,
      },
    );
    expect(restored).toMatchObject({
      title: "Integration release notice",
      status: PublicationStatus.DRAFT,
      revision: archived.revision + 1,
    });
  });

  it("serializes concurrent ticket attachment quota checks", async () => {
    const { auth } = await signedInUser(
      "ticket-quota@live-content-test.invalid",
    );
    const ticket = await database.supportTicket.create({
      data: {
        reference: "AVL-TICKET-QUOTA",
        userId: auth.user.id,
        requesterName: "Quota Pilot",
        requesterEmail: auth.user.email,
        type: SupportTicketType.ISSUE,
        severity: SupportTicketSeverity.NORMAL,
        subject: "Concurrent attachment quota",
        body: "Verify that concurrent replies cannot exceed the ticket quota.",
        messages: {
          create: {
            authorUserId: auth.user.id,
            body: "Existing attachments",
            attachments: {
              create: Array.from({ length: 9 }, (_, index) => ({
                objectKey: `tickets/${index}/existing.png`,
                contentType: "image/png",
                byteLength: 128,
                width: 8,
                height: 8,
              })),
            },
          },
        },
      },
    });

    const createReply = (suffix: string) =>
      persistTicketMessageWithQuota({
        ticketId: ticket.id,
        authorUserId: auth.user.id,
        body: `Concurrent reply ${suffix}`,
        internal: false,
        uploaded: [
          {
            objectKey: `tickets/${ticket.id}/${suffix}.png`,
            contentType: "image/png",
            byteLength: 128,
            width: 8,
            height: 8,
          },
        ],
      });
    const results = await Promise.allSettled([
      createReply("one"),
      createReply("two"),
    ]);

    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(
      1,
    );
    expect(results.filter(({ status }) => status === "rejected")).toHaveLength(
      1,
    );
    await expect(
      database.ticketAttachment.count({
        where: { message: { ticketId: ticket.id } },
      }),
    ).resolves.toBe(10);
  });

  it("persists pilot preferences and rechecks the current database role", async () => {
    const { auth, request } = await signedInUser(
      "pilot-role@live-content-test.invalid",
    );
    await expect(requireAdmin(request)).rejects.toMatchObject({ status: 403 });

    await updateNotificationPreferences(auth, {
      networkAnnouncements: false,
      clientUpdates: true,
      operationsNotices: false,
      communityDigest: true,
    });
    await updatePrivacyPreferences(auth, {
      profileDiscoverable: false,
      showFlightStatistics: true,
      showFlightHistory: true,
    });
    expect(await getUserSettings(auth)).toMatchObject({
      notifications: {
        networkAnnouncements: false,
        clientUpdates: true,
        operationsNotices: false,
        communityDigest: true,
      },
      privacy: {
        profileDiscoverable: false,
        showFlightStatistics: true,
        showFlightHistory: true,
      },
    });

    await database.user.update({
      where: { id: auth.user.id },
      data: { role: UserRole.STAFF_ADMIN },
    });
    expect((await requireAdmin(request)).user.role).toBe(UserRole.STAFF_ADMIN);
  });

  it("rate-limits support by normalized email without placing message or email in audit metadata", async () => {
    const request = new Request("http://localhost:3000/api/v1/support/contact");
    const input = {
      name: "Support Pilot",
      email: "CaseSensitive@Live-Content-Test.invalid",
      category: "technical" as const,
      subject: "Persistent support ticket",
      message: "Sensitive ticket message that must never enter audit metadata.",
    };
    for (let index = 0; index < 3; index += 1) {
      await createContactTicket(
        request,
        `192.0.2.${index + 10}`,
        index === 1 ? { ...input, email: input.email.toLowerCase() } : input,
      );
    }
    await expect(
      createContactTicket(request, "192.0.2.19", input),
    ).rejects.toMatchObject({ status: 429 });
    expect(await database.supportTicket.count()).toBe(3);

    const audit = JSON.stringify(
      await database.auditLog.findMany(),
      (_key, value: unknown) =>
        typeof value === "bigint" ? value.toString() : value,
    );
    expect(audit).not.toContain("CaseSensitive@Live-Content-Test.invalid");
    expect(audit).not.toContain(input.email.toLowerCase());
    expect(audit).not.toContain(input.message);
  });

  it("publishes releases transactionally with client policy and a notification", async () => {
    const { auth } = await signedInUser(
      "admin-release@live-content-test.invalid",
      UserRole.STAFF_ADMIN,
    );
    const checksum = Buffer.alloc(64, 7).toString("base64");
    const installerName = "AVLpilot-Setup-1.2.3.exe";
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(
            `version: 1.2.3\nfiles:\n  - url: ${installerName}\n    sha512: ${checksum}\n    size: 1024\npath: ${installerName}\nsha512: ${checksum}\n`,
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(null, {
            status: 200,
            headers: { "Content-Length": "1024" },
          }),
        ),
    );
    const release = await createAdminRelease(auth, {
      version: "1.2.3",
      minimumSupportedVersion: "1.2.3",
      fileSizeMb: 42,
      downloadUrl:
        "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.2.3.exe",
      changelog: ["Adds persisted production content."],
      requirements: [],
      installationSteps: [],
    });
    expect((await getCurrentDownload()).release).toBeNull();

    await transitionAdminRelease(auth, release.id, "publish");
    expect(await getCurrentDownload()).toMatchObject({
      policy: {
        latestVersion: "1.2.3",
        minimumVersion: "1.2.3",
        downloadUrl:
          "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.2.3.exe",
      },
      release: { version: "1.2.3", channel: "stable" },
    });
    expect(await database.notification.count()).toBe(1);

    await expect(
      updateAdminRelease(auth, release.id, {
        changelog: ["Published releases must remain immutable."],
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      transitionAdminRelease(auth, release.id, "archive"),
    ).rejects.toMatchObject({ status: 409 });

    const older = await createAdminRelease(auth, {
      version: "1.2.2",
      minimumSupportedVersion: "1.2.2",
      fileSizeMb: 42,
      downloadUrl:
        "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.2.2.exe",
      changelog: ["Must not replace a newer active policy."],
      requirements: [],
      installationSteps: [],
    });
    const olderName = "AVLpilot-Setup-1.2.2.exe";
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(
            `version: 1.2.2\nfiles:\n  - url: ${olderName}\n    sha512: ${checksum}\n    size: 1024\npath: ${olderName}\nsha512: ${checksum}\n`,
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(null, {
            status: 200,
            headers: { "Content-Length": "1024" },
          }),
        ),
    );
    await expect(
      transitionAdminRelease(auth, older.id, "publish"),
    ).rejects.toMatchObject({
      status: 409,
      extensions: { code: "RELEASE_NOT_MONOTONIC" },
    });
  });

  it("derives achievement dates and progress chronologically from completed flights", async () => {
    const { auth } = await signedInUser(
      "achievement@live-content-test.invalid",
    );
    const start = new Date("2026-01-01T12:00:00.000Z");
    for (let index = 0; index < 25; index += 1) {
      const completedAt = new Date(start.getTime() + index * 86_400_000);
      const destination = `D${String.fromCharCode(65 + Math.floor(index / 26))}${String.fromCharCode(65 + (index % 26))}X`;
      await database.flightPlan.create({
        data: {
          userId: auth.user.id,
          status: FlightPlanStatus.COMPLETED,
          callsign: `AVL${String(index).padStart(4, "0")}`,
          aircraftIcao: "A359",
          flightRules: "I",
          typeOfFlight: "S",
          departure: "LTFM",
          destination,
          route: "DCT",
          advancedIcao: {},
          voiceCapability: "voice",
          networkRulesAccepted: true,
          durationMinutes: index === 1 ? 5_940 : 60,
          distanceNm: index === 1 ? 3_200 : 100 + index,
          completedAt,
          createdAt: completedAt,
        },
      });
    }

    const achievements = await getAchievements(auth.user.id);
    expect(achievements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "first-sector",
          earnedAtUtc: "2026-01-01T12:00:00.000Z",
          progress: 1,
          target: 1,
        }),
        expect.objectContaining({
          id: "century-club",
          earnedAtUtc: "2026-01-02T12:00:00.000Z",
          progress: 100,
          target: 100,
        }),
        expect.objectContaining({
          id: "continental-crossing",
          earnedAtUtc: "2026-01-02T12:00:00.000Z",
          progress: 3_000,
          target: 3_000,
        }),
        expect.objectContaining({
          id: "route-master",
          earnedAtUtc: "2026-01-25T12:00:00.000Z",
          progress: 25,
          target: 25,
        }),
      ]),
    );
  });

  it("rejects raw markup and oversized structured bodies before persistence", async () => {
    expect(() =>
      adminAnnouncementSchema.parse({
        slug: "unsafe-content",
        title: "Unsafe content",
        excerpt: "This content should fail structured validation safely.",
        category: "network",
        author: "AVL Network Operations",
        featured: false,
        content: [{ paragraphs: ["<script>alert('unsafe')</script>"] }],
      }),
    ).toThrow();
    expect(() =>
      adminAnnouncementSchema.parse({
        slug: "oversized-content",
        title: "Oversized content",
        excerpt: "This content should fail the structured size limit safely.",
        category: "network",
        author: "AVL Network Operations",
        featured: false,
        content: [{ paragraphs: ["x".repeat(16 * 1024)] }],
      }),
    ).toThrow();
    expect(
      await database.announcement.count({
        where: { status: PublicationStatus.DRAFT },
      }),
    ).toBe(0);
  });
});
