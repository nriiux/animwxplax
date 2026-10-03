import { z } from "zod";

export const episodeSchema = z.object({
  key: z.string().min(1).max(600),
  season: z.number().int().nullable(),
  number: z.number().nullable(),
  title: z.string().max(500).nullable(),
  url: z.string().max(2000).nullable(),
  playback: z.array(z.string().max(2000)).max(30),
});

export const contentSchema = z.object({
  key: z.string().min(1).max(600),
  title: z.string().min(1).max(500),
  description: z.string().max(5000).nullable(),
  cover: z.string().max(2000).nullable(),
  url: z.string().max(2000).nullable(),
  kind: z.enum(["series", "movie"]),
  episodes: z.array(episodeSchema).max(3000),
});

export const discoveryResultSchema = z.object({
  contents: z.array(contentSchema).max(200),
  warnings: z.array(z.string().max(500)).max(200),
  pagesFetched: z.number(),
});

export type DiscoveredEpisode = z.infer<typeof episodeSchema>;
export type DiscoveredContent = z.infer<typeof contentSchema>;
export type DiscoveryResult = z.infer<typeof discoveryResultSchema>;

export type SyncProgress = { stage?: string; done?: number; total?: number };
