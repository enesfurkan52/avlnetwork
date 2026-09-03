import { randomUUID } from "node:crypto";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const endpoint = process.env.OBJECT_STORAGE_ENDPOINT;
const region = process.env.OBJECT_STORAGE_REGION;
const bucket = process.env.OBJECT_STORAGE_BUCKET;
const accessKeyId = process.env.OBJECT_STORAGE_ACCESS_KEY_ID;
const secretAccessKey = process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY;

if (!endpoint || !region || !bucket || !accessKeyId || !secretAccessKey) {
  throw new Error("Object Storage verification configuration is incomplete.");
}

const client = new S3Client({
  endpoint,
  region,
  forcePathStyle: true,
  credentials: { accessKeyId, secretAccessKey },
});
const key = `acceptance/${randomUUID()}.txt`;
const expected = new TextEncoder().encode("AVL Network private storage check");
let uploaded = false;

try {
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: expected,
      ContentLength: expected.byteLength,
      ContentType: "text/plain",
      CacheControl: "private, no-store",
    }),
  );
  uploaded = true;
  const result = await client.send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
  );
  if (!result.Body) throw new Error("Object Storage returned an empty body.");
  const actual = await result.Body.transformToByteArray();
  if (
    actual.byteLength !== expected.byteLength ||
    !actual.every((value, index) => value === expected[index])
  ) {
    throw new Error("Object Storage returned unexpected content.");
  }
  console.log(`object_storage=passed bucket=${bucket}`);
} finally {
  if (uploaded) {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }
  client.destroy();
}
