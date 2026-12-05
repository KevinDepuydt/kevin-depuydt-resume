import { Bike, Briefcase, GraduationCap, HeartHandshake, Languages, UserRound, Wrench, type LucideIcon } from 'lucide-react';
import type { EntryKind, Lang, TextFields } from 'core/model';

export interface FactDef {
  key: string;
  label: string;
}

export interface TextFieldDef {
  key: string;
  label: string;
  multiline?: boolean;
  list?: boolean;
}

export interface KindFields {
  facts: FactDef[];
  text: TextFieldDef[];
}

const labelOnly: KindFields = { facts: [], text: [{ key: 'label', label: 'Libellé' }] };

export const ENTRY_FIELDS: Record<EntryKind, KindFields> = {
  experience: {
    facts: [{ key: 'company', label: 'Entreprise' }],
    text: [
      { key: 'title', label: 'Intitulé' },
      { key: 'date', label: 'Dates' },
      { key: 'type', label: 'Type' },
      { key: 'location', label: 'Lieu' },
      { key: 'technologies', label: 'Technologies' },
      { key: 'description', label: 'Description', multiline: true },
      { key: 'context', label: 'Contexte', multiline: true },
      { key: 'details', label: 'Détails (un par ligne)', list: true },
    ],
  },
  education: {
    facts: [{ key: 'school', label: 'École' }],
    text: [
      { key: 'date', label: 'Dates' },
      { key: 'diploma', label: 'Diplôme' },
      { key: 'diplomaDetails', label: 'Détails du diplôme' },
      { key: 'location', label: 'Lieu' },
    ],
  },
  skill: labelOnly,
  softSkill: labelOnly,
  language: labelOnly,
  hobby: labelOnly,
  reference: {
    facts: [
      { key: 'name', label: 'Nom' },
      { key: 'contact', label: 'Contact' },
    ],
    text: [{ key: 'job', label: 'Poste' }],
  },
};

export const DOSSIER_KINDS: EntryKind[] = ['experience', 'education'];

export const DOSSIER_TEMPLATE = `## Contexte
Entreprise, secteur, taille, équipe, clients.

## Rôle et périmètre
Responsabilités, autonomie, encadrement.

## Projets
### <projet>
- Problème :
- Actions :
- Stack :
- Résultat :

## Technologies et méthodes
Liste exhaustive, avec le niveau d'usage.

## Réalisations chiffrées
Chiffres vérifiables.

## À ne pas dire
Confidentialité, noms de clients.`;

export const KIND_TABS: { kind: EntryKind; label: string; icon: LucideIcon }[] = [
  { kind: 'experience', label: 'Expériences', icon: Briefcase },
  { kind: 'education', label: 'Formations', icon: GraduationCap },
  { kind: 'skill', label: 'Compétences', icon: Wrench },
  { kind: 'softSkill', label: 'Soft skills', icon: HeartHandshake },
  { kind: 'language', label: 'Langues', icon: Languages },
  { kind: 'hobby', label: "Centres d'intérêt", icon: Bike },
  { kind: 'reference', label: 'Références', icon: UserRound },
];

export const HEADLINE_FIELDS: TextFieldDef[] = [
  { key: 'title', label: 'Titre' },
  { key: 'introduction', label: 'Introduction', multiline: true },
];

export const LANGS: Lang[] = ['fr', 'en'];

export function isFilled(value: string | string[] | undefined): boolean {
  if (Array.isArray(value)) return value.some((v) => v.trim() !== '');
  return (value ?? '').trim() !== '';
}

export function hasMissingTranslation(
  content: Record<Lang, TextFields>,
  fields: TextFieldDef[],
): boolean {
  return fields.some((f) => isFilled(content.fr[f.key]) !== isFilled(content.en[f.key]));
}
