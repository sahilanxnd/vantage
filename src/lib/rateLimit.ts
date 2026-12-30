import { createHash } from "crypto";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { rateLimits } from "./schema";

/**
 * A daily cap on live agent queries from one visitor.
 *
 * Every query costs real money against my own API key, and the site is
 * public, so without this one person with a loop could empty the account
 * overnight. The three example conversations on /ask are served from saved
 * answers and never reach this check — most visitors never spend anything.
 *
 * The visitor is a salted hash of their IP address. The raw address is never
 * written down. A hash is enough to count against and useless for anything
 * else, which is the only reason it is acceptable to store at all.
 */

export const DAILY_LIMIT = Number(process.env.AGENT_DAILY_LIMIT ?? 5);

/** Rotating the secret resets everyone's count, which is a feature. */
const SALT = process.env.AUTH_SECRET ?? "vantage-dev-salt";

function visitorId(ip: string): string {
  return createHash("sha256").update(SALT).update(ip).digest("hex").slice(0, 32);
}

/** UTC day, so the window is the same for everyone and needs no timezone. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Vercel puts the real client address first in x-forwarded-for. Everything
 * after it is the proxy chain and is not the visitor.
 */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export type LimitResult = { allowed: boolean; used: number; limit: number; remaining: number };

/**
 * Counts one query against the visitor's day and says whether to proceed.
 *
 * If the database is unreachable this allows the request. That is a deliberate
 * choice: a rate limiter that takes the whole site down when its own storage
 * blips has caused a worse outage than the one it prevents. The spend cap set
 * in the Anthropic console is the real backstop, and it cannot fail open.
 */
export async function consume(req: Request): Promise<LimitResult> {
  const limit = DAILY_LIMIT;
  const visitor = visitorId(clientIp(req));
  const day = today();
  const id = `${visitor}:${day}`;

  try {
    const db = await getDb();
    const rows = await db.select().from(rateLimits).where(eq(rateLimits.id, id)).limit(1);
    const used = rows[0]?.count ?? 0;

    if (used >= limit) {
      return { allowed: false, used, limit, remaining: 0 };
    }

    if (rows[0]) {
      await db
        .update(rateLimits)
        .set({ count: sql`${rateLimits.count} + 1`, updatedAt: Date.now() })
        .where(and(eq(rateLimits.id, id), eq(rateLimits.day, day)));
    } else {
      await db.insert(rateLimits).values({ id, visitor, day, count: 1, updatedAt: Date.now() });
    }

    const nowUsed = used + 1;
    return { allowed: true, used: nowUsed, limit, remaining: Math.max(0, limit - nowUsed) };
  } catch (e) {
    console.error("rateLimit: storage unavailable, allowing request —", e);
    return { allowed: true, used: 0, limit, remaining: limit };
  }
}
