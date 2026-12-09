import { z } from 'zod';
import type { Cv, EntryKind, JobOffer, Library, Variant } from 'core/model';
import { ExchangeError, cvSchema, variantSchema } from 'core/exchange';
import { normalize } from 'core/ats/text';
import { cleanOfferTitle } from 'core/ats/title';

export const PATCH_ENTRY_KINDS = ['experience', 'skill', 'softSkill'] as const;
const ID_PREFIX = 'ats-';

export interface CvPatch {
  kind: 'cv-factory-patch';
  schemaVersion: 1;
  createdAt: string;
  offerId: string;
  note: string;
  base: { exportedAt: string; variantHashes: Record<string, string> };
  headlineVariants: Variant[];
  entryVariants: { entryId: string; variant: Variant }[];
  cvs: Cv[];
}

const patchSchema = z.object({
  kind: z.literal('cv-factory-patch'),
  schemaVersion: z.literal(1),
  createdAt: z.string(),
  offerId: z.string(),
  note: z.string(),
  base: z.object({ exportedAt: z.string(), variantHashes: z.record(z.string(), z.string()) }),
  headlineVariants: z.array(variantSchema),
  entryVariants: z.array(z.object({ entryId: z.string(), variant: variantSchema })),
  cvs: z.array(cvSchema),
});

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/** FNV-1a 32 bits over the UTF-16 code units of the text, as 8 hex digits. */
export function hashString(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** FNV-1a 32 bits over the key-sorted JSON of the variant content, as 8 hex digits. */
export function variantHash(variant: Variant): string {
  return hashString(stableStringify(variant.content));
}

/** `<day>-<slug>.json`, the slug being the cleaned offer title in lowercase without accents, words joined by `-`. */
export function patchFileName(offerTitle: string, day: string): string {
  const slug = normalize(cleanOfferTitle(offerTitle))
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join('-');
  return `${day}-${slug || 'offre'}.json`;
}

export function parsePatch(json: string): CvPatch {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ExchangeError('Patch invalide : le JSON ne peut pas être lu');
  }
  const result = patchSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(racine)'} : ${issue.message}`)
      .join(' ; ');
    throw new ExchangeError(`Patch invalide : ${details}`);
  }
  return result.data;
}

export function validatePatch(
  patch: CvPatch,
  state: { library: Library; cvs: Cv[]; offers: JobOffer[] },
): { errors: string[]; staleVariants: string[] } {
  const errors: string[] = [];
  const { library } = state;
  const entriesById = new Map(library.entries.map((e) => [e.id, e]));

  if (!state.offers.some((o) => o.id === patch.offerId)) {
    errors.push(`Offre inconnue : ${patch.offerId}`);
  }

  const seen = new Set<string>();
  const checkNewId = (id: string, label: string, existing: boolean) => {
    if (!id.startsWith(ID_PREFIX)) errors.push(`Identifiant sans préfixe « ${ID_PREFIX} » (${label}) : ${id}`);
    if (existing) errors.push(`Identifiant déjà existant (${label}) : ${id}`);
    const key = `${label}:${id}`;
    if (seen.has(key)) errors.push(`Identifiant en double dans le patch (${label}) : ${id}`);
    seen.add(key);
  };

  const headlineIds = new Set(library.profile.headlines.map((v) => v.id));
  for (const v of patch.headlineVariants) {
    checkNewId(v.id, "variante d'accroche", headlineIds.has(v.id));
  }

  for (const { entryId, variant } of patch.entryVariants) {
    const entry = entriesById.get(entryId);
    if (!entry) {
      errors.push(`Entrée inconnue : ${entryId} (variante ${variant.id})`);
      checkNewId(variant.id, `variante de ${entryId}`, false);
      continue;
    }
    if (!(PATCH_ENTRY_KINDS as readonly EntryKind[]).includes(entry.kind)) {
      errors.push(`Type d'entrée non autorisé (${entry.kind}) : ${entryId}`);
    }
    checkNewId(
      variant.id,
      `variante de ${entryId}`,
      entry.variants.some((v) => v.id === variant.id),
    );
  }

  const cvIds = new Set(state.cvs.map((c) => c.id));
  const patchHeadlines = new Set(patch.headlineVariants.map((v) => v.id));
  for (const cv of patch.cvs) {
    checkNewId(cv.id, 'CV', cvIds.has(cv.id));
    if (cv.offerId !== patch.offerId) {
      errors.push(`Le CV ${cv.id} doit référencer l'offre du patch (${patch.offerId})`);
    }
    if (!headlineIds.has(cv.headlineVariantId) && !patchHeadlines.has(cv.headlineVariantId)) {
      errors.push(`CV ${cv.id} : accroche introuvable : ${cv.headlineVariantId}`);
    }
    for (const section of cv.sections) {
      for (const { entryId, variantId } of section.items) {
        const entry = entriesById.get(entryId);
        if (!entry) {
          errors.push(`CV ${cv.id} : entrée introuvable : ${entryId}`);
          continue;
        }
        if (entry.kind !== section.kind) {
          errors.push(`CV ${cv.id} : la section ${section.kind} référence l'entrée ${entryId} de type ${entry.kind}`);
        }
        const inBase = entry.variants.some((v) => v.id === variantId);
        const inPatch = patch.entryVariants.some((p) => p.entryId === entryId && p.variant.id === variantId);
        if (!inBase && !inPatch) {
          errors.push(`CV ${cv.id} : variante introuvable : ${variantId} (entrée ${entryId})`);
        }
      }
    }
  }

  const current = new Map<string, Variant>();
  for (const v of library.profile.headlines) current.set(`headline/${v.id}`, v);
  for (const e of library.entries) for (const v of e.variants) current.set(`${e.id}/${v.id}`, v);
  const staleVariants = Object.entries(patch.base.variantHashes)
    .filter(([key, hash]) => {
      const v = current.get(key);
      return v !== undefined && variantHash(v) !== hash;
    })
    .map(([key]) => key);

  return { errors, staleVariants };
}

export function applyPatch(
  state: { library: Library; cvs: Cv[] },
  patch: CvPatch,
): { library: Library; cvs: Cv[] } {
  const { library } = state;
  return {
    library: {
      ...library,
      profile: { ...library.profile, headlines: [...library.profile.headlines, ...patch.headlineVariants] },
      entries: library.entries.map((entry) => {
        const added = patch.entryVariants.filter((p) => p.entryId === entry.id).map((p) => p.variant);
        return added.length ? { ...entry, variants: [...entry.variants, ...added] } : entry;
      }),
    },
    cvs: [...state.cvs, ...patch.cvs],
  };
}
