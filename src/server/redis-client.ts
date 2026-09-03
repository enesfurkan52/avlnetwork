import "server-only";

import { createClient, type RedisClientType } from "redis";

import { getServerEnvironment } from "./env";

let redisPromise: Promise<RedisClientType> | undefined;

export async function getServerRedis(): Promise<RedisClientType> {
  redisPromise ??= (async () => {
    const client = createClient({ url: getServerEnvironment().redisUrl });
    client.on("error", (error) => {
      console.error("Redis connection error", {
        name: error.name,
        code:
          typeof (error as { code?: unknown }).code === "string"
            ? (error as { code: string }).code
            : undefined,
      });
    });
    await client.connect();
    return client as RedisClientType;
  })();
  return redisPromise;
}

export async function closeServerRedis(): Promise<void> {
  const pending = redisPromise;
  redisPromise = undefined;
  if (!pending) return;
  const client = await pending;
  if (client.isOpen) await client.quit();
}
