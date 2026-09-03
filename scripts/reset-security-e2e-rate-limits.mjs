import { createClient } from "redis";

const redisUrl = process.env.REDIS_URL;
if (!redisUrl || process.env.AVL_E2E_REDIS_RESET_ALLOWED !== "true") {
  throw new Error("The isolated E2E rate-limit reset is not authorized.");
}

const parsed = new URL(redisUrl);
const loopbackHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
if (!loopbackHosts.has(parsed.hostname) || parsed.port !== "56379") {
  throw new Error("Refusing to reset rate limits outside isolated E2E Redis.");
}

const client = createClient({ url: redisUrl });
client.on("error", () => undefined);

try {
  await client.connect();
  const keys = await client.keys("avl:rate-limit:*");
  if (keys.length > 0) await client.del(keys);
  console.log(`Cleared ${keys.length} isolated E2E rate-limit keys.`);
} finally {
  if (client.isOpen) await client.quit();
}
