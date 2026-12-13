import { describe, expect, it } from "vitest";
import { chooseSource, tierOf, WATERFALL_ORDER, type WTier } from "@/lib/zen-waterfall";

const tier = (key: WTier["key"], state: WTier["state"], ids: string[] = []): WTier => ({ key, name: key, state, sources: ids.map((id) => ({ id, lang: "sub" })) });
const base = { pick: null, failed: new Set<string>(), slow: false, preferred: "" };

describe("AniFlow backup server", () => {
  it("follows AnimeX in the waterfall", () => { expect(WATERFALL_ORDER.slice(0, 2)).toEqual(["animex", "aniflow"]); });
  it("maps aniflow ids to its tier", () => { expect(tierOf("aniflow:katana-sub")).toBe("aniflow"); });
  it("plays AniFlow before a ready AnimeAV1", () => {
    expect(chooseSource([tier("animes", "ready", ["animes:a"]), tier("aniflow", "ready", ["aniflow:katana-sub"])], base).current?.id).toBe("aniflow:katana-sub");
  });
  it("falls back to AnimeAV1 when AniFlow has no Spanish source", () => {
    expect(chooseSource([tier("aniflow", "out"), tier("animes", "ready", ["animes:a"])], base).current?.id).toBe("animes:a");
  });
});
