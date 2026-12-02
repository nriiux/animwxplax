import { describe, expect, it } from 'vitest';
import { imagePath, originalImageUrl, existingImage } from '../../scripts/anime-image-utils.mjs';

describe('physical catalog images', () => {
  it('organizes every image by anime identity', () => {
    expect(imagePath(21, 'cover', 'https://example.org/one-piece.jpg')).toMatch(/^\/anime\/21\/cover-[a-f0-9]{12}\.webp$/);
  });
  it('deduplicates proxied and original copies of the same image', () => {
    const original = 'https://example.org/cover.jpg';
    const proxied = `https://serveproxy.com/?url=${encodeURIComponent(original)}`;
    expect(originalImageUrl(proxied)).toBe(original);
    expect(imagePath(21, 'cover', proxied)).toBe(imagePath(21, 'cover', original));
  });
  it('skips files already saved but retries missing or empty images', async () => {
    expect(await existingImage('/cover.webp', async () => ({ size: 512 }))).toBe(true);
    expect(await existingImage('/cover.webp', async () => ({ size: 0 }))).toBe(false);
    expect(await existingImage('/cover.webp', async () => { throw new Error('ENOENT'); })).toBe(false);
  });
  it('changes the filename when a new cover replaces the old image', () => {
    expect(imagePath(21, 'cover', 'https://example.org/new.jpg')).not.toBe(imagePath(21, 'cover', 'https://example.org/old.jpg'));
  });
});