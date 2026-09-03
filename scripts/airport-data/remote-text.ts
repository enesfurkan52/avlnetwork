import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";

const USER_AGENT = "AVL-Network-Airport-Importer/1.0";

export async function* remoteTextLines(
  sourceUri: string,
): AsyncGenerator<string> {
  const url = new URL(sourceUri);
  if (url.protocol !== "https:") {
    throw new Error(
      `Only HTTPS airport data sources are accepted: ${sourceUri}`,
    );
  }

  const response = await fetch(url, {
    headers: {
      Accept: "text/plain,text/csv,application/gzip;q=0.9,*/*;q=0.1",
      "User-Agent": USER_AGENT,
    },
    redirect: "follow",
    signal: AbortSignal.timeout(15 * 60_000),
  });
  if (!response.ok || !response.body) {
    throw new Error(
      `Airport source request failed (${response.status}) for ${sourceUri}`,
    );
  }

  let stream: Readable = Readable.fromWeb(
    response.body as ReadableStream<Uint8Array>,
  );
  if (url.pathname.toLowerCase().endsWith(".gz")) {
    stream = stream.pipe(createGunzip());
  }

  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of lines) yield line;
  } finally {
    lines.close();
    stream.destroy();
  }
}
