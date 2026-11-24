import { describe, expect, it } from "vitest";
import { chooseSource, type WTier } from "@/lib/zen-waterfall";

const tier = (key: WTier["key"], state: WTier["state"], ids: string[] = []): WTier => ({ key, name: key, state, sources: ids.map((id) => ({ id, lang: "sub" })) });
const base = { pick: null, failed: new Set<string>(), slow: false, preferred: "" };

describe("server waterfall", () => {
  it("plays AnimeX first when it has the episode", () => {
    const r = chooseSource([tier("animex", "ready", ["zen:sub"]), tier("tio", "idle"), tier("animes", "idle"), tier("latam", "idle")], base);
    expect(r.current?.id).toBe("zen:sub");
  });
  it("goes AnimeX → TioAnime → AnimeAV1 → LatamAnime when each lacks the episode", () => {
    expect(chooseSource([tier("animex", "out"), tier("tio", "ready", ["tioanime"]), tier("animes", "idle"), tier("latam", "idle")], base).current?.id).toBe("tioanime");
    expect(chooseSource([tier("animex", "out"), tier("tio", "out"), tier("animes", "ready", ["animes:a"]), tier("latam", "idle")], base).current?.id).toBe("animes:a");
    expect(chooseSource([tier("animex", "out"), tier("tio", "out"), tier("animes", "out"), tier("latam", "ready", ["latam:sub"])], base).current?.id).toBe("latam:sub");
  });
  it("waits for the next server while it loads instead of skipping it", () => {
    const r = chooseSource([tier("animex", "out"), tier("tio", "out"), tier("animes", "pending"), tier("latam", "idle")], base);
    expect(r.current).toBeNull();
    expect(r.waiting?.key).toBe("animes");
  });
  it("skips a failed source and moves to the next server", () => {
    const r = chooseSource([tier("animex", "ready", ["zen:sub"]), tier("tio", "ready", ["tioanime"]), tier("animes", "idle"), tier("latam", "idle")], { ...base, failed: new Set(["zen:sub"]) });
    expect(r.current?.id).toBe("tioanime");
  });
  it("skips AnimeX while it is slow", () => {
    const r = chooseSource([tier("animex", "pending"), tier("tio", "ready", ["tioanime"]), tier("animes", "idle"), tier("latam", "idle")], { ...base, slow: true });
    expect(r.current?.id).toBe("tioanime");
  });
});
