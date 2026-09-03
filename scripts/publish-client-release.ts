import { readFile } from "node:fs/promises";

import {
  FlightPlanStatus,
  PublicationStatus,
  SessionClientType,
  UserRole,
} from "../src/generated/prisma/client";
import { getRedis } from "../src/realtime/network-state";
import {
  adminReleaseSchema,
  createAdminRelease,
  transitionAdminRelease,
  updateAdminRelease,
} from "../src/server/admin";
import type { AuthenticatedRequest } from "../src/server/auth";
import { getDatabase } from "../src/server/db";

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

interface ReleaseNote {
  version: string;
  items: string[];
}

const ACTIVE_AIRCRAFT_INDEX_KEY = "avl:network:aircraft:index:v2";

async function waitForZeroActiveFlights(
  database: ReturnType<typeof getDatabase>,
): Promise<void> {
  const redis = await getRedis();
  let consecutiveZeroWindows = 0;
  while (consecutiveZeroWindows < 2) {
    const activeSessionCutoff = new Date(Date.now() - 15 * 60_000);
    const [activeAircraft, activeDatabaseFlights] = await Promise.all([
      redis.sCard(ACTIVE_AIRCRAFT_INDEX_KEY),
      database.flightPlan.count({
        where: {
          status: FlightPlanStatus.FILED,
          departedAt: { not: null },
          arrivedAt: null,
          user: {
            sessions: {
              some: {
                clientType: SessionClientType.AVLPILOT,
                revokedAt: null,
                expiresAt: { gt: new Date() },
                lastRefreshedAt: { gt: activeSessionCutoff },
              },
            },
          },
        },
      }),
    ]);
    consecutiveZeroWindows =
      activeAircraft === 0 && activeDatabaseFlights === 0
        ? consecutiveZeroWindows + 1
        : 0;
    console.log(
      `CLIENT_RELEASE_GATE aircraft=${activeAircraft} activeDatabaseFlights=${activeDatabaseFlights} consecutiveZeroWindows=${consecutiveZeroWindows}/2`,
    );
    if (consecutiveZeroWindows < 2)
      await new Promise((resolve) => setTimeout(resolve, 10_000));
  }

  const finalAircraftCount = await redis.sCard(ACTIVE_AIRCRAFT_INDEX_KEY);
  if (finalAircraftCount !== 0)
    throw new Error(
      "A pilot connected after the zero-active-flight gate; publication was cancelled.",
    );
}

async function publish(): Promise<void> {
  const version = argument("--version");
  const manifestPath = argument("--manifest");
  const confirmation = argument("--confirm");
  if (
    !version ||
    !manifestPath ||
    confirmation !== "PUBLISH_AVLPILOT_TEST_RELEASE"
  ) {
    throw new Error(
      "Usage: publish-client-release --version 1.1.9 --manifest /path/release-notes.json --confirm PUBLISH_AVLPILOT_TEST_RELEASE",
    );
  }
  const notes = JSON.parse(
    await readFile(manifestPath, "utf8"),
  ) as ReleaseNote[];
  const current = notes[0];
  if (
    !current ||
    current.version !== version ||
    !Array.isArray(current.items) ||
    current.items.length === 0
  ) {
    throw new Error(
      "The release manifest does not match the requested version.",
    );
  }

  const database = getDatabase();
  try {
    const user = await database.user.findFirst({
      where: {
        role: UserRole.SUPER_ADMIN,
        profile: { pilotNumber: 1000 },
      },
      include: { profile: true },
    });
    if (!user) throw new Error("AVL1000 SUPER_ADMIN was not found.");
    const session = await database.session.findFirst({
      where: { userId: user.id },
      include: { user: { include: { profile: true } } },
      orderBy: { createdAt: "desc" },
    });
    if (!session)
      throw new Error("An auditable AVL1000 admin session was not found.");
    const auth = {
      session,
      user,
      source: "bearer",
    } satisfies AuthenticatedRequest;
    const input = adminReleaseSchema.parse({
      version,
      minimumSupportedVersion: version,
      fileSizeMb: null,
      downloadUrl: `https://downloads-test.aviation-lounge.com/avlpilot/velopack/AVLpilot-Velopack-Setup-${version}.exe`,
      changelog: current.items,
      requirements: [],
      installationSteps: [],
    });

    await waitForZeroActiveFlights(database);

    let release = await database.clientRelease.findUnique({
      where: { version },
    });
    if (!release) {
      release = await createAdminRelease(auth, input);
    } else if (release.status === PublicationStatus.DRAFT) {
      release = await updateAdminRelease(auth, release.id, input);
    }
    if (release.status === PublicationStatus.DRAFT) {
      release = await transitionAdminRelease(auth, release.id, "publish");
    }
    if (release.status !== PublicationStatus.PUBLISHED)
      throw new Error(
        `Release ${version} is ${release.status}, not PUBLISHED.`,
      );

    const policy = await database.clientPolicy.findUnique({
      where: { id: "avlpilot-stable" },
    });
    if (
      policy?.latestVersion !== version ||
      policy.minimumVersion !== version ||
      policy.downloadUrl !== input.downloadUrl
    ) {
      throw new Error(
        "The published client policy does not match the release.",
      );
    }
    console.log(
      `CLIENT_RELEASE_PUBLISHED version=${version} release=${release.id} policy=${policy.id}`,
    );
  } finally {
    await database.$disconnect();
  }
}

publish().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
