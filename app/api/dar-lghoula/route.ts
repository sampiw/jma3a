import { Redis } from "@upstash/redis";
import { randomBytes, createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateSessionToken, SESSION_COOKIE_NAME } from "@/lib/sessions/auth";

const url = (
  process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
)?.trim();
const token = (
  process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN
)?.trim();
const db = url && token ? new Redis({ url, token }) : null;
const count = z.number().int().min(0).max(1e8),
  axis = z.number().min(-1).max(1);
import { houseState } from "@/app/dar-night/party";
import { weddingState } from "@/app/dar-night/wedding/state";
const common = z.object({
  signal: z.string().max(12000).optional(),
  code: z.string().regex(/^(?:[A-F0-9]{8})?$/),
  leader: z.enum(["noura", "driss", "hiba"]),
  input: z.object({
    x: axis,
    y: axis,
    ax: axis.optional(),
    ay: axis.optional(),
    dash: count,
    skill: count,
    attack: count.default(0),
    held: z.boolean().default(false),
    charged: z.boolean().default(false),
    special: count.default(0),
    ult: count.optional(),
    pick: z.number().int().min(-1).max(2),
  }),
});
const schema = z.union([
  common.extend({ wedding: z.literal("house"), world: houseState.nullable() }),
  common.extend({ wedding: z.literal(true), world: weddingState.nullable() }),
  common.extend({
    wedding: z.literal(false).optional(),
    world: z
      .object({
        phase: z.enum(["play", "draft", "win", "loss"]),
        heroes: z.array(z.object({}).passthrough()).length(2),
        enemies: z.array(z.unknown()).max(12),
        fx: z.array(z.unknown()).max(140),
        shades: z.array(z.unknown()).max(10),
      })
      .passthrough()
      .nullable(),
  }),
]);
// Keep snapshots as opaque JSON strings so Redis preserves empty arrays.
const swap = `
local k=KEYS[1]
local id=ARGV[1]
local now=tonumber(ARGV[2])
local host=redis.call('HGET',k,'host')
if ARGV[3]=='new' then
 if host then return 'retry' end
 redis.call('HSET',k,'host',id)
 host=id
elseif not host then return 'gone' end
local i='0'
local j='1'
if host~=id then
 local guest=redis.call('HGET',k,'guest')
 if guest and guest~=id then return 'full' end
 if ARGV[5]=='state' then return 'denied' end
 redis.call('HSET',k,'guest',id)
 i='1'
 j='0'
end
redis.call('HSET',k,'p'..i,ARGV[4],'t'..i,now)
redis.call('EXPIRE',k,300)
return cjson.encode({slot=tonumber(i),online=(now-tonumber(redis.call('HGET',k,'t'..j) or 0)<3500),peer=redis.call('HGET',k,'p'..j) or ''})
`;
export async function POST(req: NextRequest) {
  const fail = (error: string, status = 400) =>
    NextResponse.json({ error }, { status });
  if (!db) return fail("Room service unavailable", 503);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 32768
  )
    return fail("Invalid update");
  const raw = await req.text();
  if (raw.length > 32768) return fail("Update too large");
  let data;
  try {
    data = schema.parse(JSON.parse(raw));
  } catch {
    return fail("Check the room code or try again.");
  }
  const code = data.code || randomBytes(4).toString("hex").toUpperCase();
  const cookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = cookie || generateSessionToken();
  const id = createHash("sha256").update(session).digest("hex");
  try {
    const info = await db.eval<
      unknown[],
      string | { slot: number; online: boolean; peer: string }
    >(
      swap,
      [
        (data.wedding === "house"
          ? "dar:house:"
          : data.wedding
            ? "dar:wed:"
            : "dar:v1:") + code,
      ],
      [
        id,
        Date.now(),
        data.code ? "tick" : "new",
        JSON.stringify(data),
        data.world ? "state" : "input",
      ],
    );
    if (typeof info === "string")
      return fail(
        info === "full"
          ? "Both places are taken."
          : info === "gone"
            ? "Room expired or code incorrect."
            : "Please open a new room.",
        409,
      );
    const peer = info.peer ? JSON.parse(info.peer) : {};
    const res = NextResponse.json({
      slot: info.slot,
      code,
      online: info.online,
      signal: peer.signal,
      leader: peer.leader ?? null,
      input: peer.input,
      world: peer.world ?? null,
    });
    if (!cookie)
      res.cookies.set(SESSION_COOKIE_NAME, session, {
        sameSite: "lax",
        path: "/",
        httpOnly: true,
        secure: req.nextUrl.protocol === "https:",
        maxAge: 86400 * 30,
      });
    return res;
  } catch {
    return fail("Room service unavailable", 503);
  }
}
