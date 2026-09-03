import { ListObjectVersionsCommand, S3Client } from "@aws-sdk/client-s3";

const endpoint = process.env.OBJECT_STORAGE_ENDPOINT;
const region = process.env.OBJECT_STORAGE_REGION;
const bucket = process.env.OBJECT_STORAGE_BUCKET;
const accessKeyId = process.env.OBJECT_STORAGE_ACCESS_KEY_ID;
const secretAccessKey = process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY;

if (!endpoint || !region || !bucket || !accessKeyId || !secretAccessKey) {
  throw new Error("Object Storage inventory configuration is incomplete.");
}
if (new URL(endpoint).protocol !== "https:") {
  throw new Error("Object Storage inventory requires HTTPS.");
}

const client = new S3Client({
  endpoint,
  region,
  forcePathStyle: true,
  credentials: { accessKeyId, secretAccessKey },
});

const objects = [];
let keyMarker;
let versionIdMarker;

try {
  do {
    const page = await client.send(
      new ListObjectVersionsCommand({
        Bucket: bucket,
        KeyMarker: keyMarker,
        VersionIdMarker: versionIdMarker,
        MaxKeys: 1000,
      }),
    );

    for (const version of page.Versions ?? []) {
      objects.push({
        key: version.Key,
        versionId: version.VersionId,
        isLatest: version.IsLatest ?? false,
        lastModified: version.LastModified?.toISOString(),
        etag: version.ETag,
        size: version.Size,
        storageClass: version.StorageClass,
        deleted: false,
      });
    }
    for (const marker of page.DeleteMarkers ?? []) {
      objects.push({
        key: marker.Key,
        versionId: marker.VersionId,
        isLatest: marker.IsLatest ?? false,
        lastModified: marker.LastModified?.toISOString(),
        deleted: true,
      });
    }

    keyMarker = page.NextKeyMarker;
    versionIdMarker = page.NextVersionIdMarker;
    if (page.IsTruncated && !keyMarker) {
      throw new Error("Object Storage returned an invalid pagination cursor.");
    }
  } while (keyMarker);

  process.stdout.write(
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        endpointOrigin: new URL(endpoint).origin,
        region,
        bucket,
        objectVersionCount: objects.length,
        objects,
      },
      null,
      2,
    )}\n`,
  );
} finally {
  client.destroy();
}
