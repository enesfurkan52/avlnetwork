import type { DownloadReleaseDto } from "@/contracts";
import { publicEnvironment } from "@/lib/env";

export function toSafeExternalUrl(
  value: string | null | undefined,
): string | null {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function resolvePilotClientDownloadUrl(
  release: Pick<DownloadReleaseDto, "downloadUrl">,
  environmentUrl: string | undefined = publicEnvironment.pilotClientDownloadUrl,
): string | null {
  return (
    toSafeExternalUrl(release.downloadUrl) ?? toSafeExternalUrl(environmentUrl)
  );
}
