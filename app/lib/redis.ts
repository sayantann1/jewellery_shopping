import { Redis } from "@upstash/redis";

let redisClient: Redis | null = null;

export function isRedisConfigured(): boolean {
  return Boolean(process.env.REDIS_URL && process.env.REDIS_TOKEN);
}

export function getRedis(): Redis | null {
  if (!isRedisConfigured()) {
    return null;
  }
  if (!redisClient) {
    redisClient = new Redis({
      url: process.env.REDIS_URL!,
      token: process.env.REDIS_TOKEN!,
    });
  }
  return redisClient;
}

export const redis = new Proxy({} as Redis, {
  get(_target, prop) {
    const client = getRedis();
    if (!client) {
      throw new Error(
        "Redis is not configured (missing REDIS_URL or REDIS_TOKEN)."
      );
    }
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export async function checkRedisHealth(): Promise<{
  ok: boolean;
  configured: boolean;
  latencyMs?: number;
  error?: string;
}> {
  const client = getRedis();
  if (!client) {
    return { ok: true, configured: false };
  }

  const start = Date.now();
  try {
    // Write a tiny heartbeat key so Upstash sees active commands and does not
    // archive the free-tier database due to inactivity.
    await client.set("health:keepalive", new Date().toISOString(), {
      ex: 172800,
    });
    return { ok: true, configured: true, latencyMs: Date.now() - start };
  } catch (error) {
    return {
      ok: false,
      configured: true,
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : "Redis check failed",
    };
  }
}
