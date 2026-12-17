import { idle, type Input, type Leader, type World } from "./types";
type Reply<W> = {
  online: boolean;
  leader: Leader | null;
  input: Input;
  world: W | null;
  slot: 0 | 1;
  code: string;
};
export type RoomLink<W = World> = {
  slot: 0 | 1;
  code: string;
  close: () => void;
  direct: () => boolean;
  exchange: (
    input: Input,
    world: W | null,
    leader: Leader,
  ) => Promise<Reply<W>>;
};
const encode = (data: unknown) =>
  JSON.stringify(data, (_, v) =>
    typeof v === "number" ? Math.round(v * 1000) / 1000 : v,
  );
async function send<W>(
  wedding: boolean | "house",
  code: string,
  input: Input,
  world: W | null,
  leader: Leader,
  signal?: string,
): Promise<Reply<W> & { signal?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    typeof wedding === "string" && !code ? 30000 : 7000,
  );
  try {
    const res = await fetch("/api/dar-lghoula", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: encode({ input, world, code, leader, signal, wedding }),
      signal: controller.signal,
    });
    const reply = await res.json();
    if (!res.ok) throw new Error(reply.error || "Connection lost");
    if (!reply.input) reply.input = idle();
    return reply;
  } finally {
    clearTimeout(timer);
  }
}
export async function enter<W = World>(
  code: string,
  leader: Leader,
  validateWedding?: (w: unknown) => w is W,
  mode?: "house",
): Promise<RoomLink<W>> {
  const room = await send<W>(
    mode ?? !!validateWedding,
    code,
    idle(),
    null,
    leader,
  );
  if (code && room.slot === 0)
    throw new Error("Open the invite on your friend’s device.");
  let pc: RTCPeerConnection | undefined, pipe: RTCDataChannel | undefined;
  let local = "",
    seen = "",
    last = 0,
    seq = 0,
    received = 0,
    refresh = 0,
    closed = false;
  let latest: Reply<W> = room;
  function bind(ch: RTCDataChannel) {
    pipe = ch;
    ch.onmessage = (e) => {
      if (typeof e.data !== "string" || e.data.length > 32768) return;
      try {
        const p = JSON.parse(e.data);
        if (
          p.seq <= received ||
          !Number.isInteger(p.seq) ||
          !p.input ||
          !["noura", "driss", "hiba"].includes(p.leader)
        )
          return;
        const i = p.input;
        if (
          ![
            i.x,
            i.y,
            i.skill,
            i.dash,
            i.pick,
            i.attack,
            i.special,
            i.ult ?? 0,
          ].every(Number.isFinite) ||
          typeof i.held !== "boolean" ||
          typeof i.charged !== "boolean" ||
          ![i.ax ?? 0, i.ay ?? 0].every(
            (v) => Number.isFinite(v) && Math.abs(v) <= 1,
          ) ||
          Math.abs(i.x) > 1 ||
          Math.abs(i.y) > 1 ||
          !Number.isInteger(i.pick)
        )
          return;
        if (
          room.slot &&
          p.world &&
          (validateWedding
            ? !validateWedding(p.world)
            : !Array.isArray(p.world.heroes) ||
              p.world.heroes.length !== 2 ||
              !Array.isArray(p.world.enemies) ||
              !Array.isArray(p.world.shades) ||
              !Array.isArray(p.world.fx))
        )
          return;
        received = p.seq;
        latest = {
          ...room,
          online: true,
          input: i,
          leader: p.leader,
          world: room.slot ? p.world : null,
        };
        last = performance.now();
      } catch {}
    };
  }
  const direct = () =>
    pipe?.readyState === "open" && last > 0 && performance.now() - last < 1200;
  const close = () => {
    closed = true;
    pipe?.close();
    pc?.close();
  };
  async function signal(other?: string) {
    if (closed || typeof RTCPeerConnection === "undefined") return;
    if (!pc) {
      pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });
      pc.onicecandidate = () => {
        local = pc?.localDescription?.sdp || local;
      };
      if (room.slot === 0) {
        bind(
          pc.createDataChannel("dar", { ordered: false, maxRetransmits: 0 }),
        );
        await pc.setLocalDescription(await pc.createOffer());
        local = pc.localDescription?.sdp || "";
      } else pc.ondatachannel = (e) => bind(e.channel);
    }
    if (!other || seen === other) return;
    if (!pc.remoteDescription) {
      await pc.setRemoteDescription({
        type: room.slot ? "offer" : "answer",
        sdp: other,
      });
      if (room.slot) {
        await pc.setLocalDescription(await pc.createAnswer());
        local = pc.localDescription?.sdp || "";
      }
    } else {
      for (const line of other.split("\r\n"))
        if (line.startsWith("a=candidate:") && !seen.includes(line))
          await pc.addIceCandidate({
            candidate: line.slice(2),
            sdpMLineIndex: 0,
          });
    }
    seen = other;
  }
  if (!room.slot || room.online) void signal(room.signal).catch(() => {});
  return {
    code: room.code,
    slot: room.slot,
    close,
    direct,
    exchange: async (input, world, leader) => {
      if (pipe?.readyState === "open" && pipe.bufferedAmount < 48000)
        pipe.send(encode({ input, world, leader, seq: ++seq }));
      if (direct()) {
        if (performance.now() > refresh) {
          refresh = performance.now() + 1200;
          void send(
            mode ?? !!validateWedding,
            room.code,
            input,
            world,
            leader,
            local,
          ).catch(() => {});
        }
        return latest;
      }
      const reply = await send(
        mode ?? !!validateWedding,
        room.code,
        input,
        world,
        leader,
        local,
      );
      if (reply.online && reply.signal)
        void signal(reply.signal).catch(() => {});
      return direct() ? latest : reply;
    },
  };
}
