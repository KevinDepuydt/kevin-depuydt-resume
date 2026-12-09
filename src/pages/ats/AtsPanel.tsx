import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Cv, Entry, JobOffer, Library } from 'core/model';
import { REQUIRED_MISSING_CAP, scoreCv } from 'core/ats/score';
import type { CriterionResult, StructureIssue, Suggestion } from 'core/ats/score';
import type { Zone } from 'core/ats/text';
import { getDeveloperActivityYears } from 'helpers/dates';
import { ISSUE_LABELS } from 'pages/ats/issueLabels';
import { setVariant, toggleItem } from 'pages/compose/compose';
import { entryLabel } from 'pages/compose/SectionPanel';
import { CheckCircle2, CircleDashed, ClipboardCheck, Loader2, Wand2, XCircle } from 'lucide-react';
import IconAction from 'components/page/IconAction';
import { frNumber } from 'core/assistant/context';
import { frShortDate, progressText } from 'pages/assistant/EvaluationCard';
import { evaluationUnavailable, type EvaluationHandle } from 'pages/assistant/useEvaluation';
import type { ReactNode } from 'react';
import { Badge } from 'components/ui/badge';
import { Button } from 'components/ui/button';
import { Card } from 'components/ui/card';
import { Progress } from 'components/ui/progress';
import { cn } from '@/lib/utils';

interface AtsPanelProps {
  cv: Cv;
  library: Library;
  /** `undefined` while loading, `null` when the linked offer no longer exists. */
  offer: JobOffer | null | undefined;
  overflowsOnePage: boolean;
  /** Receives a mutator applied to the latest stored CV. */
  onChange: (fn: (cv: Cv) => Cv) => void;
  /** Recruiter evaluations of this CV, shared with the assistant panel. */
  evaluation?: EvaluationHandle;
}

