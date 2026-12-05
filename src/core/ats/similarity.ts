import { normalize } from 'core/ats/text';
import { STOPWORDS } from 'core/ats/stopwords';

const tokens = (text: string): string[] =>
  normalize(text)
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter((w) => w !== '' && !STOPWORDS.has(w));

const paragraphs = (text: string): string[] => text.split(/\n\s*\n/).filter((p) => p.trim() !== '');

/** Cosine similarity of the TF-IDF vectors of two texts, in [0, 1] rounded to 2 decimals (idf over both texts' paragraphs). */
export function tfidfCosine(a: string, b: string): number {
  const docsA = tokens(a);
  const docsB = tokens(b);
  if (docsA.length === 0 || docsB.length === 0) return 0;

  const corpus = [...paragraphs(a), ...paragraphs(b)].map((p) => new Set(tokens(p)));
  const idf = (term: string): number => {
    const df = corpus.filter((p) => p.has(term)).length;
    return Math.log((1 + corpus.length) / (1 + df)) + 1;
  };
  const vector = (words: string[]): Map<string, number> => {
    const tf = new Map<string, number>();
    for (const w of words) tf.set(w, (tf.get(w) ?? 0) + 1);
    return new Map([...tf].map(([w, n]) => [w, n * idf(w)]));
  };
  const va = vector(docsA);
  const vb = vector(docsB);
  let dot = 0;
  for (const [w, x] of va) dot += x * (vb.get(w) ?? 0);
  const norm = (v: Map<string, number>) => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0));
  const result = dot / (norm(va) * norm(vb));
  return Math.round(Math.min(1, result) * 100) / 100;
}
