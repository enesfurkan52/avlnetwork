// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { AccountStatus, Simulator } from "@/generated/prisma/client";

import {
  confirmPasswordReset,
  loginUser,
  refreshUserSession,
  registerUser,
  requestPilotIdReminder,
  requestPasswordReset,
  resendVerification,
  verifyEmailAddress,
} from "./auth";
import { getDatabase } from "./db";
import { closeServerRedis, getServerRedis } from "./redis-client";
import { recordAuthenticatedUserRiskSignals } from "./account-risk";
import { hashPassword, hashSecret } from "./security";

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
process.env.AUTH_ISSUER ??= "avl-network-integration";
process.env.APP_URL ??= "http://localhost:3000";
process.env.MAIL_TRANSPORT ??= "development";

describe.skipIf(!testTargetIsSafe)(
  "PostgreSQL authentication integration",
  () => {
    const database = getDatabase();

    beforeEach(async () => {
      await (await getServerRedis()).flushDb();
      await database.$executeRawUnsafe(
        'TRUNCATE TABLE "BreakGlassActivation", "AccountReviewEvent", "ReviewApproval", "ReviewRecommendation", "ReviewMatch", "DuplicateReviewCase", "RiskSignal", "RegistrationVerificationToken", "RegistrationApplication" RESTART IDENTITY CASCADE',
      );
      await database.auditLog.deleteMany();
      await database.rateLimitBucket.deleteMany();
      await database.user.deleteMany();
    });

    afterAll(async () => {
      await closeServerRedis();
      await database.$disconnect();
    });

    it("allocates Pilot IDs only after concurrent registrations are verified", async () => {
      await Promise.all(
        ["one", "two", "three"].map((name, index) =>
          registerUser(
            {
              realName: `Test Pilot ${index}`,
              displayName: `Pilot ${index}`,
              email: `${name}@auth-test.invalid`,
              password: "Flightdeck2026!",
              countryCode: "TR",
              preferredSimulator: "msfs2024",
              acceptRules: true,
            },
            `127.0.0.${index + 1}`,
          ),
        ),
      );
      expect(await database.registrationApplication.count()).toBe(3);
      expect(await database.pilotProfile.count()).toBe(0);
      expect(await database.user.count()).toBe(0);

      const applications = await database.registrationApplication.findMany({
        orderBy: { email: "asc" },
      });
      for (const [index, application] of applications.entries()) {
        const token = `integration-verification-token-${index}-long-enough`;
        await database.registrationVerificationToken.deleteMany({
          where: { applicationId: application.id },
        });
        await database.registrationVerificationToken.create({
          data: {
            applicationId: application.id,
            tokenHash: hashSecret(token),
            expiresAt: new Date(Date.now() + 60_000),
          },
        });
        const verified = await verifyEmailAddress(
          token,
          `127.0.10.${index + 1}`,
        );
        expect(verified.status).toBe("active");
        expect(verified.pilotId).toMatch(/^AVL\d{4,}$/);
      }
      const profiles = await database.pilotProfile.findMany();
      expect(new Set(profiles.map((profile) => profile.pilotNumber)).size).toBe(
        3,
      );
      expect(
        await database.user.count({ where: { status: AccountStatus.ACTIVE } }),
      ).toBe(3);
    });

    it("uses enumeration-safe registration responses for known emails", async () => {
      await database.user.create({
        data: {
          email: "known@example.com",
          passwordHash: await hashPassword("Flightdeck2026!"),
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Known Pilot",
              displayName: "Known",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
      });
      const input = {
        realName: "Registration Pilot",
        displayName: "Pilot",
        password: "Flightdeck2026!",
        countryCode: "TR",
        preferredSimulator: "msfs2024" as const,
        acceptRules: true as const,
      };
      const known = await registerUser(
        { ...input, email: "KNOWN@example.com" },
        "198.51.100.10",
      );
      const unknown = await registerUser(
        { ...input, email: "unknown@example.com" },
        "198.51.100.11",
      );
      expect(known).toMatchObject({
        accepted: true,
        status: "verification_required",
        verificationRequired: true,
        message: unknown.message,
      });
      expect(known).not.toHaveProperty("pilotId");
      expect(unknown).not.toHaveProperty("pilotId");
    });

    it("monitors a two-family overlap without blocking activation", async () => {
      const existing = await database.user.create({
        data: {
          email: "same.person+primary@gmail.com",
          passwordHash: await hashPassword("Flightdeck2026!"),
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Same Person",
              displayName: "Original",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
      });
      await recordAuthenticatedUserRiskSignals({
        userId: existing.id,
        email: existing.email,
        realName: "Same Person",
        ip: "203.0.113.40",
      });
      await registerUser(
        {
          realName: "Same Person",
          displayName: "Second",
          email: "sameperson+secondary@gmail.com",
          password: "Flightdeck2026!",
          countryCode: "TR",
          preferredSimulator: "msfs2024",
          acceptRules: true,
        },
        "203.0.113.40",
      );
      const application =
        await database.registrationApplication.findUniqueOrThrow({
          where: { email: "sameperson+secondary@gmail.com" },
        });
      const token = "integration-high-risk-verification-token-long-enough";
      await database.registrationVerificationToken.deleteMany({
        where: { applicationId: application.id },
      });
      await database.registrationVerificationToken.create({
        data: {
          applicationId: application.id,
          tokenHash: hashSecret(token),
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      const verified = await verifyEmailAddress(token, "203.0.113.40");
      expect(verified).toMatchObject({ status: "active" });
      expect(verified.pilotId).toMatch(/^AVL\d{4,}$/);
      expect(await database.user.count()).toBe(2);
      expect(await database.duplicateReviewCase.count()).toBe(1);
    });

    it("blocks pending accounts and rotates refresh tokens for verified accounts", async () => {
      const passwordHash = await hashPassword("Flightdeck2026!");
      const pending = await database.user.create({
        data: {
          email: "pending@auth-test.invalid",
          passwordHash,
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Pending Pilot",
              displayName: "Pending",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
      });
      await expect(
        loginUser(
          {
            email: pending.email,
            password: "Flightdeck2026!",
            rememberMe: false,
          },
          "WEB",
          "127.0.0.10",
          "vitest",
        ),
      ).rejects.toMatchObject({ status: 403 });

      const active = await database.user.create({
        data: {
          email: "active@auth-test.invalid",
          passwordHash,
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Active Pilot",
              displayName: "Active",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
      });
      const login = await loginUser(
        { email: active.email, password: "Flightdeck2026!", rememberMe: true },
        "WEB",
        "127.0.0.11",
        "vitest",
      );
      const refreshed = await refreshUserSession(
        login.issued.refreshToken,
        "WEB",
        "127.0.0.11",
      );
      expect(refreshed.refreshToken).not.toBe(login.issued.refreshToken);
      await expect(
        refreshUserSession(login.issued.refreshToken, "WEB", "127.0.0.11"),
      ).rejects.toMatchObject({ status: 401 });
      expect(
        (
          await database.session.findUniqueOrThrow({
            where: { id: login.issued.session.id },
          })
        ).revokedAt,
      ).not.toBeNull();
    });

    it("updates a desktop session version only for the original installation", async () => {
      const user = await database.user.create({
        data: {
          email: "desktop-refresh@auth-test.invalid",
          passwordHash: await hashPassword("Flightdeck2026!"),
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Desktop Pilot",
              displayName: "Desktop",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
        include: { profile: true },
      });
      const pilotId = `AVL${user.profile!.pilotNumber.toString().padStart(4, "0")}`;
      const instanceId = "390dd3e7-bb8f-4b31-8a1a-dd1cf62e0655";
      const login = await loginUser(
        { email: user.email, password: "Flightdeck2026!", rememberMe: true },
        "AVLPILOT",
        "127.0.0.15",
        "vitest",
        { pilotId, clientVersion: "1.1.7", instanceId },
      );

      const refreshed = await refreshUserSession(
        login.issued.refreshToken,
        "AVLPILOT",
        "127.0.0.15",
        { clientVersion: "1.1.8", instanceId },
      );

      expect(refreshed.session.id).toBe(login.issued.session.id);
      expect(refreshed.session.clientVersion).toBe("1.1.8");
      await expect(
        refreshUserSession(refreshed.refreshToken, "AVLPILOT", "127.0.0.15", {
          clientVersion: "1.1.8",
          instanceId: "f7873314-4236-4ce3-89f3-b8f149386c67",
        }),
      ).rejects.toMatchObject({ status: 403 });
    });

    it("leaves exactly one active AVLpilot session after concurrent logins", async () => {
      const user = await database.user.create({
        data: {
          email: "desktop-race@auth-test.invalid",
          passwordHash: await hashPassword("Flightdeck2026!"),
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Desktop Race Pilot",
              displayName: "Race",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
        include: { profile: true },
      });
      const pilotId = `AVL${user.profile!.pilotNumber.toString().padStart(4, "0")}`;
      await Promise.allSettled([
        loginUser(
          { email: user.email, password: "Flightdeck2026!", rememberMe: true },
          "AVLPILOT",
          "127.0.0.60",
          "vitest",
          {
            pilotId,
            clientVersion: "1.1.8",
            instanceId: "1b17b239-0c46-493b-b041-a32fa7f094d9",
          },
        ),
        loginUser(
          { email: user.email, password: "Flightdeck2026!", rememberMe: true },
          "AVLPILOT",
          "127.0.0.61",
          "vitest",
          {
            pilotId,
            clientVersion: "1.1.8",
            instanceId: "05f04bf1-0040-4841-b5dd-bcb4ecf3a496",
          },
        ),
      ]);
      expect(
        await database.session.count({
          where: { userId: user.id, clientType: "AVLPILOT", revokedAt: null },
        }),
      ).toBe(1);
      expect(
        await database.sessionRefreshToken.count({
          where: {
            session: { userId: user.id, clientType: "AVLPILOT" },
            status: "CURRENT",
          },
        }),
      ).toBe(1);
    });

    it("consumes password reset tokens and revokes all sessions", async () => {
      const user = await database.user.create({
        data: {
          email: "reset@auth-test.invalid",
          passwordHash: await hashPassword("Flightdeck2026!"),
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Reset Pilot",
              displayName: "Reset",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
        include: { profile: true },
      });
      const login = await loginUser(
        { email: user.email, password: "Flightdeck2026!", rememberMe: false },
        "WEB",
        "127.0.0.12",
        "vitest",
      );
      const rawToken = "test-reset-token-with-more-than-thirty-two-characters";
      await database.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashSecret(rawToken),
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      await confirmPasswordReset(rawToken, "NewFlightdeck2027!", "127.0.0.12");
      expect(
        (
          await database.session.findUniqueOrThrow({
            where: { id: login.issued.session.id },
          })
        ).revokedAt,
      ).not.toBeNull();
      expect(
        JSON.stringify(await database.passwordResetToken.findMany()),
      ).not.toContain(rawToken);
      await expect(
        confirmPasswordReset(rawToken, "AnotherFlight2028!", "127.0.0.12"),
      ).rejects.toMatchObject({ status: 400 });
    });

    it("prepares verification and password-reset delivery through the mail service", async () => {
      const passwordHash = await hashPassword("Flightdeck2026!");
      const pending = await database.user.create({
        data: {
          email: "delivery-pending@auth-test.invalid",
          passwordHash,
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Delivery Pending",
              displayName: "Pending",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
      });
      const active = await database.user.create({
        data: {
          email: "delivery-active@auth-test.invalid",
          passwordHash,
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Delivery Active",
              displayName: "Active",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
      });
      const mailLog = vi.spyOn(console, "info").mockImplementation(() => {});

      await resendVerification(pending.email, "127.0.0.30");
      await requestPasswordReset(active.email, "127.0.0.31");

      expect(mailLog.mock.calls.flat().join(" ")).toContain(
        "Verification email prepared",
      );
      expect(mailLog.mock.calls.flat().join(" ")).toContain(
        "Password reset email prepared",
      );
      expect(
        await database.emailVerificationToken.count({
          where: { userId: pending.id, consumedAt: null },
        }),
      ).toBe(1);
      expect(
        await database.passwordResetToken.count({
          where: { userId: active.id, consumedAt: null },
        }),
      ).toBe(1);
      mailLog.mockRestore();
    });

    it("emails Pilot IDs only for matching active verified accounts without auditing credentials", async () => {
      const password = "Flightdeck2026!";
      const passwordHash = await hashPassword(password);
      const active = await database.user.create({
        data: {
          email: "pilot-id-active@auth-test.invalid",
          passwordHash,
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Pilot ID Active",
              displayName: "Active",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
      });
      const pending = await database.user.create({
        data: {
          email: "pilot-id-pending@auth-test.invalid",
          passwordHash,
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Pilot ID Pending",
              displayName: "Pending",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
      });
      const mailLog = vi.spyOn(console, "info").mockImplementation(() => {});

      await requestPilotIdReminder(
        { email: active.email, password },
        "127.0.0.20",
      );
      await requestPilotIdReminder(
        { email: active.email, password: "Incorrect2026!" },
        "127.0.0.21",
      );
      await requestPilotIdReminder(
        { email: pending.email, password },
        "127.0.0.22",
      );

      expect(mailLog).toHaveBeenCalledTimes(1);
      const audits = JSON.stringify(
        await database.auditLog.findMany({
          select: { event: true, ipHash: true, metadata: true },
        }),
      );
      expect(audits).toContain("PILOT_ID_REMINDER_REQUESTED");
      expect(audits).toContain("PILOT_ID_REMINDER_REJECTED");
      expect(audits).not.toContain(active.email);
      expect(audits).not.toContain(pending.email);
      expect(audits).not.toContain(password);
      mailLog.mockRestore();
    });

    it("rate-limits Pilot ID reminders by normalized email", async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await requestPilotIdReminder(
          { email: "missing@auth-test.invalid", password: "Incorrect2026!" },
          `127.0.1.${attempt + 1}`,
        );
      }
      await expect(
        requestPilotIdReminder(
          { email: "MISSING@auth-test.invalid", password: "Incorrect2026!" },
          "127.0.1.4",
        ),
      ).rejects.toMatchObject({
        status: 429,
        headers: { "Retry-After": expect.any(String) },
      });
    });

    it.each([
      ["verification resend", resendVerification],
      ["password reset", requestPasswordReset],
    ])("rate-limits %s by normalized email and IP", async (_, request) => {
      const prefix = request === resendVerification ? "verify" : "reset";
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await request(`${prefix}@auth-test.invalid`, `127.0.2.${attempt + 1}`);
      }
      await expect(
        request(`${prefix.toUpperCase()}@auth-test.invalid`, "127.0.2.4"),
      ).rejects.toMatchObject({
        status: 429,
        headers: { "Retry-After": expect.any(String) },
      });

      for (let attempt = 0; attempt < 10; attempt += 1) {
        await request(`${prefix}-ip-${attempt}@auth-test.invalid`, "127.0.3.1");
      }
      await expect(
        request(`${prefix}-ip-limit@auth-test.invalid`, "127.0.3.1"),
      ).rejects.toMatchObject({
        status: 429,
        headers: { "Retry-After": expect.any(String) },
      });
    });
  },
);
