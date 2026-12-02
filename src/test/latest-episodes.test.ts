import { describe, expect, it } from "vitest";
import { latestEpisodeImage, type LatestEpisode } from "@/lib/animex";
const episode: LatestEpisode = { animeTitle: "ONE PIECE", slug: "one-piece-21", anilistId: 21, episode: 1, cover: "https://example.org/cover.jpg", thumbnail: "https://example.org/episode.jpg", banner: "https://example.org/banner.jpg" };
describe("latest episode imagery", () => {
  it("uses the anime banner instead of its portrait cover", () => {
    expect(latestEpisodeImage(episode)).toBe("https://example.org/banner.jpg");
  });
  it("keeps a usable image when the source has no banner", () => {
    expect(latestEpisodeImage({ ...episode, banner: null })).toBe("https://example.org/episode.jpg");
  });
});
