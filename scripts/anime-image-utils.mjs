import { createHash } from 'node:crypto';

export function originalImageUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.hostname === 'serveproxy.com') return url.searchParams.get('url') || value;
  } catch { return ''; }
  return value;
}

export function imagePath(id, role, source) {
  const folder = String(id).replace(/[^a-zA-Z0-9-]/g, '');
  if (!folder || !['cover', 'banner'].includes(role)) throw new Error('Invalid image identity');
  const hash = createHash('sha256').update(originalImageUrl(source)).digest('hex').slice(0, 12);
  return `/anime/${folder}/${role}-${hash}.webp`;
}

export async function existingImage(path, stat) {
  try { return (await stat(path)).size > 0; } catch { return false; }
}