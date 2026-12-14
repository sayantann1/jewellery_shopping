import { PrismaClient } from "@prisma/client";

const TRANSIENT_PRISMA_CODES = new Set([
  "P1001", // Can't reach database server
  "P1002", // Database server timed out
  "P1008", // Operations timed out
  "P1017", // Server has closed the connection
  "P2024", // Timed out fetching a new connection from the connection pool
]);

const TRANSIENT_ERROR_PATTERNS = [
  "can't reach database server",
  "connection terminated unexpectedly",
  "server has closed the connection",
  "connection reset",
  "econnreset",
  "etimedout",
  "econnrefused",
  "socket hang up",
  "connection timed out",
  "too many clients",
  "remaining connection slots",
];

function isTransientDbError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string; cause?: unknown };
  if (err.code && TRANSIENT_PRISMA_CODES.has(err.code)) {
    return true;
  }
  const message = (err.message ?? "").toLowerCase();
  if (TRANSIENT_ERROR_PATTERNS.some((pattern) => message.includes(pattern))) {
    return true;
  }
  if (err.cause) {
    return isTransientDbError(err.cause);
  }
  return false;
}

function getNormalizedDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;

  try {
    const url = new URL(raw);
    if (url.hostname.includes("neon.tech")) {
      // Allow enough time for Neon compute to wake from 5-min auto-suspend.
      if (!url.searchParams.has("connect_timeout")) {
        url.searchParams.set("connect_timeout", "15");
      }
      if (!url.searchParams.has("pool_timeout")) {
        url.searchParams.set("pool_timeout", "15");
      }
      if (
        url.hostname.includes("-pooler.") &&
        !url.searchParams.has("pgbouncer")
      ) {
        url.searchParams.set("pgbouncer", "true");
      }
    }
    return url.toString();
  } catch {
    return raw;
  }
}

const RETRY_DELAYS_MS = [500, 1200, 2500];

const prismaClientSingleton = () => {
  const datasourceUrl = getNormalizedDatabaseUrl();
  const baseClient = new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

  return baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          let lastError: unknown;
          for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
            try {
              return await query(args);
            } catch (error) {
              lastError = error;
              if (
                attempt === RETRY_DELAYS_MS.length ||
                !isTransientDbError(error)
              ) {
                throw error;
              }
              await new Promise((resolve) =>
                setTimeout(resolve, RETRY_DELAYS_MS[attempt])
              );
            }
          }
          throw lastError;
        },
      },
    },
  });
};

declare const globalThis: {
  prismaGlobal: ReturnType<typeof prismaClientSingleton>;
} & typeof global;

const prisma = globalThis.prismaGlobal ?? prismaClientSingleton();

// Cache across all environments so warm serverless instances reuse the pool.
globalThis.prismaGlobal = prisma;

export async function checkDatabaseHealth(): Promise<{
  ok: boolean;
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();
  let lastError: unknown;

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { ok: true, latencyMs: Date.now() - start };
    } catch (error) {
      lastError = error;
      if (attempt === RETRY_DELAYS_MS.length || !isTransientDbError(error)) {
        break;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, RETRY_DELAYS_MS[attempt])
      );
    }
  }

  return {
    ok: false,
    latencyMs: Date.now() - start,
    error:
      lastError instanceof Error ? lastError.message : "Database check failed",
  };
}

export default prisma;
