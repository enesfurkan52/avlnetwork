import type {
  AircraftCategory,
  AircraftEngineType,
  AircraftSilhouette,
  AircraftVisualProfile,
  RadarWakeCategory,
} from "../types/radar";

export const aircraftCategories = [
  "light",
  "turboprop",
  "regional-jet",
  "narrow-body",
  "wide-body",
  "very-large",
  "business-jet",
  "cargo",
  "military-fighter",
  "military-transport",
  "helicopter",
  "glider",
  "unknown",
] as const satisfies readonly AircraftCategory[];

export const aircraftIconKeys = [
  "ga-p1",
  "ga-p2",
  "ga-t1",
  "ga-t2",
  "turboprop-t2",
  "regional-jet-j2",
  "airliner-j2",
  "airliner-j4",
  "business-jet-j2",
  "business-jet-j3",
  "cargo-heavy-j2",
  "cargo-heavy-j4",
  "cargo-heavy-j6",
  "cargo-heavy-t4",
  "fighter-j1",
  "fighter-j2",
  "military-transport-j2",
  "military-transport-j4",
  "military-transport-t2",
  "military-transport-t4",
  "helicopter",
  "glider",
  "generic",
] as const;

export type AircraftIconKey = (typeof aircraftIconKeys)[number];

interface ProfileInput {
  category: AircraftCategory;
  silhouette: AircraftSilhouette;
  engineType: AircraftEngineType;
  engineCount: number | null;
  relativeScale: number;
  source: AircraftVisualProfile["source"];
}

function iconKey(
  input: Pick<ProfileInput, "silhouette" | "engineType" | "engineCount">,
): AircraftIconKey {
  if (input.silhouette === "helicopter") return "helicopter";
  if (input.silhouette === "glider") return "glider";
  if (input.silhouette === "generic") return "generic";
  const engine =
    input.engineType === "jet"
      ? "j"
      : input.engineType === "turboprop"
        ? "t"
        : input.engineType === "piston"
          ? "p"
          : "u";
  const candidate = `${input.silhouette}-${engine}${input.engineCount ?? ""}`;
  return (aircraftIconKeys as readonly string[]).includes(candidate)
    ? (candidate as AircraftIconKey)
    : "generic";
}

function profile(input: ProfileInput): AircraftVisualProfile {
  return Object.freeze({ ...input, iconKey: iconKey(input) });
}

const exactProfiles: Readonly<Record<string, AircraftVisualProfile>> =
  Object.freeze({
    A388: profile({
      category: "very-large",
      silhouette: "airliner",
      engineType: "jet",
      engineCount: 4,
      relativeScale: 1.26,
      source: "exact",
    }),
    B748: profile({
      category: "very-large",
      silhouette: "airliner",
      engineType: "jet",
      engineCount: 4,
      relativeScale: 1.24,
      source: "exact",
    }),
    AN124: profile({
      category: "cargo",
      silhouette: "cargo-heavy",
      engineType: "jet",
      engineCount: 4,
      relativeScale: 1.2,
      source: "exact",
    }),
    AN225: profile({
      category: "cargo",
      silhouette: "cargo-heavy",
      engineType: "jet",
      engineCount: 6,
      relativeScale: 1.26,
      source: "exact",
    }),
    BLCF: profile({
      category: "cargo",
      silhouette: "cargo-heavy",
      engineType: "jet",
      engineCount: 4,
      relativeScale: 1.2,
      source: "exact",
    }),
    A3ST: profile({
      category: "cargo",
      silhouette: "cargo-heavy",
      engineType: "jet",
      engineCount: 4,
      relativeScale: 1.18,
      source: "exact",
    }),
    A337: profile({
      category: "cargo",
      silhouette: "cargo-heavy",
      engineType: "jet",
      engineCount: 2,
      relativeScale: 1.17,
      source: "exact",
    }),
    C5M: profile({
      category: "cargo",
      silhouette: "cargo-heavy",
      engineType: "jet",
      engineCount: 4,
      relativeScale: 1.2,
      source: "exact",
    }),
    C130: profile({
      category: "military-transport",
      silhouette: "military-transport",
      engineType: "turboprop",
      engineCount: 4,
      relativeScale: 1.08,
      source: "exact",
    }),
    C30J: profile({
      category: "military-transport",
      silhouette: "military-transport",
      engineType: "turboprop",
      engineCount: 4,
      relativeScale: 1.08,
      source: "exact",
    }),
    A400: profile({
      category: "military-transport",
      silhouette: "military-transport",
      engineType: "turboprop",
      engineCount: 4,
      relativeScale: 1.14,
      source: "exact",
    }),
    C17: profile({
      category: "military-transport",
      silhouette: "military-transport",
      engineType: "jet",
      engineCount: 4,
      relativeScale: 1.17,
      source: "exact",
    }),
    C2: profile({
      category: "military-transport",
      silhouette: "military-transport",
      engineType: "jet",
      engineCount: 2,
      relativeScale: 1.08,
      source: "exact",
    }),
  });

