export type DownloadDistribution = "publicTest" | "production";

export interface OfficialInstaller {
  downloadUrl: string;
  distribution: DownloadDistribution;
  version: string;
  updater: "electron" | "velopack";
}

const electronInstallerPath =
  /^\/avlpilot\/AVLpilot-Setup-(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\.exe$/;
const velopackInstallerPath =
  /^\/avlpilot\/velopack\/AVLpilot-Velopack-Setup-(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\.exe$/;
const avlxpilotVelopackInstallerPath =
  /^\/avlxpilot\/velopack\/AVLxPilot-Velopack-Setup-(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\.exe$/;

const approvedHosts = new Map<string, DownloadDistribution>([
  ["downloads-test.aviation-lounge.com", "publicTest"],
  ["downloads.aviation-lounge.com", "production"],
]);

export function parseOfficialInstallerUrl(
  value: string | null | undefined,
  expectedVersion?: string,
): OfficialInstaller | null {
  if (!value) return null;

  try {
    const url = new URL(value);
    const distribution = approvedHosts.get(url.hostname);
    const electronVersion = electronInstallerPath.exec(url.pathname)?.[1];
    const velopackVersion =
      velopackInstallerPath.exec(url.pathname)?.[1] ??
      avlxpilotVelopackInstallerPath.exec(url.pathname)?.[1];
    const version = electronVersion ?? velopackVersion;
    if (
      url.protocol !== "https:" ||
      url.port !== "" ||
      url.username !== "" ||
      url.password !== "" ||
      url.search !== "" ||
      url.hash !== "" ||
      !distribution ||
      !version ||
      (expectedVersion !== undefined && version !== expectedVersion)
    )
      return null;

    return {
      downloadUrl: url.toString(),
      distribution,
      version,
      updater: velopackVersion ? "velopack" : "electron",
    };
  } catch {
    return null;
  }
}
