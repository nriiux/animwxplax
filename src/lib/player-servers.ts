/** Persist provider identities only, never expiring playback URLs. */
export function isAvailableServer(id: string): boolean {
  return !/^(desu|anipm|animpm|ani[.]pm)(:|$)/i.test(id);
}

export function rememberedServer(manual: string, last: string): string | null {
  const id = manual || last;
  return id && isAvailableServer(id) ? id : null;
}
