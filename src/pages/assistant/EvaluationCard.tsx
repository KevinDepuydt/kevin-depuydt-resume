import { AlertTriangle, ClipboardCheck, Wand2 } from 'lucide-react';
import type { EvaluationResult, Recurring } from 'core/assistant/evaluate';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

/** French number with at most one decimal (« 58,8 »). */
export const frNumber = (x: number): string => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** « 9 déc. » */
export const frShortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export const progressText = ({ done, total }: { done: number; total: number }): string =>
  `Évaluation : ${done}/${total} recruteurs…`;

export const treatMessage = (text: string): string => `Traite cette amélioration des recruteurs : « ${text} »`;

const HEADING = 'text-xs font-semibold uppercase tracking-wide text-muted-foreground';
const LIST = 'm-0 flex list-none flex-col gap-1.5 p-0';

interface EvaluationCardProps {
  result: EvaluationResult;
  /** Asks the assistant to work on one recurring improvement. */
  onTreat(text: string): void;
}

/** One evaluation by the simulated recruiters: statistics, agreement per required criterion, recurring feedback. */
export default function EvaluationCard({ result, onTreat }: EvaluationCardProps) {
  const { n, total, mean, stdDev, min, max, unstable, criteria, signals, improvements } = result;
  const count = (item: Recurring) => `${item.text} (${item.count}/${n})`;
  return (
    <Card className="flex flex-col gap-3 p-3 text-sm">
      <p className="m-0 flex items-start gap-2 font-medium">
        <ClipboardCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{`Recruteurs (n = ${n}) : moyenne ${frNumber(mean)} · écart-type ${frNumber(stdDev)} · min ${frNumber(min)} · max ${frNumber(max)}`}</span>
      </p>
      {unstable && (
        <p className="m-0 flex items-center gap-2 text-xs text-amber-700">
          <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
          Évaluation instable : les recruteurs ne s'accordent pas
        </p>
      )}
      {n < total && (
        <p className="m-0 text-xs text-muted-foreground">{`Évaluation sur ${n} réponses valides sur ${total}`}</p>
      )}
      {criteria.length > 0 && (
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th scope="col" className="py-1 pr-2 font-medium">Critère requis</th>
              <th scope="col" className="px-1 py-1 text-right font-medium">Prouvé</th>
              <th scope="col" className="px-1 py-1 text-right font-medium">Mentionné</th>
              <th scope="col" className="py-1 pl-1 text-right font-medium">Absent</th>
            </tr>
          </thead>
          <tbody>
            {criteria.map((c) => (
              <tr key={c.label} className="border-b last:border-b-0">
                <td className="py-1 pr-2">{c.label}</td>
                <td className="px-1 py-1 text-right tabular-nums">{`${c.proved}/${n}`}</td>
                <td className="px-1 py-1 text-right tabular-nums">{`${c.mentioned}/${n}`}</td>
                <td className="py-1 pl-1 text-right tabular-nums">{`${c.absent}/${n}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {signals.length > 0 && (
        <>
          <h3 className={HEADING}>Signaux négatifs récurrents</h3>
          <ul aria-label="Signaux négatifs récurrents" className={LIST}>
            {signals.map((s) => (
              <li key={s.text}>{count(s)}</li>
            ))}
          </ul>
        </>
      )}
      {improvements.length > 0 && (
        <>
          <h3 className={HEADING}>Améliorations récurrentes</h3>
          <ul aria-label="Améliorations récurrentes" className={LIST}>
            {improvements.map((item) => (
              <li key={item.text} className="flex items-start justify-between gap-2">
                <span>{count(item)}</span>
                <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 text-xs" onClick={() => onTreat(item.text)}>
                  <Wand2 aria-hidden />
                  Traiter
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
