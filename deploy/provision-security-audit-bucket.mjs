import {
  CreateBucketCommand,
  GetBucketEncryptionCommand,
  GetBucketVersioningCommand,
  HeadBucketCommand,
  PutBucketEncryptionCommand,
  PutBucketPolicyCommand,
  PutBucketVersioningCommand,
  PutPublicAccessBlockCommand,
  S3Client,
} from "@aws-sdk/client-s3";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

const bucket = required("SECURITY_AUDIT_BUCKET");
if (!/^avl-network-security-audit-[a-z0-9-]+$/.test(bucket))
  throw new Error("Refusing an unexpected security-audit bucket name.");
const region = required("OBJECT_STORAGE_REGION");
const client = new S3Client({
  endpoint: required("OBJECT_STORAGE_ENDPOINT"),
  region,
  forcePathStyle: true,
  credentials: {
    accessKeyId: required("OBJECT_STORAGE_ACCESS_KEY_ID"),
    secretAccessKey: required("OBJECT_STORAGE_SECRET_ACCESS_KEY"),
  },
});

let exists = true;
try {
  await client.send(new HeadBucketCommand({ Bucket: bucket }));
} catch (error) {
  const status = error?.$metadata?.httpStatusCode;
  if (status !== 404) throw error;
  exists = false;
}
if (!exists) {
  await client.send(
    new CreateBucketCommand({
      Bucket: bucket,
      ...(region === "us-east-1"
        ? {}
        : { CreateBucketConfiguration: { LocationConstraint: region } }),
    }),
  );
}

await client.send(
  new PutPublicAccessBlockCommand({
    Bucket: bucket,
    PublicAccessBlockConfiguration: {
      BlockPublicAcls: true,
      IgnorePublicAcls: true,
      BlockPublicPolicy: true,
      RestrictPublicBuckets: true,
    },
  }),
);
await client.send(
  new PutBucketEncryptionCommand({
    Bucket: bucket,
    ServerSideEncryptionConfiguration: {
      Rules: [
        {
          ApplyServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" },
          BucketKeyEnabled: true,
        },
      ],
    },
  }),
);
await client.send(
  new PutBucketVersioningCommand({
    Bucket: bucket,
    VersioningConfiguration: { Status: "Enabled" },
  }),
);
await client.send(
  new PutBucketPolicyCommand({
    Bucket: bucket,
    Policy: JSON.stringify({
      Version: "2012-10-17",
      Statement: [
        {
          Sid: "DenyInsecureTransport",
          Effect: "Deny",
          Principal: "*",
          Action: "s3:*",
          Resource: [`arn:aws:s3:::${bucket}`, `arn:aws:s3:::${bucket}/*`],
          Condition: { Bool: { "aws:SecureTransport": "false" } },
        },
      ],
    }),
  }),
);

const [versioning, encryption] = await Promise.all([
  client.send(new GetBucketVersioningCommand({ Bucket: bucket })),
  client.send(new GetBucketEncryptionCommand({ Bucket: bucket })),
]);
if (versioning.Status !== "Enabled")
  throw new Error("Bucket versioning is not enabled.");
if (
  encryption.ServerSideEncryptionConfiguration?.Rules?.[0]
    ?.ApplyServerSideEncryptionByDefault?.SSEAlgorithm !== "AES256"
)
  throw new Error("Bucket encryption verification failed.");

console.log(`security_audit_bucket_ready=${bucket} region=${region}`);
