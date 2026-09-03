import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const commit = process.argv[2] ?? "4748720112cd43e760a251f9bd078b295c1293c7";
if (!/^[a-f0-9]{40}$/.test(commit))
  throw new Error("Use a full Git commit SHA.");

const sourceNames = ["domains.txt", "domains_mx.txt"];
const sources = [];
const domains = new Set();
for (const name of sourceNames) {
  const url = new URL(
    `https://raw.githubusercontent.com/disposable/disposable-email-domains/${commit}/${name}`,
  );
  if (
    url.protocol !== "https:" ||
    url.hostname !== "raw.githubusercontent.com"
  ) {
    throw new Error(
      "Disposable-domain source must use the pinned GitHub HTTPS origin.",
    );
  }
  const response = await fetch(url, { redirect: "error" });
  if (!response.ok)
    throw new Error(`${name} returned HTTP ${response.status}.`);
  const body = await response.text();
  sources.push({
    name,
    url: url.toString(),
    sha256: createHash("sha256").update(body).digest("hex"),
  });
  for (const line of body.split(/\r?\n/)) {
    const domain = line.trim().toLowerCase();
    if (!domain || domain.startsWith("#")) continue;
    if (
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(
        domain,
      )
    ) {
      throw new Error(`Invalid domain in ${name}: ${domain}`);
    }
    domains.add(domain);
  }
}

if (domains.size < 1_000)
  throw new Error("Disposable-domain source is unexpectedly small.");
const body = `${[...domains].sort().join("\n")}\n`;
const targetDirectory = path.join(process.cwd(), "src", "server", "data");
await mkdir(targetDirectory, { recursive: true });
await writeFile(
  path.join(targetDirectory, "disposable-email-domains.txt"),
  body,
  "utf8",
);
await writeFile(
  path.join(targetDirectory, "disposable-email-domains.manifest.json"),
  `${JSON.stringify(
    {
      repository: "https://github.com/disposable/disposable-email-domains",
      commit,
      generatedAt: new Date().toISOString(),
      domainCount: domains.size,
      combinedSha256: createHash("sha256").update(body).digest("hex"),
      sources,
    },
    null,
    2,
  )}\n`,
  "utf8",
);
console.log(`Pinned ${domains.size} disposable domains at ${commit}.`);
