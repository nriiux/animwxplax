import { queryOptions } from "@tanstack/react-query";
import { getCatalogItem, getEpisode, getHeroCovers, getSeriesExtras, listCatalog } from "./catalog.functions";

export const catalogQuery = queryOptions({ queryKey: ["catalog"], queryFn: () => listCatalog() });
export const contentQuery = (id: string) =>
  queryOptions({ queryKey: ["content", id], queryFn: () => getCatalogItem({ data: { id } }) });
export const episodeQuery = (id: string) =>
  queryOptions({ queryKey: ["episode", id], queryFn: () => getEpisode({ data: { id } }) });
export const heroQuery = queryOptions({ queryKey: ["hero-covers-v4"], queryFn: () => getHeroCovers(), staleTime: 6 * 60 * 60 * 1000 });
export const extrasQuery = (title: string) =>
  queryOptions({ queryKey: ["series-extras", title], queryFn: () => getSeriesExtras({ data: { title } }), staleTime: 6 * 60 * 60 * 1000 });
import { getSeriesInfo } from "./catalog.functions";
export const seriesInfoQuery = (title: string) =>
  queryOptions({ queryKey: ["series-info", title], queryFn: () => getSeriesInfo({ data: { title } }), staleTime: 12 * 60 * 60 * 1000 });
import { getCatalogGenres } from "./catalog.functions";
export const genresQuery = (titles: string[]) =>
  queryOptions({ queryKey: ["catalog-genres", titles.length, titles[0] ?? ""], queryFn: () => getCatalogGenres({ data: { titles } }), staleTime: 12 * 60 * 60 * 1000 });
