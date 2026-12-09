import { z } from 'zod';
import type { Cv, Entry, JobOffer, Library, Profile, TemplateId } from 'core/model';

export const SCHEMA_VERSION = 1;

export interface ExchangeFile {
  schemaVersion: 1;
  exportedAt: string;
  profile: Omit<Profile, 'photo'> & { photo?: string /* data URL */ };
  entries: Entry[];
  cvs: Cv[];
  offers: JobOffer[];
}

export class ExchangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExchangeError';
  }
}

const lang = z.enum(['fr', 'en']);
const themeId = z.enum(['default', 'axiome']);
/** Template ids that no longer exist, mapped to their replacement (old exports, patches and databases). */
export const LEGACY_TEMPLATES: Record<string, TemplateId> = { 'one-column': 'modern' };

const templateId = z
  .enum(['two-columns', 'modern', ...(Object.keys(LEGACY_TEMPLATES) as [string, ...string[]])])
  .transform((id): TemplateId => LEGACY_TEMPLATES[id] ?? (id as TemplateId));
const entryKind = z.enum(['experience', 'skill', 'softSkill', 'education', 'language', 'hobby', 'reference']);

const textFields = z.record(z.string(), z.union([z.string(), z.array(z.string())]));
const localized = <T extends z.ZodType>(schema: T) => z.object({ fr: schema, en: schema });

export const variantSchema = z.object({
  id: z.string(),
  name: z.string(),
  cvId: z.string().optional(),
  content: localized(textFields),
});

const entry = z.object({
  id: z.string(),
  kind: entryKind,
  facts: z.record(z.string(), z.string()),
  dossier: z.string().optional(),
  variants: z.array(variantSchema).min(1),
  tags: z.array(z.string()).optional(),
});

const profile = z.object({
  name: z.string(),
  photo: z.string().optional(),
  contact: z.object({
    email: z.string(),
    phone: z.string(),
    linkedin: z.string(),
    github: z.string(),
  }),
  headlines: z.array(variantSchema).min(1),
});

export const cvSchema = z.object({
  id: z.string(),
  name: z.string(),
  lang,
  theme: themeId,
  template: templateId,
  showPhoto: z.boolean(),
  headlineVariantId: z.string(),
  sections: z.array(
    z.object({
      kind: entryKind,
      items: z.array(z.object({ entryId: z.string(), variantId: z.string() })),
    }),
  ),
  offerId: z.string().optional(),
  updatedAt: z.string(),
});

const criterion = z.object({
  id: z.string(),
  label: z.string(),
  synonyms: z.array(z.string()),
  category: z.enum(['hardSkill', 'softSkill', 'title', 'domain', 'language', 'education']),
  importance: z.enum(['required', 'preferred']),
});

const offer = z.object({
  id: z.string(),
  title: z.string(),
  company: z.string().optional(),
  rawText: z.string(),
  lang: lang.optional(),
  criteria: z.array(criterion).optional(),
  extractedAt: z.string().optional(),
});

const exchangeFile = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  exportedAt: z.string(),
  profile,
  entries: z.array(entry),
  cvs: z.array(cvSchema),
  offers: z.array(offer),
});

const CHUNK = 0x8000;

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return `data:${blob.type};base64,${btoa(binary)}`;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match || !match[2]) throw new ExchangeError('Photo invalide : data URL base64 attendue');
  let binary: string;
  try {
    binary = atob(match[3]);
  } catch {
    throw new ExchangeError('Photo invalide : base64 corrompu');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: match[1] });
}

export async function serialize(data: { library: Library; cvs: Cv[]; offers: JobOffer[] }): Promise<string> {
  const { photo, ...profileRest } = data.library.profile;
  const file: ExchangeFile = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    profile: photo ? { ...profileRest, photo: await blobToDataUrl(photo) } : profileRest,
    entries: data.library.entries,
    cvs: data.cvs,
    offers: data.offers,
  };
  return JSON.stringify(file, null, 2);
}

export async function parse(json: string): Promise<{ library: Library; cvs: Cv[]; offers: JobOffer[] }> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ExchangeError('JSON invalide : le fichier ne peut pas être lu');
  }

  const version = (raw as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (version !== SCHEMA_VERSION) {
    throw new ExchangeError(
      `Version de schéma non supportée : ${String(version)} (version attendue : ${SCHEMA_VERSION})`,
    );
  }

  const result = exchangeFile.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(racine)'} : ${issue.message}`)
      .join(' ; ');
    throw new ExchangeError(`Fichier invalide : ${details}`);
  }

  const { profile: fileProfile, entries, cvs, offers } = result.data;
  const { photo, ...profileRest } = fileProfile;
  return {
    library: {
      profile: photo ? { ...profileRest, photo: dataUrlToBlob(photo) } : profileRest,
      entries,
    },
    cvs,
    offers,
  };
}
