const ordinal = /^\d+(?:[.-]\d+)*\.?\s*[·:]\s*/;
const optional = /\s+\[Bedarfsposition\]$/i;

/** Strip the display annotation while leaving the document wording untouched. */
export function experienceSearchTitle(title: string) {
  const clean = title.normalize('NFC').trim().replace(ordinal, '').replace(optional, '').replace(/\s+/g, ' ');
  if (clean.length <= 100) return clean;
  const cropped = clean.slice(0, 100);
  const boundary = cropped.lastIndexOf(' ');
  return boundary >= 2 ? cropped.slice(0, boundary) : cropped;
}

export function shorterExperienceSearches(title: string) {
  const terms = experienceSearchTitle(title).match(/[\p{L}][\p{L}\p{M}\p{N}-]{3,}/gu) ?? [];
  const ignored = new Set(['liefern', 'montieren', 'ausführen', 'herstellen', 'einschließlich', 'sowie', 'gemäß']);
  return [...new Set(terms.map(term => term.toLocaleLowerCase('de-DE')))]
    .filter(term => !ignored.has(term)).slice(0, 3);
}
