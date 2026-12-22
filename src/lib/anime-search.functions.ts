import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { findAnime } from './anime-search.server';

export const getAnimeSearch = createServerFn({ method: 'GET' })
  .inputValidator((data) => z.object({ term: z.string().trim().min(3).max(200) }).parse(data))
  .handler(({ data }) => findAnime(data.term));