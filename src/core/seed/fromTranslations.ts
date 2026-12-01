import type { Cv, Entry, EntryKind, Lang, Profile, TextFields, Variant } from 'core/model';

export interface LegacyExperience {
  title: string;
  company: string;
  date: string;
  type: string;
  location: string;
  technologies: string;
  description?: string;
  context?: string;
  details?: string[];
  show?: boolean;
}

export interface LegacyEducation {
  date: string;
  diploma: string;
  diplomaDetails: string;
  school: string;
  location: string;
}

export interface LegacyReference {
  name: string;
  job: string;
  contact: string;
}

export interface LegacyTranslations {
  contact: { email: string; phone: string; github: string; linkedin: string };
  skills: { list: string[] };
  'soft-skills': { list: string[] };
  languages: { list: string[] };
  hobbies: { list: string[] };
  profile: { name: string; job: string };
  professional: {
    profile: { introduction: string };
    experiences: { list: LegacyExperience[] };
  };
  education: { list: LegacyEducation[] };
  references: { list: LegacyReference[] };
}

export type SeedProfile = Omit<Profile, 'photo'>;

export interface SeedFile {
  schemaVersion: 1;
  exportedAt: string;
  profile: SeedProfile;
  entries: Entry[];
  cvs: Cv[];
  offers: [];
}

export interface SeedResult {
  library: { profile: SeedProfile; entries: Entry[] };
  cv: Cv;
}

export const SEED_TIMESTAMP = '2026-01-01T00:00:00.000Z';

const DEFAULT_VARIANT_NAME = 'par défaut';

function pair<T>(listName: string, fr: T[], en: T[]): Array<{ fr: T; en: T }> {
  if (fr.length !== en.length) {
    throw new Error(`List "${listName}" has different lengths: fr=${fr.length}, en=${en.length}`);
  }
  return fr.map((item, i) => ({ fr: item, en: en[i] }));
}

function defaultVariant(entryId: string, content: Record<Lang, TextFields>): Variant {
  return { id: `${entryId}-default`, name: DEFAULT_VARIANT_NAME, content };
}

function simpleEntries(
  kind: EntryKind,
  prefix: string,
  listName: string,
  fr: string[],
  en: string[],
): Entry[] {
  return pair(listName, fr, en).map((p, i) => {
    const id = `${prefix}-${i}`;
    return {
      id,
      kind,
      facts: {},
      variants: [defaultVariant(id, { fr: { label: p.fr }, en: { label: p.en } })],
    };
  });
}

function experienceText(e: LegacyExperience): TextFields {
  return {
    title: e.title,
    date: e.date,
    type: e.type,
    location: e.location,
    technologies: e.technologies,
    description: e.description ?? '',
    context: e.context ?? '',
    details: e.details ?? [],
  };
}

function educationText(e: LegacyEducation): TextFields {
  return {
    date: e.date,
    diploma: e.diploma,
    diplomaDetails: e.diplomaDetails,
    location: e.location,
  };
}

export function fromTranslations(fr: LegacyTranslations, en: LegacyTranslations): SeedResult {
  const experiences = pair('professional.experiences.list', fr.professional.experiences.list, en.professional.experiences.list);
  const experienceEntries: Entry[] = experiences.map((p, i) => {
    const id = `exp-${i}`;
    return {
      id,
      kind: 'experience',
      facts: { company: p.fr.company },
      variants: [defaultVariant(id, { fr: experienceText(p.fr), en: experienceText(p.en) })],
    };
  });
  const visibleExperienceIds = experiences
    .map((p, i) => (p.fr.show === false ? null : `exp-${i}`))
    .filter((id): id is string => id !== null);

  const educationEntries: Entry[] = pair('education.list', fr.education.list, en.education.list).map((p, i) => {
    const id = `edu-${i}`;
    return {
      id,
      kind: 'education',
      facts: { school: p.fr.school },
      variants: [defaultVariant(id, { fr: educationText(p.fr), en: educationText(p.en) })],
    };
  });

  const referenceEntries: Entry[] = pair('references.list', fr.references.list, en.references.list).map((p, i) => {
    const id = `ref-${i}`;
    return {
      id,
      kind: 'reference',
      facts: { name: p.fr.name, contact: p.fr.contact },
      variants: [defaultVariant(id, { fr: { job: p.fr.job }, en: { job: p.en.job } })],
    };
  });

  const skillEntries = simpleEntries('skill', 'skill', 'skills.list', fr.skills.list, en.skills.list);
  const softSkillEntries = simpleEntries('softSkill', 'softSkill', 'soft-skills.list', fr['soft-skills'].list, en['soft-skills'].list);
  const languageEntries = simpleEntries('language', 'language', 'languages.list', fr.languages.list, en.languages.list);
  const hobbyEntries = simpleEntries('hobby', 'hobby', 'hobbies.list', fr.hobbies.list, en.hobbies.list);

  const headline: Variant = {
    id: 'headline-default',
    name: DEFAULT_VARIANT_NAME,
    content: {
      fr: { title: fr.profile.job, introduction: fr.professional.profile.introduction },
      en: { title: en.profile.job, introduction: en.professional.profile.introduction },
    },
  };

  const profile: SeedProfile = {
    name: en.profile.name,
    contact: {
      email: en.contact.email,
      phone: en.contact.phone,
      linkedin: en.contact.linkedin,
      github: en.contact.github,
    },
    headlines: [headline],
  };

  const toItems = (entries: Entry[]) => entries.map((e) => ({ entryId: e.id, variantId: e.variants[0].id }));
  const visibleExperiences = experienceEntries.filter((e) => visibleExperienceIds.includes(e.id));

  const cv: Cv = {
    id: 'cv-main',
    name: 'CV principal',
    lang: 'fr',
    theme: 'default',
    template: 'two-columns',
    showPhoto: true,
    headlineVariantId: headline.id,
    sections: [
      { kind: 'skill', items: toItems(skillEntries) },
      { kind: 'softSkill', items: toItems(softSkillEntries) },
      { kind: 'language', items: toItems(languageEntries) },
      { kind: 'hobby', items: toItems(hobbyEntries) },
      { kind: 'experience', items: toItems(visibleExperiences) },
      { kind: 'education', items: toItems(educationEntries) },
    ],
    updatedAt: SEED_TIMESTAMP,
  };

  return {
    library: {
      profile,
      entries: [
        ...experienceEntries,
        ...skillEntries,
        ...softSkillEntries,
        ...educationEntries,
        ...languageEntries,
        ...hobbyEntries,
        ...referenceEntries,
      ],
    },
    cv,
  };
}
