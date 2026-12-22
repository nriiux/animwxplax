import { describe, it, expect, vi } from 'vitest';
import { findAnime } from '@/lib/anime-search.server';

const naruto = { title: 'Naruto', slug: 'naruto-20', anilistId: 20, cover: '/cover.webp' };
const fallback = { data: { Page: { media: [{ id: 20, title: { romaji: 'Naruto' }, coverImage: { extraLarge: '/cover.webp' }, format: 'TV' }] } } };
describe('anime search', () => {
  it('returns AnimeX results without an additional enrichment request', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ success: true, data: { media: [naruto] } }));
    expect(await findAnime('Naruto', request)).toEqual([naruto]);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('escapes titles with spaces and punctuation', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ data: { media: [naruto] } }));
    await findAnime('Naruto & friends', request);
    expect(request.mock.calls[0]?.[0]).toContain('q=Naruto%20%26%20friends');
  });
  it.each(['empty', 'offline', 'invalid'])('uses AniList when AnimeX is %s', async (mode) => {
    const request = vi.fn<typeof fetch>();
    if (mode === 'offline') request.mockRejectedValueOnce(new Error('offline'));
    else request.mockResolvedValueOnce(Response.json(mode === 'empty' ? { data: { media: [] } } : { success: false }, { status: mode === 'invalid' ? 503 : 200 }));
    request.mockResolvedValueOnce(Response.json(fallback));
    expect(await findAnime('Naruto', request)).toEqual([expect.objectContaining({ title: 'Naruto', anilistId: 20, slug: 'naruto-20' })]);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it('returns empty only after a successful fallback confirms no matches', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ data: { media: [] } })).mockResolvedValueOnce(Response.json({ data: { Page: { media: [] } } }));
    expect(await findAnime('zzzznomatches', request)).toEqual([]);
  });
  it('reports failures instead of pretending there are no matching anime', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ success: false })).mockResolvedValueOnce(Response.json({ errors: [{ message: 'unavailable' }] }, { status: 503 }));
    await expect(findAnime('Naruto', request)).rejects.toThrow('No se pudo completar');
  });
});