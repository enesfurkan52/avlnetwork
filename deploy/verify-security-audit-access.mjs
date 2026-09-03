import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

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

const key = `deployment-probes/${crypto.randomUUID()}.txt`;
try {
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: "AVL Network security audit access probe",
      CacheControl: "private, no-store",
      ServerSideEncryption: "AES256",
    }),
  );
} finally {
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

console.log(`security_audit_access_verified=${bucket}`);
