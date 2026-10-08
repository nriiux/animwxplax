import { queryOptions } from "@tanstack/react-query";
import { getCatalogItem, getEpisode, getHeroCovers, listCatalog } from "./catalog.functions";

export const catalogQuery = queryOptions({ queryKey: ["catalog"], queryFn: () => listCatalog() });
export const contentQuery = (id: string) =>
  queryOptions({ queryKey: ["content", id], queryFn: () => getCatalogItem({ data: { id } }) });
export const episodeQuery = (id: string) =>
  queryOptions({ queryKey: ["episode", id], queryFn: () => getEpisode({ data: { id } }) });
export const heroQuery = queryOptions({ queryKey: ["hero-covers-v4"], queryFn: () => getHeroCovers(), staleTime: 6 * 60 * 60 * 1000 });
