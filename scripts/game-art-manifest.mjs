const protectedId = 'nova_3_261193';

export function buildGameArtManifest(files, publishedGames) {
  const knownIds = new Set(publishedGames.map(game => game.id).filter(Boolean));
  const optIns = { card: new Set(), modal: new Set() };
  for (const filename of files) {
    const match = filename.match(/^([A-Za-z0-9_-]+)-(card|modal)\.webp$/);
    if (!match) continue;
    const [, id, treatment] = match;
    if (id.toLowerCase() === protectedId || !knownIds.has(id)) continue;
    optIns[treatment].add(id);
  }
  return { card: Array.from(optIns.card).sort(), modal: Array.from(optIns.modal).sort() };
}
