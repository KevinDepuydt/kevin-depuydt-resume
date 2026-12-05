/** Normalized (lowercase, no accents) French and English stopwords ignored when comparing titles. */
export const STOPWORDS: Set<string> = new Set([
  'de', 'du', 'des', 'la', 'le', 'les', 'en', 'et', 'au', 'aux', 'd', 'l', 'un', 'une', 'pour', 'sur', 'chez', 'avec',
  'of', 'the', 'and', 'a', 'an', 'for', 'to', 'in', 'with', 'at', 'on',
  'h', 'f', 'm', 'x',
]);
