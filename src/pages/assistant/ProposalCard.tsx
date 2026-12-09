import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { JobOffer, Lang } from 'core/model';
import type { ChatMessage, ProposalStatus } from 'core/assistant/conversation';
import { previewProposal, proposalTarget, type FieldDiff, type ProposalPreview } from 'core/assistant/preview';
import { staleKeys, type AssistantState, type Proposal, type ProposalPart } from 'core/assistant/proposal';
import { ISSUE_LABELS } from 'pages/ats/issueLabels';
import { applyProposalMessage, revertProposalMessage, setProposalStatus, updateProposalDossierText } from 'db/repository';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Textarea } from '@/components/ui/textarea';

type ProposalMessage = Extract<ChatMessage, { role: 'proposal' }>;

interface ProposalCardProps {
  message: ProposalMessage;
  cvId: string;
  state: AssistantState;
  offer: JobOffer | undefined;
  vars: Record<string, string | number>;
  onRephrase: (proposal: Proposal) => void;
}

const STALE_MESSAGE = 'Les données ont changé depuis cette proposition';
const UNAPPLICABLE_MESSAGE = 'Cette proposition ne peut plus être appliquée';

const STATUS_LABEL: Record<Exclude<ProposalStatus, 'pending'>, string> = {
  applied: 'Appliquée',
  ignored: 'Ignorée',
  notChosen: 'Non retenue',
  reverted: 'Rétablie',
};

const partsOf = (body: Proposal['body']): ProposalPart[] => (body.type === 'group' ? body.parts : [body]);

/** The proposal with the user's edited dossier texts (by part index) substituted. */
function withDossierEdits(proposal: Proposal, edits: Record<number, string>): Proposal {
  if (Object.keys(edits).length === 0) return proposal;
  const parts = partsOf(proposal.body).map((p, i) => (p.type === 'dossier' && i in edits ? { ...p, text: edits[i] } : p));
  return { ...proposal, body: proposal.body.type === 'group' ? { ...proposal.body, parts } : parts[0] };
}

function DiffList({ diffs }: { diffs: FieldDiff[] }) {
  return (
    <ul className="space-y-2">
      {diffs.map((d, i) => (
        <li key={i} className="text-sm">
          <div className="font-medium">{d.label}</div>
          {d.before && <p className="whitespace-pre-wrap text-muted-foreground line-through">{d.before}</p>}
          <p className="whitespace-pre-wrap">{d.after}</p>
        </li>
      ))}
    </ul>
  );
}

function Diffs({ diffs, cvLang }: { diffs: FieldDiff[]; cvLang: Lang }) {
  const main = diffs.filter((d) => d.lang === cvLang);
  const other = diffs.filter((d) => d.lang !== cvLang);
  const otherLang: Lang = cvLang === 'fr' ? 'en' : 'fr';
  return (
    <div className="space-y-2">
      <DiffList diffs={main} />
      {other.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="link" size="sm" className="h-auto p-0">
              {otherLang === 'en' ? 'Voir en anglais' : 'Voir en français'}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-2">
            <DiffList diffs={other} />
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}

function Metrics({ preview }: { preview: ProposalPreview }) {
  const { score } = preview;
  return (
    <div className="space-y-1 text-sm">
      {score && (
        <div>
          <p>{`Score ATS : ${score.before} → ${score.after}`}</p>
          {(score.addedIssues.length > 0 || score.removedIssues.length > 0) && (
            <ul className="flex flex-wrap gap-1">
              {score.addedIssues.map((code) => (
                <li key={`+${code}`}><Badge variant="destructive">{`+ ${ISSUE_LABELS[code]}`}</Badge></li>
              ))}
              {score.removedIssues.map((code) => (
                <li key={`-${code}`}><Badge variant="secondary">{`− ${ISSUE_LABELS[code]}`}</Badge></li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p>{`Mots : ${preview.wordsBefore} → ${preview.wordsAfter}`}</p>
    </div>
  );
}

export default function ProposalCard({ message, cvId, state, offer, vars, onRephrase }: ProposalCardProps) {
  const { proposal, status } = message;
  const pending = status === 'pending';
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);

  const edited = useMemo(() => withDossierEdits(proposal, edits), [proposal, edits]);
  const preview = useMemo<ProposalPreview | null>(() => {
    if (!pending) return null;
    try {
      return previewProposal(edited, state, offer, vars, new Date());
    } catch {
      return null;
    }
  }, [pending, edited, state, offer, vars]);
  const stale = pending && staleKeys(proposal, state).length > 0;
  const cvLang = state.cvs.find((c) => c.id === cvId)?.lang ?? 'fr';
  const dossierParts = partsOf(proposal.body).flatMap((part, index) => (part.type === 'dossier' ? [{ part, index }] : []));

  const run = async (action: () => Promise<void>, failure: string) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      toast.error(text === STALE_MESSAGE ? text : `${failure} : ${text}`);
    } finally {
      setBusy(false);
    }
  };

  const apply = () =>
    run(async () => {
      for (const [index, text] of Object.entries(edits)) {
        await updateProposalDossierText(cvId, message.id, Number(index), text);
      }
      await applyProposalMessage(cvId, message.id);
    }, "Échec de l'application");

  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-sm">{pending ? (preview ? preview.target : 'Proposition') : proposalTarget(proposal, state) || 'Proposition'}</CardTitle>
          {!pending && <Badge variant="outline">{STATUS_LABEL[status]}</Badge>}
        </div>
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        {proposal.rationale && (!pending || preview) && <p className="text-sm text-muted-foreground">{proposal.rationale}</p>}
        {preview ? (
          <>
            <Diffs diffs={preview.diffs} cvLang={cvLang} />
            {pending &&
              dossierParts.map(({ part, index }) => (
                <div key={index} className="space-y-1">
                  <label htmlFor={`${message.id}-dossier-${index}`} className="text-sm font-medium">
                    {`Dossier · ${part.type === 'dossier' ? part.section : ''}`}
                  </label>
                  <Textarea
                    id={`${message.id}-dossier-${index}`}
                    value={edits[index] ?? (part.type === 'dossier' ? part.text : '')}
                    onChange={(e) => setEdits((prev) => ({ ...prev, [index]: e.target.value }))}
                  />
                </div>
              ))}
            <Metrics preview={preview} />
          </>
        ) : (
          pending && <p className="text-sm text-destructive">{UNAPPLICABLE_MESSAGE}</p>
        )}
        {stale && <p className="text-sm text-destructive">{STALE_MESSAGE}</p>}
      </CardContent>
      {(pending || (status === 'applied' && (message.replaced?.length ?? 0) > 0)) && (
        <CardFooter className="flex-wrap gap-2 px-4">
          {pending && (
            <>
              {preview && (
                <Button size="sm" disabled={stale || busy} onClick={apply}>
                  Appliquer
                </Button>
              )}
              <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => setProposalStatus(cvId, message.id, 'ignored'), "Échec de l'opération")}>
                Ignorer
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => onRephrase(edited)}>
                Reformuler
              </Button>
            </>
          )}
          {status === 'applied' && (message.replaced?.length ?? 0) > 0 && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => revertProposalMessage(cvId, message.id), 'Échec du rétablissement')}>
              Rétablir le texte précédent
            </Button>
          )}
        </CardFooter>
      )}
    </Card>
  );
}
