import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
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
import { errorText, STORAGE_ERROR } from 'pages/assistant/useAssistant';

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

/** Recruiter evaluations of a CV, shared by the ATS and assistant panels (one instance per CV). */
export default function useEvaluation(cv: Cv, state: AssistantState, offer: JobOffer | undefined): EvaluationHandle {
  const conversation = useConversation(cv.id);
  const [confirm, confirmDialog] = useConfirm();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const runningRef = useRef(false);

  const start = useCallback(async () => {
    if (runningRef.current || !offer) return;
    const cvId = cv.id;
    const stamp = () => new Date().toISOString();
    let owned = false;
    try {
      const configured = await getSetting<string>('anthropicModel');
      const model = configured?.trim() || DEFAULT_MODEL;
      const ok = await confirm({
        title: "Lancer l'évaluation ?",
        description: `${JUDGES + 1} appels au modèle ${model} (${JUDGES} recruteurs + synthèse).`,
        confirmLabel: 'Lancer',
      });
      if (!ok || runningRef.current) return;
      owned = true;
      runningRef.current = true;
      setRunning(true);
      setProgress({ done: 0, total: JUDGES });
      let message: ChatMessage;
      try {
        const apiKey = await getSetting<string>('anthropicApiKey');
        const result = await runEvaluation({
          apiKey: apiKey ?? '',
          model,
          offer,
          cv,
          library: state.library,
          now: new Date(),
          onProgress: (done, total) => setProgress({ done, total }),
        });
        message = { id: newId(), role: 'evaluation', result, createdAt: stamp() };
      } catch (error) {
        message = { id: newId(), role: 'error', text: errorText(error), createdAt: stamp() };
      }
      await appendMessages(cvId, [message]);
    } catch {
      // IndexedDB failure (reading the settings or storing the result).
      toast.error(STORAGE_ERROR);
    } finally {
      if (owned) {
        runningRef.current = false;
        setRunning(false);
        setProgress(null);
      }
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

  return { running, progress, start, latest, confirmDialog };
}
