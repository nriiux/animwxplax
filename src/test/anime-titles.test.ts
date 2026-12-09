import { describe, expect, it } from "vitest";
import { bestTitleMatch, normTitle, titleScore, titleVariants } from "@/lib/anime-titles";
import { animeAliases, providerJson, searchAnime, SEARCH_BUDGET_MS } from "@/lib/provider-search.server";
import { afterEach, vi } from "vitest";

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("anime identity matching", () => {
  it("searches the base name and confirmed alternative titles", () => {
    const variants = titleVariants(["Solo Leveling: Arise from the Shadow", "Ore dake Level Up na Ken Season 2", "Solo Leveling Season 2"]);
    expect(variants).toContain("Solo Leveling");
    expect(variants).toContain("Ore dake Level Up na Ken Season 2");
    expect(variants).toContain("Solo Leveling S2");
  });
  it("recognizes alternate season notation", () => {
    expect(titleScore("Solo Leveling 2nd Season", ["Solo Leveling Season 2"])).toBe(1);
  });
  it("rejects another season even if the franchise matches", () => {
    expect(titleScore("Solo Leveling Season 1", ["Solo Leveling Season 2"])).toBe(0);
    expect(titleScore("Solo Leveling", ["Solo Leveling Season 2"])).toBe(0);
  });
  it("accepts a confirmed translated title without inventing translations", () => {
    expect(titleScore("Shingeki no Kyojin", ["Attack on Titan", "Shingeki no Kyojin"])).toBe(1);
    expect(titleScore("Naruto Shippuden", ["Naruto"])).toBe(0);
  });
  it("preserves native titles", () => {
    expect(normTitle("進撃の巨人")).toBe("進撃の巨人");
    expect(titleScore("別の作品", ["進撃の巨人"])).toBe(0);
  });
  it("tolerates minor spelling differences", () => {
    expect(titleScore("Shingeki no Kyojinn", ["Shingeki no Kyojin"])).toBeGreaterThan(0.9);
  });
  it("does not mix parts or movies with the series", () => {
    expect(titleScore("Attack on Titan Part 1", ["Attack on Titan Part 2"])).toBe(0);
    expect(titleScore("Demon Slayer Movie", ["Demon Slayer"])).toBe(0);
  });
  it("ranks exact identities above fuzzy matches", () => {
    expect(bestTitleMatch(["Shingeki no Kyojinn", "Shingeki no Kyojin"], ["Shingeki no Kyojin"], (t) => [t])).toBe("Shingeki no Kyojin");
  });
});

describe("bounded progressive provider search", () => {
  it("continues after empty results and uses an alternative title", async () => {
    const search = vi.fn(async (q: string) => q === "Shingeki no Kyojin" ? ["Shingeki no Kyojin"] : []);
    expect(await searchAnime(["Attack on Titan", "Shingeki no Kyojin"], Date.now() + SEARCH_BUDGET_MS, search, (t) => [t])).toBe("Shingeki no Kyojin");
    expect(search).toHaveBeenCalledWith("Shingeki no Kyojin");
  });
  it("caps simultaneous search calls at two", async () => {
    let active = 0, peak = 0;
    await searchAnime(["First: Subtitle", "Second", "Third"], Date.now() + SEARCH_BUDGET_MS, async () => {
      active++; peak = Math.max(active, peak); await Promise.resolve(); active--; return [];
    }, (t: string) => [t]);
    expect(peak).toBe(2);
  });
  it("does not reject a fuzzy hit repeated across query variants", async () => {
    expect(await searchAnime(["Shingeki no Kyojin", "Attack on Titan"], Date.now() + 5000, async () => ["Shingeki no Kyojinn"], (t) => [t])).toBe("Shingeki no Kyojinn");
  });
  it("retries a search after an empty result rather than remembering the miss", async () => {
    const search = vi.fn(async () => [] as string[]);
    expect(await searchAnime(["Attack on Titan"], Date.now() + 5000, search, (t) => [t])).toBeNull();
    search.mockResolvedValue(["Attack on Titan"]);
    expect(await searchAnime(["Attack on Titan"], Date.now() + 5000, search, (t) => [t])).toBe("Attack on Titan");
  });
  it("does not issue requests past the deadline", async () => {
    const search = vi.fn(async () => []);
    expect(await searchAnime(["Attack on Titan"], Date.now() - 1, search, (t: string) => [t])).toBeNull();
    expect(search).not.toHaveBeenCalled();
    const fetchMock = vi.spyOn(globalThis, "fetch");
    expect(await providerJson("https://example.com", Date.now() - 1)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("does not cache metadata failures", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { Media: { title: { english: "Attack on Titan", romaji: "Shingeki no Kyojin", native: "進撃の巨人" }, synonyms: [] } } })));
    expect(await animeAliases(16498, "Attack on Titan", Date.now() + 5000)).toEqual(["Attack on Titan"]);
    expect(await animeAliases(16498, "Attack on Titan", Date.now() + 5000)).toContain("Shingeki no Kyojin");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
describe("TioAnime title variants", () => {
  it("matches compact spellings", () => {
    expect(titleScore("Dandadan", ["DAN DA DAN"])).toBe(1);
    expect(titleVariants(["DAN DA DAN"])).toContain("dandadan");
  });
  it("accepts a sequel listing with an appended arc name", () => {
    expect(titleScore("Ore dake Level Up na Ken Season 2: Arise from the Shadow", ["Ore dake Level Up na Ken Season 2"])).toBeGreaterThan(0.9);
    expect(titleScore("Shingeki no Kyojin: Lost Girls", ["Shingeki no Kyojin"])).toBe(0);
  });
  it("searches the title without its trailing subtitle", () => {
    expect(titleVariants(["Bleach: Sennen Kessen-hen - Soukoku-tan"])).toContain("Bleach: Sennen Kessen-hen");
  });
});
