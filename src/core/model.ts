export type Lang = 'fr' | 'en';
export type Localized<T> = Record<Lang, T>;
export type ThemeId = 'default' | 'axiome';
export type EntryKind = 'experience' | 'skill' | 'softSkill' | 'education' | 'language' | 'hobby' | 'reference';
export type TextFields = Record<string, string | string[]>;

export interface Variant {
  id: string;
  name: string;
  /** Id of the CV this variant was written for by the assistant. */
  cvId?: string;
  content: Localized<TextFields>;
}

export interface Entry {
  id: string;
  kind: EntryKind;
  facts: Record<string, string>;
  /** Raw Markdown material about the entry. Never printed on a CV. */
  dossier?: string;
  variants: Variant[];
  tags?: string[];
}

export interface Contact {
  email: string;
  phone: string;
  linkedin: string;
  github: string;
}

export interface Profile {
  name: string;
  photo?: Blob;
  contact: Contact;
  headlines: Variant[]; // content: { title, introduction }
}

export interface CvItem {
  entryId: string;
  variantId: string;
}

export interface CvSection {
  kind: EntryKind;
  items: CvItem[];
}

export type TemplateId = 'two-columns' | 'modern';

export interface Cv {
  id: string;
  name: string;
  lang: Lang;
  theme: ThemeId;
  template: TemplateId;
  showPhoto: boolean;
  headlineVariantId: string;
  sections: CvSection[];
  offerId?: string;
  updatedAt: string;
}

export interface AtsCriterion {
  id: string;
  label: string;
  synonyms: string[];
  category: 'hardSkill' | 'softSkill' | 'title' | 'domain' | 'language' | 'education';
  importance: 'required' | 'preferred';
}

export interface JobOffer {
  id: string;
  title: string;
  company?: string;
  rawText: string;
  lang?: Lang;
  criteria?: AtsCriterion[];
  extractedAt?: string;
}

export interface Library {
  profile: Profile;
  entries: Entry[];
}
