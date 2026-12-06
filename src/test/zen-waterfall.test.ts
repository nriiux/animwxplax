import { describe, expect, it } from "vitest";
import { chooseSource, WATERFALL_ORDER, PROVIDER_PRIORITY_GRACE_MS, type WTier } from "@/lib/zen-waterfall";

const tier = (key: WTier["key"], state: WTier["state"], ids: string[] = []): WTier => ({ key, name: key, state, sources: ids.map((id) => ({ id, lang: "sub" })) });
const base = { pick: null, failed: new Set<string>(), slow: false, preferred: "" };

describe("server waterfall", () => {
  it("waits for the manually chosen server even after the priority grace period", () => {
    const result = chooseSource([tier("tio", "pending"), tier("animes", "ready", ["animes:a"])], { ...base, slow: true, manualPick: "tioanime" });
    expect(result.current).toBeNull();
    expect(result.waiting?.key).toBe("tio");
  });
  it("never switches away from a failed manually selected source, including sibling streams", () => {
    const result = chooseSource([tier("animes", "ready", ["animes:a", "animes:b"]), tier("tio", "ready", ["tioanime"])], { ...base, manualPick: "animes:a", failed: new Set(["animes:a"]) });
    expect(result.current).toBeNull();
    expect(result.waiting).toBeNull();
  });
  it("keeps unavailable manual selections instead of choosing a ready backup", () => {
    const result = chooseSource([tier("tio", "out"), tier("animes", "ready", ["animes:a"])], { ...base, manualPick: "tioanime" });
    expect(result.current).toBeNull();
    expect(result.waiting).toBeNull();
  });
  it("retries the exact selected source when its failure is cleared", () => {
    expect(chooseSource([tier("animes", "ready", ["animes:a", "animes:b"])], { ...base, manualPick: "animes:b" }).current?.id).toBe("animes:b");
  });
  it("resolves a manually selected provider placeholder only within that provider", () => {
    expect(chooseSource([tier("animes", "ready", ["animes:a"]), tier("tio", "ready", ["tioanime"])], { ...base, manualPick: "animes:auto" }).current?.id).toBe("animes:a");
  });
  it("restores automatic fallback when the manual selection is cleared", () => {
    expect(chooseSource([tier("tio", "out"), tier("animes", "ready", ["animes:a"])], { ...base, manualPick: "" }).current?.id).toBe("animes:a");
  });
  it("bounds priority waiting to four seconds", () => {
    expect(PROVIDER_PRIORITY_GRACE_MS).toBe(4_000);
  });
  it("starts a ready backup after the grace period even if AnimES is still pending", () => {
    expect(chooseSource([tier("animes", "pending"), tier("animex", "ready", ["zen:sub"]), tier("tio", "pending")], { ...base, slow: true }).current?.id).toBe("zen:sub");
  });
  it("keeps a loading state when every concurrently queried provider is pending", () => {
    const result = chooseSource([tier("animes", "pending"), tier("animex", "pending"), tier("tio", "pending"), tier("latam", "pending")], { ...base, slow: true });
    expect(result.current).toBeNull();
    expect(result.waiting?.key).toBe("animes");
  });
  it("keeps an already selected working backup when a higher-priority answer arrives", () => {
    expect(chooseSource([tier("animes", "ready", ["animes:a"]), tier("animex", "ready", ["zen:sub"])], { ...base, pick: "zen:sub", slow: true }).current?.id).toBe("zen:sub");
  });
  it("prioritizes AnimES even when AnimeX answers first", () => {
    expect(WATERFALL_ORDER).toEqual(["aniflow", "animes", "animex", "tio", "latam"]);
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
