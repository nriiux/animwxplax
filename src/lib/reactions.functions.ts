import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { readReactions, writeReaction } from "./reactions.server";

const key = z.object({ slug: z.string().min(1).max(200), episode: z.number().int().min(0).max(100_000), device: z.string().uuid() });

export const getReactions = createServerFn({ method: "GET" })
  .inputValidator((d) => key.parse(d))
  .handler(async ({ data }) => readReactions(data));

export const setReaction = createServerFn({ method: "POST" })
  .inputValidator((d) => key.extend({ vote: z.enum(["like", "dislike"]).nullable() }).parse(d))
  .handler(async ({ data }) => writeReaction(data, data.vote));
