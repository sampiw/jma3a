import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { Redis } from "@upstash/redis";
import { SESSION_COOKIE_NAME, generateSessionToken } from "@/lib/sessions/auth";
import { duration, type Pose, type Drop } from "@/app/rak-bayn/play";

const url = (
  process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
)?.trim();
const token = (
  process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN
)?.trim();
const db = url && token ? new Redis({ url, token }) : null;

// Each tick atomically updates one seat and returns the other. Keep both
// players' session digests private. Retries of a splash never score twice.
const tick = `
local key=KEYS[1]
local id=ARGV[1]
local now=tonumber(ARGV[2])
local input=cjson.decode(ARGV[3])
local data=redis.call('GET',key)
local r
local function reset(n)
 r.round=r.round+1
 r.start=n
 r.score={0,0}
 r.safe={0,0}
 r.bonus={0,0}
 r.again={false,false}
end
if not data then
 if not input.create then return 'expired' end
 r={host=id,round=0,players={false,false}}
 reset(0)
else
 if input.create then return 'retry' end
 r=cjson.decode(data)
end
local i=1
if id~=r.host then
 if r.guest and r.guest~=id then return 'full' end
 if not r.guest and input.pose then return 'expired' end
 r.guest=id
 i=2
end
local j=3-i
local p=r.players[i]
local q=r.players[j]
local live=q and now-q.at<6000
if input.pose then
 local a=input.pose
 a.at=now
 a.drop=p and p.drop or nil
 r.players[i]=a
 if r.start==0 and live then reset(now+3500) end
 if input.round==r.round then
  local d=input.drop
  if d and (not a.drop or (a.drop.id~=d.id and now-a.drop.at>=480)) then
   d.at=now
   a.drop=d
   if live and r.start>0 and now>=r.start and now<r.start+${duration} then
    local bonus=r.bonus[i]>now
    r.bonus[i]=0
    if d.hit and now>=r.safe[j] and math.abs(d.y-q.y-1)<1.9 and (d.x-q.x)^2+(d.z-q.z)^2<5.76 then
     r.score[i]=r.score[i]+(bonus and 3 or 1)
     r.safe[j]=now+2000
     if not bonus then r.bonus[j]=now+30000 end
    end
   end
  end
  if input.again and r.start>0 and now>=r.start+${duration} then
   r.again[i]=true
   if r.again[j] and live then reset(now+3500) end
  end
 end
end
redis.call('SET',key,cjson.encode(r),'EX',7200)
return cjson.encode({slot=i-1,now=now,round=r.round,start=r.start,score=r.score,bonus=r.bonus,safe=r.safe,ready=r.again[i],away=not live,other=q or nil})
`;
function inRange(n: unknown, min: number, max: number) {
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
}
function position(p: Pose | Drop) {
  return (
    p && inRange(p.x, -18, 18) && inRange(p.z, -18, 18) && inRange(p.y, -1, 24)
  );
}
export async function POST(req: NextRequest) {
  const fail = (error: string, status = 400) =>
    NextResponse.json({ error }, { status });
  if (!db) return fail("Room service offline", 503);
  if (
    !req.headers.get("content-type")?.includes("application/json") ||
    Number(req.headers.get("content-length")) > 2048
  )
    return fail("Invalid request");
  const body = await req.json().catch(() => null);
  if (!body || JSON.stringify(body).length > 2048)
    return fail("Invalid request");
  const { pose, drop, again, round } = body;
  if (pose !== undefined && (!position(pose) || !Number.isInteger(round)))
    return fail("Invalid update");
  if (drop !== undefined && (!pose || !position(drop)))
    return fail("Invalid splash");
  const create = body.create === true && !pose;
  const code = create
    ? randomBytes(5).toString("hex").toUpperCase()
    : body.code;
  if (typeof code !== "string" || !/^[A-F0-9]{10}$/.test(code))
    return fail("Check your room code");
  if (
    pose &&
    (!position(pose) ||
      !inRange(pose.a, -7, 7) ||
      !inRange(pose.s, 0, 8) ||
      typeof pose.tea !== "boolean" ||
      typeof pose.jump !== "boolean")
  )
    return fail("Invalid pose");
  if (
    drop &&
    (!position(drop) ||
      typeof drop.id !== "string" ||
      drop.id.length > 48 ||
      ![0, 1].includes(drop.c) ||
      typeof drop.hit !== "boolean")
  )
    return fail("Invalid splash");
  const cookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = cookie || generateSessionToken();
  const id = createHash("sha256").update(session).digest("hex");
  try {
    const state = await db.eval<unknown[], object | string>(
      tick,
      ["rak:v1:" + code],
      [
        id,
        Date.now(),
        JSON.stringify({ create, pose, round, drop, again: !!again }),
      ],
    );
    if (typeof state === "string")
      return fail(
        state === "full"
          ? "Both seats are taken"
          : state === "expired"
            ? "Room expired. Create a new one."
            : "Please try again",
        409,
      );
    const res = NextResponse.json({ ...state, code, duration });
    if (!cookie)
      res.cookies.set(SESSION_COOKIE_NAME, session, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: req.nextUrl.protocol === "https:",
        maxAge: 86400 * 30,
      });
    return res;
  } catch {
    return fail("Reconnecting to the café…", 503);
  }
}
