import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { Cv, JobOffer } from 'core/model';
import type { ChatMessage } from 'core/assistant/conversation';
import { runAssistantTurn } from 'core/assistant/engine';
import type { AssistantState, Proposal } from 'core/assistant/proposal';
import { DEFAULT_MODEL, ExtractionError, type ExtractionErrorKind } from 'core/ats/extract';
import { newId } from 'core/ids';
import { appendMessages, getActiveConversation, getSetting, startNewConversation } from 'db/repository';
import { useConversation } from 'db/hooks';
import rules from '../../../.claude/skills/cv-ats-build/references/redaction.md?raw';

export const NO_API_KEY_MESSAGE = 'Clé API manquante : ajoutez-la dans les Réglages';
export const LIMIT_MESSAGE = "J'ai atteint la limite de 8 actions pour ce message ; dis-moi si je continue.";
export const STORAGE_ERROR = "Échec de l'enregistrement de la discussion";

const ERROR_MESSAGES: Record<ExtractionErrorKind, string> = {
  noApiKey: NO_API_KEY_MESSAGE,
  auth: 'Clé API refusée',
  network: 'Réseau indisponible',
  refusal: 'Le modèle a refusé de répondre',
  invalidResponse: 'Réponse inattendue du modèle',
};

/** French copy of an API or engine error, stored as a `role: 'error'` message. */
export function errorText(error: unknown): string {
  if (!(error instanceof ExtractionError)) {
    return `Erreur inattendue : ${error instanceof Error ? error.message : String(error)}`;
  }
  // API errors other than auth carry their HTTP status in the message.
  if (error.kind === 'network' && error.message.startsWith('HTTP ')) return `${ERROR_MESSAGES.network} (${error.message})`;
  return ERROR_MESSAGES[error.kind];
}

export interface AssistantHandle {
  messages: ChatMessage[];
  streamingText: string;
  busy: boolean;
  /** Runs one turn; resolves to false when the conversation could not be stored (a toast is shown). */
  send(text: string): Promise<boolean>;
  newConversation(): Promise<void>;
}

/** The active conversation of a CV and one assistant turn at a time. */
export default function useAssistant(cv: Cv, state: AssistantState, offer: JobOffer | undefined): AssistantHandle {
  const conversation = useConversation(cv.id);
  const [streamingText, setStreamingText] = useState('');
  /** Message count once the last turn is stored: the streamed text stays shown until then (no flicker). */
  const [settledLength, setSettledLength] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const send = useCallback(
    async (text: string) => {
      const userText = text.trim();
      if (!userText || busyRef.current) return false;
      busyRef.current = true;
      setBusy(true);
      setStreamingText('');
      setSettledLength(0);
      const cvId = cv.id;
      let settled = 0;
      const stamp = () => new Date().toISOString();
      const assistantText = (text: string): ChatMessage => ({ id: newId(), role: 'assistant', text, createdAt: stamp() });
      const pendingProposals = (proposals: Proposal[]): ChatMessage[] =>
        proposals.map((proposal) => ({ id: newId(), role: 'proposal', proposal, status: 'pending', createdAt: stamp() }));
      let evaluationSuggested = false;
      const suggestion = (): ChatMessage[] =>
        evaluationSuggested ? [{ id: newId(), role: 'evaluationSuggestion', createdAt: stamp() }] : [];
      try {
        const history = (await getActiveConversation(cvId))?.messages ?? [];
        // Persisted before the API call, so the message survives an error.
        await appendMessages(cvId, [{ id: newId(), role: 'user', text: userText, createdAt: stamp() }]);
        let replies: ChatMessage[];
        // What the turn produced so far, kept if it fails midway.
        let partialText = '';
        const partialProposals: Proposal[] = [];
        try {
          const [apiKey, model] = await Promise.all([
            getSetting<string>('anthropicApiKey'),
            getSetting<string>('anthropicModel'),
          ]);
          const result = await runAssistantTurn({
            apiKey: apiKey ?? '',
            model: model?.trim() || DEFAULT_MODEL,
            rules,
            state,
            cvId,
            offer,
            history,
            userText,
            now: new Date(),
            onText: (delta) => {
              partialText += delta;
              setStreamingText((current) => current + delta);
            },
            onProposal: (proposal) => partialProposals.push(proposal),
            onEvaluationSuggested: () => {
              evaluationSuggested = true;
            },
          });
          replies = [
            ...(result.text.trim() ? [assistantText(result.text)] : []),
            ...pendingProposals(result.proposals),
            ...suggestion(),
            ...(result.stoppedAtLimit ? [assistantText(LIMIT_MESSAGE)] : []),
          ];
        } catch (error) {
          replies = [
            ...(partialText.trim() ? [assistantText(partialText)] : []),
            ...pendingProposals(partialProposals),
            ...suggestion(),
            { id: newId(), role: 'error', text: errorText(error), createdAt: stamp() },
          ];
        }
        await appendMessages(cvId, replies);
        settled = history.length + 1 + replies.length;
        return true;
      } catch {
        // IndexedDB failure (reading the history or storing messages).
        toast.error(STORAGE_ERROR);
        return false;
      } finally {
        setSettledLength(settled);
        busyRef.current = false;
        setBusy(false);
      }
    },
    [cv.id, state, offer],
  );

  const newConversation = useCallback(async () => {
    setStreamingText('');
    setSettledLength(0);
    await startNewConversation(cv.id);
  }, [cv.id]);

  const messages = conversation?.messages ?? [];
  const streaming = busy || messages.length < settledLength;
  return { messages, streamingText: streaming ? streamingText : '', busy, send, newConversation };
}
