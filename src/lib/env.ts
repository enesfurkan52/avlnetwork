import { z } from "zod";

const optionalPublicUrl = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .pipe(z.url().optional());

const optionalPublicAssetBase = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .refine(
    (value) =>
      value === undefined ||
      value.startsWith("/") ||
      z.url().safeParse(value).success,
    "Expected an absolute URL or a root-relative public asset path.",
  );

const publicEnvironmentSchema = z.object({
  apiBaseUrl: optionalPublicUrl,
  emailFlowsEnabled: z
    .enum(["true", "false"])
    .transform((value) => value === "true"),
  radarWeatherEnabled: z
    .enum(["true", "false"])
    .transform((value) => value === "true"),
  pilotClientDownloadUrl: optionalPublicUrl,
  radarSectorDataBaseUrl: optionalPublicAssetBase,
  webSocketUrl: optionalPublicUrl,
});

export type PublicEnvironmentInput = Record<
  | "apiBaseUrl"
  | "emailFlowsEnabled"
  | "radarWeatherEnabled"
  | "pilotClientDownloadUrl"
  | "radarSectorDataBaseUrl"
  | "webSocketUrl",
  string
>;

export function parsePublicEnvironment(input: PublicEnvironmentInput) {
  const result = publicEnvironmentSchema.safeParse(input);
  if (!result.success) {
    throw new Error("AVL Network public environment configuration is invalid.");
  }
  return result.data;
}

export const publicEnvironment = parsePublicEnvironment({
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "",
  emailFlowsEnabled: process.env.NEXT_PUBLIC_EMAIL_FLOWS_ENABLED ?? "true",
  radarWeatherEnabled: process.env.NEXT_PUBLIC_RADAR_WEATHER_ENABLED ?? "false",
  pilotClientDownloadUrl:
    process.env.NEXT_PUBLIC_PILOT_CLIENT_DOWNLOAD_URL ?? "",
  radarSectorDataBaseUrl:
    process.env.NEXT_PUBLIC_RADAR_SECTOR_DATA_BASE_URL ?? "/radar/sectors",
  webSocketUrl: process.env.NEXT_PUBLIC_AVL_WS_URL ?? "",
});