const fighterOneEngine = /^(F16|F35|M2K|MIR2|JAS3)$/;
const fighterTwoEngine =
  /^(F14|F15|F18|F22|EUFI|RFAL|MIG2|MG29|SU27|SU30|SU33|SU35)$/;
const helicopter =
  /^(H135|H145|EC20|EC25|EC30|EC35|EC45|B06|B105|B212|B407|B412|S76|S92|A109|A139|A169|A189|AS50|AS55|AS65|R22|R44|R66)$/;
const glider = /^(GLID|ASW\w|DG\w{1,2}|JS1|LS\w{1,2}|SZD\w|DUOD|VENT)$/;
const businessJet =
  /^(C25[ABC]|C56X|C68A|C700|GLF[3456]|G650|GLEX|CL3[05]|CL60|LJ[234567]\w?|FA[125789]\w?|E50P|E55P|PRM1|HDJT)$/;
const regionalJet =
  /^(CRJ[1279X]|E13[5-9]|E145|E170|E175|E190|E195|E75[LS]|F70|F100)$/;
const commuterTurboprop =
  /^(AT4[356]|AT7[2356]|DH8[ABCD]|SF34|F50|F60|JS3[12]|JS41|SW4|E110|E120)$/;
const lightTurboprop = /^(C208|PC6|PC12|P46T|TBM[789]|BE20|BE30|B350)$/;
const lightPistonOne =
  /^(C1(50|52|62|72|77|80|82)|C2(06|10)|DA20|DA40|SR20|SR22|PA(18|20|24|28|32|38)|M20P|DR40|P28[ABRT]|RV\d\w?)$/;
const lightPistonTwo =
  /^(DA42|DA62|BE(55|58|76|95)|PA(23|30|31|34|44)|C3(10|20|35|40|37)|P68)$/;

const commonTypeAliases: Readonly<Record<string, string>> = Object.freeze({
  ATR42: "AT42",
  ATR72: "AT72",
  A330: "A339",
  A340: "A346",
  A350: "A359",
  A380: "A388",
  B737: "B738",
  B767: "B763",
  B777: "B77W",
  B787: "B789",
});

function normalizeDesignator(value: string): string {
  const normalized = value.trim().toUpperCase();
  return commonTypeAliases[normalized] ?? normalized;
}

