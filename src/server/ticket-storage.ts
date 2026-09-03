import "server-only";

import {
  DeleteObjectsCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectVersionsCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

import { getServerEnvironment } from "./env";
import { HttpProblem } from "./http";

const MAX_TICKET_IMAGE_BYTES = 1024 * 1024;
let client: S3Client | undefined;

function storage() {
  const environment = getServerEnvironment();
  if (
    !environment.objectStorageEndpoint ||
    !environment.objectStorageRegion ||
    !environment.objectStorageBucket ||
    !environment.objectStorageAccessKeyId ||
    !environment.objectStorageSecretAccessKey
  )
    throw new HttpProblem(
      503,
      "Attachments unavailable",
      "Ticket image storage is temporarily unavailable.",
    );
  client ??= new S3Client({
    endpoint: environment.objectStorageEndpoint,
    region: environment.objectStorageRegion,
    forcePathStyle: true,
    credentials: {
      accessKeyId: environment.objectStorageAccessKeyId,
      secretAccessKey: environment.objectStorageSecretAccessKey,
    },
  });
  return { client, bucket: environment.objectStorageBucket };
}

export async function putTicketImage(
  objectKey: string,
  body: Uint8Array,
  contentType: string,
) {
  const target = storage();
  await target.client.send(
    new PutObjectCommand({
      Bucket: target.bucket,
      Key: objectKey,
      Body: body,
      ContentLength: body.byteLength,
      ContentType: contentType,
      CacheControl: "private, no-store",
    }),
  );
}

export async function deleteTicketImage(objectKey: string) {
  const target = storage();
  await target.client.send(
    new DeleteObjectCommand({ Bucket: target.bucket, Key: objectKey }),
  );
}

export async function deleteTicketImageVersions(objectKey: string) {
  const target = storage();
  let keyMarker: string | undefined;
  let versionIdMarker: string | undefined;
  do {
    const page = await target.client.send(
      new ListObjectVersionsCommand({
        Bucket: target.bucket,
        Prefix: objectKey,
        ...(keyMarker ? { KeyMarker: keyMarker } : {}),
        ...(versionIdMarker ? { VersionIdMarker: versionIdMarker } : {}),
      }),
    );
    const objects = [...(page.Versions ?? []), ...(page.DeleteMarkers ?? [])]
      .filter((item) => item.Key === objectKey && item.VersionId)
      .map((item) => ({ Key: objectKey, VersionId: item.VersionId! }));
    if (objects.length)
      await target.client.send(
        new DeleteObjectsCommand({
          Bucket: target.bucket,
          Delete: { Objects: objects, Quiet: true },
        }),
      );
    keyMarker = page.NextKeyMarker;
    versionIdMarker = page.NextVersionIdMarker;
    if (!page.IsTruncated) break;
  } while (keyMarker);
  await deleteTicketImage(objectKey);
}

export async function getTicketImage(
  objectKey: string,
  expectedByteLength: number,
  expectedContentType: string,
) {
  const target = storage();
  const result = await target.client.send(
    new GetObjectCommand({ Bucket: target.bucket, Key: objectKey }),
  );
  if (!result.Body)
    throw new HttpProblem(
      404,
      "Attachment not found",
      "The ticket attachment is unavailable.",
    );
  if (
    !Number.isSafeInteger(result.ContentLength) ||
    result.ContentLength! <= 0 ||
    result.ContentLength! > MAX_TICKET_IMAGE_BYTES ||
    result.ContentLength !== expectedByteLength ||
    result.ContentType !== expectedContentType
  )
    throw new HttpProblem(
      422,
      "Attachment integrity check failed",
      "The ticket attachment failed its stored metadata validation.",
    );
  const body = await result.Body.transformToByteArray();
  if (
    body.byteLength !== expectedByteLength ||
    body.byteLength > MAX_TICKET_IMAGE_BYTES
  )
    throw new HttpProblem(
      422,
      "Attachment integrity check failed",
      "The ticket attachment failed its size validation.",
    );
  return {
    body,
    contentType: expectedContentType,
  };
}
