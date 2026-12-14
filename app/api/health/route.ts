import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/app/lib/db";
import { checkRedisHealth } from "@/app/lib/redis";

export const dynamic = "force-dynamic";

export async function GET() {
  const [database, redis] = await Promise.all([
    checkDatabaseHealth(),
    checkRedisHealth(),
  ]);

  const ok = database.ok;

  return NextResponse.json(
    {
      ok,
      timestamp: new Date().toISOString(),
      services: {
        database,
        redis,
      },
    },
    {
      status: ok ? 200 : 503,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
