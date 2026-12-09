import type { StructureIssue } from 'core/ats/score';

/** French labels of the ATS structure issues (ATS panel, assistant proposal cards). */
export const ISSUE_LABELS: Record<StructureIssue['code'], string> = {
  twoColumns: 'Gabarit deux colonnes',
  missingContact: 'Coordonnées incomplètes',
  langMismatch: "Langue différente de l'offre",
  titleMismatch: "Titre différent de l'offre",
  overflow: 'Dépasse une page',
  requiredMissing: 'Critère obligatoire absent',
  keywordStuffing: 'Répétition de mots-clés',
};