const ZONE_LABELS: Record<Zone, string> = {
  headline: 'accroche',
  experience: 'expériences',
  skills: 'compétences',
  other: 'autres',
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

type ScoreLevel = 'low' | 'medium' | 'high';

function scoreLevel(score: number): ScoreLevel {
  if (score < 50) return 'low';
  if (score < 75) return 'medium';
  return 'high';
}

const LEVEL_TEXT: Record<ScoreLevel, string> = {
  low: 'text-destructive',
  medium: 'text-amber-600',
  high: 'text-emerald-600',
};

const LEVEL_PROGRESS: Record<ScoreLevel, string> = {
  low: 'bg-destructive/15 [&_[data-slot=progress-indicator]]:bg-destructive',
  medium: 'bg-amber-500/15 [&_[data-slot=progress-indicator]]:bg-amber-500',
  high: 'bg-emerald-500/15 [&_[data-slot=progress-indicator]]:bg-emerald-500',
};

function Panel({ children }: { children: ReactNode }) {
  return <Card className="flex flex-col gap-3 p-4 text-sm">{children}</Card>;
}

function StatusIcon({ credit }: { credit: number }) {
  const className = 'mt-0.5 size-4 shrink-0';
  if (credit === 0) return <XCircle aria-hidden className={cn(className, 'text-destructive')} />;
  if (credit < 1) return <CircleDashed aria-hidden className={cn(className, 'text-amber-600')} />;
  return <CheckCircle2 aria-hidden className={cn(className, 'text-emerald-600')} />;
}

const HEADING = 'text-xs font-semibold uppercase tracking-wide text-muted-foreground';
const LIST = 'm-0 flex list-none flex-col gap-2 p-0';

/** ATS score of the CV against its linked offer, with actionable suggestions. */
export default function AtsPanel({ cv, library, offer, overflowsOnePage, onChange, evaluation }: AtsPanelProps) {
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
        <Link to="/offers" className="text-primary underline underline-offset-4">
          Voir les offres
        </Link>
      </Panel>
    );
  }

  if (!report) {
    return (
      <Panel>
        <p>Aucun critère extrait pour cette offre.</p>
        <Link to="/offers" className="text-primary underline underline-offset-4">
          Voir l'offre
        </Link>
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

  const level = scoreLevel(report.score);
  const headlineChoices = report.headlineSuggestions.flatMap((id) => {
    const h = library.profile.headlines.find((v) => v.id === id);
    return h ? [h] : [];
  });
  const showQuantified = report.hints.quantified.total > 0;
  const acronymHints = report.hints.acronyms.flatMap((a) => {
    const result = report.results.find((r) => r.criterion.id === a.criterionId);
    return result ? [{ ...a, label: result.criterion.label }] : [];
  });

  return (
    <Panel>
      <div className="flex flex-col gap-2">
        <p
          aria-label="Score ATS"
          data-level={level}
          className={cn('m-0 flex items-baseline gap-1 text-sm', LEVEL_TEXT[level])}
        >
          <span className="text-4xl font-bold leading-none">{report.score}</span>
          {' / 100'}
        </p>
        <Progress value={report.score} aria-hidden className={cn('h-1.5', LEVEL_PROGRESS[level])} />
        <p className="m-0 text-xs text-muted-foreground">Mots-clés : {report.keywordScore} / 100</p>
        {evaluation && (
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            {evaluation.progress ? (
              <span role="status" className="flex items-center gap-1.5">
                <Loader2 aria-hidden className="size-3.5 animate-spin" />
                {progressText(evaluation.progress)}
              </span>
            ) : (
              <span>
                {evaluation.latest &&
                  `Recruteurs : ${frNumber(evaluation.latest.mean)} ± ${frNumber(evaluation.latest.stdDev)} (${frShortDate(evaluation.latest.evaluatedAt)})`}
              </span>
            )}
            <IconAction
              label="Évaluer"
              tooltip="Évaluer par 5 recruteurs simulés"
              icon={ClipboardCheck}
              unavailableReason={evaluationUnavailable(offer, evaluation.running)}
              onClick={() => void evaluation.start()}
            />
          </div>
        )}
      </div>
      <h3 className={HEADING}>Critères</h3>
      <ul aria-label="Critères" className={LIST}>
        {sortResults(report.results).map((result) => {
          const suggestions = report.suggestions.filter((s) => s.criterionId === result.criterion.id);
          return (
            <li key={result.criterion.id} className="flex items-start gap-2">
              <StatusIcon credit={result.credit} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <strong className="font-medium">{result.criterion.label}</strong>
                </div>
                <span className="text-xs text-muted-foreground">
                  {IMPORTANCE_LABELS[result.criterion.importance]} · {statusText(result)}
                </span>
                {result.credit < 1 && suggestions.length > 0 && (
                  <ul className={cn(LIST, 'mt-1 gap-1')}>
                    {suggestions.map((s) => {
                      const text = suggestionText(s);
                      return text ? (
                        <li key={`${s.entryId}:${s.variantId}`}>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-auto w-full justify-start whitespace-normal py-1 text-left text-xs"
                            onClick={() => apply(s)}
                          >
                            <Wand2 aria-hidden />
                            {text}
                          </Button>
                        </li>
                      ) : null;
                    })}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {report.issues.length > 0 && (
        <>
          <h3 className={HEADING}>Structure</h3>
          <ul aria-label="Structure" className={LIST}>
            {report.issues.map((issue) => (
              <li key={issue.code} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    {issue.details && issue.details.length > 0
                      ? `${ISSUE_LABELS[issue.code]} : ${issue.details.join(', ')}`
                      : ISSUE_LABELS[issue.code]}
                  </span>
                  {issue.code === 'requiredMissing' ? (
                    report.capped && <Badge variant="secondary">{`max ${REQUIRED_MISSING_CAP}`}</Badge>
                  ) : (
                    <Badge variant="secondary">{`−${issue.penalty}`}</Badge>
                  )}
                </div>
                {issue.code === 'titleMismatch' &&
                  headlineChoices.map((h) => (
                    <Button
                      key={h.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-auto w-full justify-start whitespace-normal py-1 text-left text-xs"
                      onClick={() => onChange((current) => ({ ...current, headlineVariantId: h.id }))}
                    >
                      <Wand2 aria-hidden />
                      {`Utiliser l'accroche « ${h.name} »`}
                    </Button>
                  ))}
              </li>
            ))}
          </ul>
        </>
      )}
      {(showQuantified || acronymHints.length > 0) && (
        <>
          <h3 className={HEADING}>Conseils</h3>
          <ul aria-label="Conseils" className={LIST}>
            {showQuantified && (
              <li>{`${report.hints.quantified.withNumber} puces chiffrées sur ${report.hints.quantified.total}`}</li>
            )}
            {acronymHints.map(({ criterionId, missing, label }) => (
              <li key={criterionId}>{`Ajouter aussi « ${missing} » (${label})`}</li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
