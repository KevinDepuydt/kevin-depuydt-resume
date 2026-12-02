import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Cv, Entry, JobOffer, Library } from 'core/model';
import { scoreCv } from 'core/ats/score';
import type { CriterionResult, StructureIssue, Suggestion } from 'core/ats/score';
import type { Zone } from 'core/ats/text';
import { getDeveloperActivityYears } from 'helpers/dates';
import { setVariant, toggleItem } from 'pages/compose/compose';
import { entryLabel } from 'pages/compose/SectionPanel';
import { Meta, Panel, Score, SubScore, SuggestionButton, Suggestions } from 'pages/ats/AtsPanel.styled';

interface AtsPanelProps {
  cv: Cv;
  library: Library;
  /** `undefined` while loading, `null` when the linked offer no longer exists. */
  offer: JobOffer | null | undefined;
  overflowsOnePage: boolean;
  /** Receives a mutator applied to the latest stored CV. */
  onChange: (fn: (cv: Cv) => Cv) => void;
}

const ZONE_LABELS: Record<Zone, string> = {
  headline: 'accroche',
  experience: 'expériences',
  skills: 'compétences',
  other: 'autres',
};

const ISSUE_LABELS: Record<StructureIssue['code'], string> = {
  twoColumns: 'Gabarit deux colonnes',
  missingContact: 'Coordonnées incomplètes',
  langMismatch: "Langue différente de l'offre",
  overflow: 'Dépasse une page',
};

const IMPORTANCE_LABELS = { required: 'obligatoire', preferred: 'souhaité' } as const;

/** Missing first, then partial, then found; required before preferred inside each group. */
function sortResults(results: CriterionResult[]): CriterionResult[] {
  const importanceRank = (r: CriterionResult) => (r.criterion.importance === 'required' ? 0 : 1);
  return [...results].sort((a, b) => a.credit - b.credit || importanceRank(a) - importanceRank(b));
}

function statusText(result: CriterionResult): string {
  if (result.credit === 0) return 'manquant';
  const zones = result.zones.map((z) => ZONE_LABELS[z]).join(', ');
  // Partial credit comes from any zone other than experiences (skills, other, or the headline for non-title criteria).
  if (result.credit < 1) return `crédit partiel (${zones})`;
  return zones;
}

/** ATS score of the CV against its linked offer, with actionable suggestions. */
export default function AtsPanel({ cv, library, offer, overflowsOnePage, onChange }: AtsPanelProps) {
  const hasCriteria = (offer?.criteria?.length ?? 0) > 0;

  const report = useMemo(
    () =>
      offer && hasCriteria
        ? scoreCv({ cv, library, offer, vars: { years: getDeveloperActivityYears() }, overflowsOnePage })
        : undefined,
    [cv, library, offer, overflowsOnePage, hasCriteria],
  );

  if (offer === undefined) return null;
  if (offer === null) {
    return (
      <Panel>
        <p>Offre introuvable</p>
        <Link to="/offers">Voir les offres</Link>
      </Panel>
    );
  }

  if (!report) {
    return (
      <Panel>
        <p>Aucun critère extrait pour cette offre.</p>
        <Link to="/offers">Voir l'offre</Link>
      </Panel>
    );
  }

  const entryById = new Map<string, Entry>(library.entries.map((e) => [e.id, e]));

  const apply = (suggestion: Suggestion) => {
    const entry = entryById.get(suggestion.entryId);
    if (!entry) return;
    onChange((current) => {
      const selected = current.sections.some((s) => s.items.some((i) => i.entryId === entry.id));
      const withEntry = selected ? current : toggleItem(current, entry.kind, entry.id, suggestion.variantId);
      return setVariant(withEntry, entry.id, suggestion.variantId);
    });
  };

  const suggestionText = (suggestion: Suggestion): string | undefined => {
    const entry = entryById.get(suggestion.entryId);
    const variant = entry?.variants.find((v) => v.id === suggestion.variantId);
    if (!entry || !variant) return undefined;
    const label = entryLabel(entry, suggestion.variantId, cv.lang);
    return suggestion.alreadySelected
      ? `Activer « ${variant.name} » de ${label}`
      : `Ajouter ${label} (« ${variant.name} »)`;
  };

  return (
    <Panel>
      <Score aria-label="Score ATS">{report.score} / 100</Score>
      <SubScore>Mots-clés : {report.keywordScore} / 100</SubScore>
      <h3>Critères</h3>
      <ul aria-label="Critères">
        {sortResults(report.results).map((result) => {
          const suggestions = report.suggestions.filter((s) => s.criterionId === result.criterion.id);
          return (
            <li key={result.criterion.id}>
              <strong>{result.criterion.label}</strong>{' '}
              <Meta>
                {IMPORTANCE_LABELS[result.criterion.importance]} · {statusText(result)}
              </Meta>
              {result.credit < 1 && suggestions.length > 0 && (
                <Suggestions>
                  {suggestions.map((s) => {
                    const text = suggestionText(s);
                    return text ? (
                      <li key={`${s.entryId}:${s.variantId}`}>
                        <SuggestionButton type="button" onClick={() => apply(s)}>
                          {text}
                        </SuggestionButton>
                      </li>
                    ) : null;
                  })}
                </Suggestions>
              )}
            </li>
          );
        })}
      </ul>
      {report.issues.length > 0 && (
        <>
          <h3>Structure</h3>
          <ul aria-label="Structure">
            {report.issues.map((issue) => (
              <li key={issue.code}>
                {ISSUE_LABELS[issue.code]} <Meta>−{issue.penalty}</Meta>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