function familyProfile(icao: string): AircraftVisualProfile | null {
  if (fighterOneEngine.test(icao))
    return profile({
      category: "military-fighter",
      silhouette: "fighter",
      engineType: "jet",
      engineCount: 1,
      relativeScale: 0.8,
      source: "family",
    });
  if (fighterTwoEngine.test(icao))
    return profile({
      category: "military-fighter",
      silhouette: "fighter",
      engineType: "jet",
      engineCount: 2,
      relativeScale: 0.82,
      source: "family",
    });
  if (helicopter.test(icao))
    return profile({
      category: "helicopter",
      silhouette: "helicopter",
      engineType: "turboshaft",
      engineCount: null,
      relativeScale: 0.84,
      source: "family",
    });
  if (glider.test(icao))
    return profile({
      category: "glider",
      silhouette: "glider",
      engineType: "none",
      engineCount: 0,
      relativeScale: 0.86,
      source: "family",
    });
  if (businessJet.test(icao))
    return profile({
      category: "business-jet",
      silhouette: "business-jet",
      engineType: "jet",
      engineCount: icao === "FA7X" || icao === "FA8X" ? 3 : 2,
      relativeScale: 0.86,
      source: "family",
    });
  if (regionalJet.test(icao))
    return profile({
      category: "regional-jet",
      silhouette: "regional-jet",
      engineType: "jet",
      engineCount: 2,
      relativeScale: 0.93,
      source: "family",
    });
  if (commuterTurboprop.test(icao))
    return profile({
      category: "turboprop",
      silhouette: "turboprop",
      engineType: "turboprop",
      engineCount: 2,
      relativeScale: 0.94,
      source: "family",
    });
  if (lightTurboprop.test(icao))
    return profile({
      category: "turboprop",
      silhouette: "ga",
      engineType: "turboprop",
      engineCount: /^(BE20|BE30|B350)$/.test(icao) ? 2 : 1,
      relativeScale: 0.82,
      source: "family",
    });
  if (lightPistonOne.test(icao))
    return profile({
      category: "light",
      silhouette: "ga",
      engineType: "piston",
      engineCount: 1,
      relativeScale: 0.78,
      source: "family",
    });
  if (lightPistonTwo.test(icao))
    return profile({
      category: "light",
      silhouette: "ga",
      engineType: "piston",
      engineCount: 2,
      relativeScale: 0.82,
      source: "family",
    });
  if (/^A34[2356]$/.test(icao) || /^B74[124]$/.test(icao))
    return profile({
      category: "wide-body",
      silhouette: "airliner",
      engineType: "jet",
      engineCount: 4,
      relativeScale: 1.16,
      source: "family",
    });
  if (
    /^(A33[2389]|A35[89K]|B76[2364]|B77[2-9LWX]|B78[789X]|DC10|MD11|IL96)$/.test(
      icao,
    )
  )
    return profile({
      category: "wide-body",
      silhouette: "airliner",
      engineType: "jet",
      engineCount: icao === "DC10" || icao === "MD11" ? 3 : 2,
      relativeScale: 1.13,
      source: "family",
    });
  if (
    /^(A31[89]|A32[0-1]|A20N|A21N|B7(1[237]|2[127]|3[3-9]|5[23])|B3[89]M|B39M|BCS[13]|MD8\d|MD90|DC9\d)$/.test(
      icao,
    )
  )
    return profile({
      category: "narrow-body",
      silhouette: "airliner",
      engineType: "jet",
      engineCount: 2,
      relativeScale:
        icao === "A321" || icao === "A21N" || icao === "B753" ? 1.03 : 1,
      source: "family",
    });
  return null;
}

function normalizeWake(
  value: string | null | undefined,
): RadarWakeCategory | null {
  const wake = value?.trim().toUpperCase();
  return wake === "L" || wake === "M" || wake === "H" || wake === "J"
    ? wake
    : null;
}

export function resolveAircraftVisualProfile(
  value: string,
  wakeValue?: string | null,
): AircraftVisualProfile {
  const icao = normalizeDesignator(value);
  const wake = normalizeWake(wakeValue);
  const exact = exactProfiles[icao];
  if (exact) return exact;
  if (!/^[A-Z0-9]{2,4}$/.test(icao) || icao === "ZZZZ")
    return profile({
      category: "unknown",
      silhouette: "generic",
      engineType: "unknown",
      engineCount: null,
      relativeScale:
        wake === "J" ? 1.24 : wake === "H" ? 1.15 : wake === "L" ? 0.8 : 1,
      source: "fallback",
    });
  return (
    familyProfile(icao) ??
    profile({
      category: "unknown",
      silhouette: "generic",
      engineType: "unknown",
      engineCount: null,
      relativeScale:
        wake === "J" ? 1.24 : wake === "H" ? 1.15 : wake === "L" ? 0.8 : 1,
      source: wake ? "wake" : "fallback",
    })
  );
}

export class AircraftVisualProfileResolver {
  private readonly cache = new Map<string, AircraftVisualProfile>();
  private resolutions = 0;

  constructor(private readonly maximumEntries = 2_048) {}

  resolve(icao: string, wake?: string | null): AircraftVisualProfile {
    const key = `${normalizeDesignator(icao)}|${normalizeWake(wake) ?? "-"}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const resolved = resolveAircraftVisualProfile(icao, wake);
    this.resolutions += 1;
    this.cache.set(key, resolved);
    if (this.cache.size > this.maximumEntries) {
      const oldest = this.cache.keys().next().value as string | undefined;
      if (oldest) this.cache.delete(oldest);
    }
    return resolved;
  }

  get cacheSize(): number {
    return this.cache.size;
  }

  get resolutionCount(): number {
    return this.resolutions;
  }
}

export const aircraftVisualProfileResolver =
  new AircraftVisualProfileResolver();
