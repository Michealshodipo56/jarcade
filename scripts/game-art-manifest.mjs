const protectedId = 'nova_3_261193';

export function buildGameArtManifest(files, publishedGames) {
  const knownIds = new Set(publishedGames.map(game => game.id).filter(Boolean));
  const optIns = { card: new Set(), modal: new Set(), thumbnails: new Set() };
  for (const filename of files) {
    const small = filename.match(/^([A-Za-z0-9_-]+)-card-480\.webp$/);
    if (small && knownIds.has(small[1]) && small[1].toLowerCase() !== protectedId) optIns.thumbnails.add(small[1]);
    const match = filename.match(/^([A-Za-z0-9_-]+)-(card|modal)\.webp$/);
    if (!match) continue;
    const [, id, treatment] = match;
    if (id.toLowerCase() === protectedId || !knownIds.has(id)) continue;
    optIns[treatment].add(id);
  }
  return { card: Array.from(optIns.card).sort(), modal: Array.from(optIns.modal).sort(), thumbnails: Array.from(optIns.thumbnails).sort() };
}
