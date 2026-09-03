import { createHash } from "node:crypto";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";

function required(name, fallbackName) {
  const value =
    process.env[name]?.trim() ||
    (fallbackName ? process.env[fallbackName]?.trim() : undefined);
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

const bucket = required("SECURITY_AUDIT_BUCKET");
const client = new S3Client({
  endpoint: required("SECURITY_AUDIT_ENDPOINT", "OBJECT_STORAGE_ENDPOINT"),
  region: required("SECURITY_AUDIT_REGION", "OBJECT_STORAGE_REGION"),
  credentials: {
    accessKeyId: required(
      "SECURITY_AUDIT_ACCESS_KEY_ID",
      "OBJECT_STORAGE_ACCESS_KEY_ID",
    ),
    secretAccessKey: required(
      "SECURITY_AUDIT_SECRET_ACCESS_KEY",
      "OBJECT_STORAGE_SECRET_ACCESS_KEY",
    ),
  },
});

const date = new Date(Date.now() - 24 * 60 * 60 * 1_000)
  .toISOString()
  .slice(0, 10);
const prefix = `account-review-audit/${date.replaceAll("-", "/")}`;

async function readObject(key) {
  const response = await client.send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
  );
  if (response.ServerSideEncryption !== "AES256") {
    throw new Error(`Audit object is not SSE-S3 encrypted: ${key}`);
  }
  if (response.CacheControl !== "private, no-store") {
    throw new Error(`Audit object has unsafe cache policy: ${key}`);
  }
  return response.Body?.transformToString() ?? "";
}

const events = await readObject(`${prefix}/events.jsonl`);
const manifestText = await readObject(`${prefix}/manifest.json`);
const manifest = JSON.parse(manifestText);
const digest = createHash("sha256").update(events).digest("hex");
if (manifest.sha256 !== digest) {
  throw new Error("Audit export manifest checksum does not match events.");
}

const eventCount = events.length ? events.trimEnd().split("\n").length : 0;
if (manifest.eventCount !== eventCount) {
  throw new Error("Audit export manifest event count does not match events.");
}

console.log(
  `security_audit_export_verified=${date} events=${eventCount} sha256=${digest.slice(0, 12)}`,
);
