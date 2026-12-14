import { cookies } from "next/headers";
import { Cart } from "./interfaces";
import { getRedis } from "./redis";

const REDIS_TIMEOUT_MS = 2500;
const COOKIE_PREFIX = "jewelzz_cart_";

function cookieNameForUser(userId: string): string {
  return `${COOKIE_PREFIX}${userId}`;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return await Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Redis operation timed out")), ms)
    ),
  ]);
}

function readCookieCart(userId: string): Cart | null {
  try {
    const raw = cookies().get(cookieNameForUser(userId))?.value;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cart;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCookieCart(userId: string, cart: Cart): void {
  try {
    cookies().set(cookieNameForUser(userId), JSON.stringify(cart), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  } catch {
    // Ignore when called outside a mutable cookie context
  }
}

function deleteCookieCart(userId: string): void {
  try {
    cookies().delete(cookieNameForUser(userId));
  } catch {
    // Ignore when called outside a mutable cookie context
  }
}

export async function getCart(userId?: string | null): Promise<Cart | null> {
  if (!userId) return null;

  const client = getRedis();
  if (client) {
    try {
      const cart = await withTimeout(
        client.get<Cart>(`cart-${userId}`),
        REDIS_TIMEOUT_MS
      );
      if (cart) return cart;
    } catch (error) {
      console.error("Redis getCart failed, using cookie fallback:", error);
    }
  }

  return readCookieCart(userId);
}

export async function setCart(userId: string, cart: Cart): Promise<void> {
  if (!userId) return;

  const client = getRedis();
  if (client) {
    try {
      await withTimeout(
        client.set(`cart-${userId}`, cart),
        REDIS_TIMEOUT_MS
      );
      deleteCookieCart(userId);
      return;
    } catch (error) {
      console.error("Redis setCart failed, saving to cookie fallback:", error);
    }
  }

  writeCookieCart(userId, cart);
}

export async function clearCart(userId?: string | null): Promise<void> {
  if (!userId) return;

  const client = getRedis();
  if (client) {
    try {
      await withTimeout(client.del(`cart-${userId}`), REDIS_TIMEOUT_MS);
    } catch (error) {
      console.error("Redis clearCart failed:", error);
    }
  }

  deleteCookieCart(userId);
}
