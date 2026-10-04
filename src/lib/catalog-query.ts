import { queryOptions } from "@tanstack/react-query";
import { getCatalogItem, listCatalog } from "./catalog.functions";

export const catalogQuery = queryOptions({ queryKey: ["catalog"], queryFn: () => listCatalog() });
export const contentQuery = (id: string) =>
  queryOptions({ queryKey: ["content", id], queryFn: () => getCatalogItem({ data: { id } }) });
