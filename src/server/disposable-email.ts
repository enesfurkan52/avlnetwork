import "server-only";

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

type DisposableDomainData = {
  blocked: ReadonlySet<string>;
  allowed: ReadonlySet<string>;
};

let domainDataPromise: Promise<DisposableDomainData> | undefined;

function parseDomainLines(value: string): Set<string> {
  return new Set(
    value
      .split(/\r?\n/)
      .map((line) => line.trim().toLowerCase())
      .filter((line) => line && !line.startsWith("#")),
  );
}

async function loadDomainData(): Promise<DisposableDomainData> {
  const directory = path.join(process.cwd(), "src", "server", "data");
  const [body, manifestText, allowlistText] = await Promise.all([
    readFile(path.join(directory, "disposable-email-domains.txt"), "utf8"),
    readFile(
      path.join(directory, "disposable-email-domains.manifest.json"),
      "utf8",
    ),
    readFile(path.join(directory, "disposable-email-allowlist.txt"), "utf8"),
  ]);
  const manifest = JSON.parse(manifestText) as {
    combinedSha256?: unknown;
    domainCount?: unknown;
  };
  const digest = createHash("sha256").update(body).digest("hex");
  const blocked = parseDomainLines(body);
  if (
    manifest.combinedSha256 !== digest ||
    manifest.domainCount !== blocked.size ||
    blocked.size < 1_000
  ) {
    throw new Error(
      "The pinned disposable-email list failed integrity validation.",
    );
  }
  return { blocked, allowed: parseDomainLines(allowlistText) };
}

export async function isDisposableEmail(email: string): Promise<boolean> {
  domainDataPromise ??= loadDomainData();
  const domain = email.slice(email.lastIndexOf("@") + 1).toLowerCase();
  const data = await domainDataPromise;
  return !data.allowed.has(domain) && data.blocked.has(domain);
}

export function resetDisposableEmailCacheForTests(): void {
  domainDataPromise = undefined;
}
