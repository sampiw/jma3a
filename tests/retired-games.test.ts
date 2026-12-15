import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/rooms/route";
import { getGameDefinition } from "@/games";
import { RoomStore } from "@/lib/rooms/store";

describe("Games removed from Jma3a", () => {
  it.each(["rami3d","ksida3d","taxifare3d"] as const)("refuses new %s rooms and switches", async gameId => {
    expect(getGameDefinition(gameId)).toBeUndefined();
    const req = new NextRequest("http://localhost/api/rooms", {
      method: "POST", body: JSON.stringify({ gameId, hostNickname: "Test" }),
    });
    expect((await POST(req)).status).toBe(410);
    const store = new RoomStore();
    await expect(store.createRoom("Test",gameId,"MULTI_PHONE","darija","guest")).rejects.toThrow("Game unavailable");
  });

  it("keeps the other café games and Derb Kick registered", () => {
    for (const id of ["ronda3d","hez23d","derb-kick"] as const) expect(getGameDefinition(id)?.id).toBe(id);
  });
});
