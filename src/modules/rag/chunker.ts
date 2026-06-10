/**
 * Splits text into overlapping chunks, preferring to break at paragraph,
 * sentence, or word boundaries (in that order) so chunks stay coherent.
 */
export function chunkText(text: string, chunkSize = 1000, overlap = 200): string[] {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  if (clean.length <= chunkSize) return [clean];

  const safeOverlap = Math.min(overlap, Math.floor(chunkSize / 2));
  const chunks: string[] = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(start + chunkSize, clean.length);

    if (end < clean.length) {
      const window = clean.slice(start, end);
      const breakAt = Math.max(
        window.lastIndexOf("\n\n"),
        window.lastIndexOf(". "),
        window.lastIndexOf("\n"),
        window.lastIndexOf(" ")
      );
      // Only honor the boundary if it doesn't make the chunk degenerately small.
      if (breakAt > chunkSize * 0.5) end = start + breakAt + 1;
    }

    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    start = Math.max(end - safeOverlap, start + 1);
  }

  return chunks;
}
