import { describe, expect, it } from "vitest";
import { isAvailableServer, rememberedServer } from "@/lib/player-servers";
import { chooseSource, type WTier } from "@/lib/zen-waterfall";

describe("remembered playback servers", () => {
  it("removes Desu from playback choices and migrated preferences", () => {
    expect(isAvailableServer("desu")).toBe(false);
    expect(rememberedServer("desu", "")).toBeNull();
  });
  it("removes AnimPM and ani.pm from playback choices", () => {
    expect(isAvailableServer("anipm")).toBe(false);
    expect(isAvailableServer("AnimPM")).toBe(false);
    expect(isAvailableServer("ani.pm")).toBe(false);
  });
  it("reuses the last automatically played server for the next chapter", () => {
    expect(rememberedServer("", "animes:henaojara-uqload-sub")).toBe("animes:henaojara-uqload-sub");
  });
  it("keeps an explicit manual selection ahead of the last fallback", () => {
    expect(rememberedServer("tioanime", "latam:sub")).toBe("tioanime");
  });
  it("allows automatic mode to clear the remembered choice", () => {
    expect(rememberedServer("", "")).toBeNull();
  });
  it("selects the remembered server rather than another ready provider", () => {
    const tiers: WTier[] = [
      { key: "animes", name: "AnimeAV1", state: "ready", sources: [{ id: "animes:henaojara-mp4upload-sub", lang: "sub" }] },
      { key: "tio", name: "TioAnime", state: "ready", sources: [{ id: "tioanime", lang: "sub" }] },
    ];
    expect(chooseSource(tiers, { pick: rememberedServer("", "tioanime"), preferred: "", failed: new Set(), slow: false }).current?.id).toBe("tioanime");
  });
  it("falls back if the remembered AnimeX lookup takes too long", () => {
    const tiers: WTier[] = [
      { key: "animex", name: "AnimeX", state: "pending", sources: [] },
      { key: "animes", name: "AnimeAV1", state: "ready", sources: [{ id: "animes:mp4upload", lang: "sub" }] },
    ];
    expect(chooseSource(tiers, { pick: "koto:sub", preferred: "", failed: new Set(), slow: true }).current?.id).toBe("animes:mp4upload");
  });
});
