import { normalize } from 'core/ats/text';
import { STOPWORDS } from 'core/ats/stopwords';

const GENDER_MARK = /\b[hfmx]\s*\/\s*[hfmx](?:\s*\/\s*[hfmx])?\b/gi;
const SEPARATORS = /\s[-–—]\s|[|,–—:;]/;

/** Keeps the job title of an offer heading: drops gender marks, parentheses or brackets, contract and location. */
export function cleanOfferTitle(title: string): string {
  const withoutNoise = title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(GENDER_MARK, ' ');
  return withoutNoise.split(SEPARATORS)[0].replace(/\s+/g, ' ').trim();
}

const significantWords = (text: string): string[] =>
  normalize(text)
    .split(/[^a-z0-9+#.]+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .filter((w) => w !== '' && !STOPWORDS.has(w));

/** True when every significant word of the cleaned offer title appears in the headline title. */
export function titleCovered(offerTitle: string, headlineTitle: string): boolean {
  const wanted = significantWords(cleanOfferTitle(offerTitle));
  const have = new Set(significantWords(headlineTitle));
  return wanted.every((w) => have.has(w));
}
