import { describe, expect, it } from "vitest";
import { backupsNeeded, chooseSource, WATERFALL_ORDER, PROVIDER_PRIORITY_GRACE_MS, type WTier } from "@/lib/zen-waterfall";

const tier = (key: WTier["key"], state: WTier["state"], ids: string[] = []): WTier => ({ key, name: key, state, sources: ids.map((id) => ({ id, lang: "sub" })) });
const base = { pick: null, failed: new Set<string>(), slow: false, preferred: "" };

describe("server waterfall", () => {
  it("waits for the manually chosen server even after the priority grace period", () => {
    const result = chooseSource([tier("tio", "pending"), tier("animes", "ready", ["animes:a"])], { ...base, slow: true, manualPick: "tioanime" });
    expect(result.current).toBeNull();
    expect(result.waiting?.key).toBe("tio");
  });
  it("uses a ready alternative when the manually selected source failed", () => {
    const result = chooseSource([tier("animes", "ready", ["animes:a", "animes:b"]), tier("tio", "ready", ["tioanime"])], { ...base, manualPick: "animes:a", failed: new Set(["animes:a"]) });
    expect(result.current?.id).toBe("animes:b");
    expect(result.waiting).toBeNull();
  });
  it("recovers unavailable manual selections with a ready backup", () => {
    const result = chooseSource([tier("tio", "out"), tier("animes", "ready", ["animes:a"])], { ...base, manualPick: "tioanime" });
    expect(result.current?.id).toBe("animes:a");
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
    expect(result.waiting?.key).toBe("animex");
  });
  it("keeps an already selected working backup when a higher-priority answer arrives", () => {
    expect(chooseSource([tier("animes", "ready", ["animes:a"]), tier("animex", "ready", ["zen:sub"])], { ...base, pick: "zen:sub", slow: true }).current?.id).toBe("zen:sub");
  });
  it("prioritizes AnimeX over all other ready providers", () => {
    expect(WATERFALL_ORDER).toEqual(["animex", "aniflow", "animes", "tio", "latam"]);
    expect(chooseSource([tier("animex", "ready", ["zen:sub"]), tier("animes", "ready", ["animes:a"])], base).current?.id).toBe("zen:sub");
  });
  it("waits for AnimeX before using a ready backup", () => {
    const r = chooseSource([tier("animex", "pending"), tier("animes", "ready", ["animes:a"])], base);
    expect(r.current).toBeNull();
    expect(r.waiting?.key).toBe("animex");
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
  it("uses AnimeX ahead of other providers with failed streams", () => {
    expect(chooseSource([tier("animes", "ready", ["animes:a", "animes:b"]), tier("animex", "ready", ["zen:sub"])], { ...base, failed: new Set(["animes:a"]) }).current?.id).toBe("zen:sub");
  });
  it("ignores a stale playback pick after its manual server has failed", () => {
    const result = chooseSource([tier("animex", "ready", ["zen:sub"]), tier("tio", "ready", ["tioanime"])], { ...base, pick: "tioanime", manualPick: "tioanime", failed: new Set(["tioanime"]) });
    expect(result.current?.id).toBe("zen:sub");
  });
});


describe("AnimeX language preference", () => {
  it("prefers Spanish subtitles over English even on a remembered preferred provider", () => {
    const sources: WTier["sources"] = [
      { id: "english:sub", lang: "sub", subtitles: [{ label: "English" }] },
      { id: "spanish:sub", lang: "sub", subtitles: [{ label: "Español" }] },
    ];
    expect(chooseSource([{ key: "animex", name: "AnimeX", state: "ready", sources }], { ...base, preferred: "english" }).current?.id).toBe("spanish:sub");
  });
  it("accepts English subtitles when no Spanish source exists", () => {
    expect(chooseSource([tier("animex", "ready", ["english:sub"])], base).current?.id).toBe("english:sub");
  });
  it("accepts dubbed audio when no subtitled stream exists", () => {
    expect(chooseSource([{ key: "animex", name: "AnimeX", state: "ready", sources: [{ id: "english:dub", lang: "dub" }] }], base).current?.id).toBe("english:dub");
  });
});

describe("backups behind AnimeX", () => {
  it("never wakes backups while AnimeX is still answering or already playable", () => {
    expect(backupsNeeded("pending", "")).toBe(false);
    expect(backupsNeeded("ready", "")).toBe(false);
  });
  it("wakes backups when AnimeX has no video or the viewer chose another server", () => {
    expect(backupsNeeded("out", "")).toBe(true);
    expect(backupsNeeded("pending", "tioanime")).toBe(true);
    expect(backupsNeeded("pending", "animex:auto")).toBe(false);
  });
});
