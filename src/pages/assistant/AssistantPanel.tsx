import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Loader2, MessageSquarePlus, Send } from 'lucide-react';
import useConfirm from 'components/confirm/useConfirm';
import IconAction from 'components/page/IconAction';
import type { Cv, JobOffer, Library } from 'core/model';
import type { ChatMessage } from 'core/assistant/conversation';
import { proposalTarget } from 'core/assistant/preview';
import type { AssistantState, Proposal, ProposalPart } from 'core/assistant/proposal';
import { getDeveloperActivityYears } from 'helpers/dates';
import { useAssistantBridge } from 'pages/assistant/AssistantBridge';
import EvaluationCard, { progressText, treatMessage } from 'pages/assistant/EvaluationCard';
import ProposalCard from 'pages/assistant/ProposalCard';
import useAssistant, { NO_API_KEY_MESSAGE } from 'pages/assistant/useAssistant';
import { evaluationUnavailable, type EvaluationHandle } from 'pages/assistant/useEvaluation';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

interface AssistantPanelProps {
  cv: Cv;
  library: Library;
  cvs: Cv[];
  offer: JobOffer | null | undefined;
  /** Recruiter evaluations of this CV, shared with the ATS panel. */
  evaluation: EvaluationHandle;
  /** First queued request from a targeted action, sent as soon as no turn is running. */
  pendingAsk?: string | null;
  /** Removes the request just sent from the queue (the next one then becomes `pendingAsk`). */
  onAskConsumed?: () => void;
}

const partsOf = (body: Proposal['body']): ProposalPart[] => (body.type === 'group' ? body.parts : [body]);

const NO_OFFER_MESSAGE = 'Aucune offre liée : je peux réécrire et ajouter des faits, mais pas adapter à une offre.';
const SETTINGS_WORD = 'Réglages';

function Bubble({ role, children }: { role: 'user' | 'assistant'; children: string }) {
  return (
    <div
      className={cn(
        'max-w-[90%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap',
        role === 'user' ? 'self-end bg-primary text-primary-foreground' : 'self-start bg-muted',
      )}
    >
      {children}
    </div>
  );
}

function ErrorMessage({ text }: { text: string }) {
  const settingsLink = text === NO_API_KEY_MESSAGE;
  return (
    <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      {settingsLink ? (
        <>
          {text.slice(0, -SETTINGS_WORD.length)}
          <Link to="/settings" className="font-medium underline underline-offset-2">
            {SETTINGS_WORD}
          </Link>
        </>
      ) : (
        text
      )}
    </p>
  );
}

/** Chat with Claude about the CV; proposals are shown as cards and only applied on demand. */
export default function AssistantPanel({ cv, library, cvs, offer, evaluation, pendingAsk = null, onAskConsumed }: AssistantPanelProps) {
  const state = useMemo<AssistantState>(() => ({ library, cvs }), [library, cvs]);
  const vars = useMemo(() => ({ years: getDeveloperActivityYears() }), []);
  const linkedOffer = offer ?? undefined;
  const { messages, streamingText, busy, send, newConversation } = useAssistant(cv, state, linkedOffer);
  const [confirm, confirmDialog] = useConfirm();
  const { ask } = useAssistantBridge();
  const evaluateUnavailable = evaluationUnavailable(linkedOffer, evaluation.running, busy);
  const evaluate = () => void evaluation.start();
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages.length, streamingText]);

  useEffect(() => {
    if (pendingAsk === null || busy) return;
    onAskConsumed?.();
    void send(pendingAsk);
  }, [pendingAsk, busy, send, onAskConsumed]);

  const submit = () => {
    if (busy || !draft.trim()) return;
    const text = draft;
    setDraft('');
    void send(text).then((stored) => {
      if (!stored) setDraft(text);
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const rephrase = (edited: Proposal) => {
    const stored = messages.find((m) => m.role === 'proposal' && m.proposal.id === edited.id);
    const storedParts = stored?.role === 'proposal' ? partsOf(stored.proposal.body) : [];
    const editedDossiers = partsOf(edited.body).flatMap((part, index) => {
      const before = storedParts[index];
      return part.type === 'dossier' && before?.type === 'dossier' && before.text !== part.text
        ? [`\nTexte du dossier modifié : ${part.text}`]
        : [];
    });
    void send(`Reformule la proposition ${edited.id} (${proposalTarget(edited, state)}).${editedDossiers.join('')}`);
  };

  const startOver = async () => {
    const ok = await confirm({
      title: 'Nouvelle discussion ?',
      description: 'La discussion actuelle sera archivée ; les propositions appliquées restent en place.',
      confirmLabel: 'Commencer',
    });
    if (ok) await newConversation();
  };

  const renderMessage = (message: ChatMessage) => {
    switch (message.role) {
      case 'user':
      case 'assistant':
        return <Bubble key={message.id} role={message.role}>{message.text}</Bubble>;
      case 'proposal':
        return (
          <ProposalCard
            key={message.id}
            message={message}
            cvId={cv.id}
            state={state}
            offer={linkedOffer}
            vars={vars}
            onRephrase={rephrase}
          />
        );
      case 'error':
        return <ErrorMessage key={message.id} text={message.text} />;
      case 'evaluation':
        return <EvaluationCard key={message.id} result={message.result} onTreat={(text) => ask(treatMessage(text))} />;
      case 'evaluationSuggestion':
        return (
          <div key={message.id} className="flex max-w-[90%] flex-col items-start gap-2 self-start rounded-lg bg-muted px-3 py-2 text-sm">
            <p className="m-0">L'assistant propose une évaluation par les recruteurs.</p>
            <Button type="button" variant="outline" size="sm" disabled={evaluateUnavailable !== undefined} onClick={evaluate}>
              <ClipboardCheck />
              Lancer l'évaluation
            </Button>
          </div>
        );
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Assistant</h2>
        <div className="flex items-center">
          <IconAction label="Évaluer" icon={ClipboardCheck} unavailableReason={evaluateUnavailable} onClick={evaluate} />
          <IconAction label="Nouvelle discussion" icon={MessageSquarePlus} disabled={busy || evaluation.running} onClick={startOver} />
        </div>
      </div>
      {!linkedOffer && <p className="text-xs text-muted-foreground">{NO_OFFER_MESSAGE}</p>}
      <div aria-live="polite" className="flex flex-col gap-3">
        {messages.map(renderMessage)}
        {streamingText ? (
          <Bubble role="assistant">{streamingText}</Bubble>
        ) : (
          busy && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Réflexion…
            </p>
          )
        )}
        {evaluation.progress && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {progressText(evaluation.progress)}
          </p>
        )}
        <div ref={endRef} />
      </div>
      <form
        className="sticky bottom-0 flex flex-col gap-2 bg-background pt-1 pb-1"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Textarea
          aria-label="Message"
          placeholder="Demandez une réécriture, donnez un fait…"
          rows={3}
          value={draft}
          disabled={busy}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button type="submit" size="sm" className="self-end" disabled={busy || !draft.trim()}>
          <Send />
          Envoyer
        </Button>
      </form>
      {confirmDialog}
    </div>
  );
}
