import { describe, expect, it } from "vitest";
import { chooseSource, WATERFALL_ORDER, type WTier } from "@/lib/zen-waterfall";

const tier = (key: WTier["key"], state: WTier["state"], ids: string[] = []): WTier => ({ key, name: key, state, sources: ids.map((id) => ({ id, lang: "sub" })) });
const base = { pick: null, failed: new Set<string>(), slow: false, preferred: "" };

describe("server waterfall", () => {
  it("prioritizes AnimES even when AnimeX answers first", () => {
    expect(WATERFALL_ORDER).toEqual(["animes", "animex", "tio", "latam"]);
    expect(chooseSource([tier("animex", "ready", ["zen:sub"]), tier("animes", "ready", ["animes:a"])], base).current?.id).toBe("animes:a");
  });
  it("waits for the first priority instead of prematurely using AnimeX", () => {
    const r = chooseSource([tier("animex", "ready", ["zen:sub"]), tier("animes", "pending")], base);
    expect(r.current).toBeNull();
    expect(r.waiting?.key).toBe("animes");
  });
  it("falls back to AnimeX when AnimES lacks the episode", () => {
    expect(chooseSource([tier("animes", "out"), tier("animex", "ready", ["zen:sub"])], base).current?.id).toBe("zen:sub");
  });
  it("skips slow AnimeX after AnimES fails", () => {
    expect(chooseSource([tier("animes", "out"), tier("animex", "pending"), tier("tio", "ready", ["tioanime"])], { ...base, slow: true }).current?.id).toBe("tioanime");
  });
  it("uses LatamAnime if all previous providers lack the episode", () => {
    expect(chooseSource([tier("animes", "out"), tier("animex", "out"), tier("tio", "out"), tier("latam", "ready", ["latam:sub"])], base).current?.id).toBe("latam:sub");
  });
  it("preserves the manually selected server despite automatic priority", () => {
    expect(chooseSource([tier("animes", "ready", ["animes:a"]), tier("tio", "ready", ["tioanime"])], { ...base, pick: "tioanime" }).current?.id).toBe("tioanime");
  });
  it("skips failed streams within AnimES before changing provider", () => {
    expect(chooseSource([tier("animes", "ready", ["animes:a", "animes:b"]), tier("animex", "ready", ["zen:sub"])], { ...base, failed: new Set(["animes:a"]) }).current?.id).toBe("animes:b");
  });
});
