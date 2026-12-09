import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { Cv, JobOffer } from 'core/model';
import type { ChatMessage } from 'core/assistant/conversation';
import { JUDGES, runEvaluation, type EvaluationResult } from 'core/assistant/evaluate';
import type { AssistantState } from 'core/assistant/proposal';
import { DEFAULT_MODEL } from 'core/ats/extract';
import { newId } from 'core/ids';
import useConfirm from 'components/confirm/useConfirm';
import { appendMessages, getSetting } from 'db/repository';
import { useConversation } from 'db/hooks';
import { errorText, NO_API_KEY_MESSAGE, STORAGE_ERROR } from 'pages/assistant/useAssistant';

export interface EvaluationHandle {
  running: boolean;
  /** Judges done so far while an evaluation runs. */
  progress: { done: number; total: number } | null;
  /** Asks for confirmation, then runs the evaluation and stores it in the CV's conversation; no-op while one runs. */
  start(): Promise<void>;
  /** Last evaluation of the active conversation. */
  latest: EvaluationResult | undefined;
  /** The confirmation dialog: render it once. */
  confirmDialog: ReactNode;
}

/** Why « Évaluer » cannot run now, if so. */
export function evaluationUnavailable(offer: JobOffer | undefined, running: boolean, busy = false): string | undefined {
  if (!offer) return 'Liez une offre pour évaluer';
  if (running) return 'Évaluation en cours';
  if (busy) return 'Réponse en cours';
  return undefined;
}

type Progress = { done: number; total: number };

/**
 * Evaluations in flight, by CV id. Kept at module level so a run survives the panels being
 * unmounted (CV switch) and a second run cannot start for the same CV.
 */
const runs = new Map<string, Progress>();
const listeners = new Set<() => void>();

function setRun(cvId: string, progress: Progress | null) {
  if (progress) runs.set(cvId, progress);
  else runs.delete(cvId);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Recruiter evaluations of a CV, shared by the ATS and assistant panels (one instance per CV). */
export default function useEvaluation(cv: Cv, state: AssistantState, offer: JobOffer | undefined): EvaluationHandle {
  const conversation = useConversation(cv.id);
  const [confirm, confirmDialog] = useConfirm();
  const progress = useSyncExternalStore(subscribe, () => runs.get(cv.id) ?? null);

  const start = useCallback(async () => {
    const cvId = cv.id;
    if (runs.has(cvId) || !offer) return;
    const stamp = () => new Date().toISOString();
    let owned = false;
    try {
      const [apiKey, configured] = await Promise.all([
        getSetting<string>('anthropicApiKey'),
        getSetting<string>('anthropicModel'),
      ]);
      if (!apiKey?.trim()) {
        toast.error(NO_API_KEY_MESSAGE);
        return;
      }
      const model = configured?.trim() || DEFAULT_MODEL;
      const ok = await confirm({
        title: "Lancer l'évaluation ?",
        description: `${JUDGES + 1} appels au modèle ${model} (${JUDGES} recruteurs + synthèse ; jusqu'à ${2 * JUDGES + 1} si des réponses sont à relancer).`,
        confirmLabel: 'Lancer',
      });
      if (!ok || runs.has(cvId)) return;
      owned = true;
      setRun(cvId, { done: 0, total: JUDGES });
      let message: ChatMessage;
      try {
        const result = await runEvaluation({
          apiKey,
          model,
          offer,
          cv,
          library: state.library,
          now: new Date(),
          onProgress: (done, total) => setRun(cvId, { done, total }),
        });
        message = { id: newId(), role: 'evaluation', result, createdAt: stamp() };
      } catch (error) {
        // Also a toast: the evaluation may have been launched from the ATS tab, where the conversation is not shown.
        const text = errorText(error);
        toast.error(text);
        message = { id: newId(), role: 'error', text, createdAt: stamp() };
      }
      await appendMessages(cvId, [message]);
    } catch {
      // IndexedDB failure (reading the settings or storing the result).
      toast.error(STORAGE_ERROR);
    } finally {
      if (owned) setRun(cvId, null);
    }
  }, [confirm, cv, state, offer]);

  const latest = useMemo(() => {
    const messages = conversation?.messages ?? [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const message = messages[i];
      if (message.role === 'evaluation') return message.result;
    }
    return undefined;
  }, [conversation]);

  return { running: progress !== null, progress, start, latest, confirmDialog };
}
