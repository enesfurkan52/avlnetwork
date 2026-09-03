import {
  AnnouncementCategory,
  FaqCategory,
  NotificationCategory,
  NotificationSource,
  PublicationStatus,
  ReleaseChannel,
} from "../src/generated/prisma/client";
import { createScriptDatabase } from "./database";

const now = new Date();
const launchContent = [
  {
    heading: "A connected workflow for serious simulation",
    paragraphs: [
      "AVL Network brings flight planning, SimBrief import, AVLpilot connectivity, live network traffic, completed-flight history, and pilot statistics into one persistent account.",
      "The first production release focuses on Microsoft Flight Simulator 2020 and 2024 while preserving existing pilot records and client protocol compatibility.",
    ],
  },
  {
    heading: "What is available now",
    paragraphs: [
      "Pilots can create an account, file a flight plan, connect through AVLpilot, follow live AVL traffic, and review completed sectors.",
    ],
    bullets: [
      "Persistent PostgreSQL pilot and flight records",
      "SimBrief flight-plan import",
      "Live AVL traffic with VATSIM controller context",
      "Secure web and AVLpilot sessions",
    ],
  },
];

const faqs = [
  [
    "what-is-avl-network",
    FaqCategory.ACCOUNT,
    "What is AVL Network?",
    "AVL Network is an online flight simulation network built around persistent pilot accounts, structured flight planning, AVLpilot connectivity, live traffic, and completed-flight records.",
    ["network", "account"],
    10,
  ],
  [
    "supported-simulators",
    FaqCategory.PILOT_CLIENT,
    "Which simulators can I select?",
    "New registrations and simulator selections support Microsoft Flight Simulator 2020 and Microsoft Flight Simulator 2024. Existing legacy simulator values remain preserved on established profiles.",
    ["msfs", "simulator", "compatibility"],
    20,
  ],
  [
    "avlpilot-required",
    FaqCategory.PILOT_CLIENT,
    "When do I need AVLpilot?",
    "You can manage your account and flight plans on the website. AVLpilot is required when connecting a supported simulator to the live AVL Network traffic service.",
    ["avlpilot", "connection"],
    30,
  ],
  [
    "flight-records",
    FaqCategory.FLIGHT_OPERATIONS,
    "How are completed flights recorded?",
    "A filed plan is linked to the AVLpilot network session. When the sector is completed, its timing, distance, route, and operational result remain available in flight history and statistics.",
    ["flight", "history", "statistics"],
    40,
  ],
  [
    "account-security",
    FaqCategory.ACCOUNT,
    "How are sessions protected?",
    "Web and AVLpilot sessions use short-lived access tokens, rotated refresh tokens, server-side session checks, rate limits, and audit records. Administrator authorization is checked against the active database account on every admin API request.",
    ["security", "session", "privacy"],
    50,
  ],
] as const;

async function bootstrap() {
  const database = createScriptDatabase();
  await database.$transaction(async (transaction) => {
    const announcement = await transaction.announcement.upsert({
      where: { slug: "avl-network-production-launch" },
      create: {
        slug: "avl-network-production-launch",
        title: "AVL Network is now taking shape",
        excerpt:
          "The production network now connects planning, AVLpilot, live traffic, and persistent pilot records in one operational workflow.",
        category: AnnouncementCategory.NETWORK,
        status: PublicationStatus.PUBLISHED,
        authorLabel: "AVL Network Operations",
        content: launchContent,
        featured: true,
        publishedAt: now,
      },
      update: {
        title: "AVL Network is now taking shape",
        excerpt:
          "The production network now connects planning, AVLpilot, live traffic, and persistent pilot records in one operational workflow.",
        category: AnnouncementCategory.NETWORK,
        status: PublicationStatus.PUBLISHED,
        authorLabel: "AVL Network Operations",
        content: launchContent,
        featured: true,
        archivedAt: null,
      },
    });
    const existingAnnouncementNotification =
      await transaction.notification.findFirst({
        where: {
          recipientUserId: null,
          sourceType: NotificationSource.ANNOUNCEMENT,
          sourceId: announcement.id,
        },
        select: { id: true },
      });
    if (existingAnnouncementNotification) {
      await transaction.notification.update({
        where: { id: existingAnnouncementNotification.id },
        data: {
          archivedAt: null,
          title: announcement.title,
          description: announcement.excerpt,
          href: `/announcements/${announcement.slug}`,
        },
      });
    } else {
      await transaction.notification.create({
        data: {
          recipientUserId: null,
          sourceType: NotificationSource.ANNOUNCEMENT,
          sourceId: announcement.id,
          category: NotificationCategory.NETWORK_ANNOUNCEMENT,
          title: announcement.title,
          description: announcement.excerpt,
          href: `/announcements/${announcement.slug}`,
          publishedAt: announcement.publishedAt ?? now,
        },
      });
    }
    for (const [
      slug,
      category,
      question,
      answer,
      keywords,
      sortOrder,
    ] of faqs) {
      await transaction.faqArticle.upsert({
        where: { slug },
        create: {
          slug,
          category,
          question,
          content: [{ heading: null, paragraphs: [answer] }],
          keywords: [...keywords],
          sortOrder,
          status: PublicationStatus.PUBLISHED,
          publishedAt: now,
        },
        update: {
          category,
          question,
          content: [{ heading: null, paragraphs: [answer] }],
          keywords: [...keywords],
          sortOrder,
          status: PublicationStatus.PUBLISHED,
          archivedAt: null,
        },
      });
    }
    await transaction.clientRelease.upsert({
      where: { version: "1.0.0" },
      create: {
        version: "1.0.0",
        channel: ReleaseChannel.STABLE,
        status: PublicationStatus.DRAFT,
        minimumSupportedVersion: "1.0.0",
        fileSizeMb: null,
        downloadUrl: null,
        changelog: [],
        requirements: [],
        installationSteps: [],
      },
      update: {},
    });
    await transaction.auditLog.create({
      data: {
        event: "LIVE_CONTENT_BOOTSTRAPPED",
        outcome: "SUCCESS",
        metadata: {
          launchAnnouncementId: announcement.id,
          faqCount: faqs.length,
          releaseVersion: "1.0.0",
        },
      },
    });
  });
  await database.$disconnect();
  console.log("Live content bootstrap completed idempotently.");
}

bootstrap().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
