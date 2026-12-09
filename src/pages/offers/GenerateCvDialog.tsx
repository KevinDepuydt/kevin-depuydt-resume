import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { downloadJson } from '@/lib/download';
import useConfirm from 'components/confirm/useConfirm';
import { MAX_SCORE_ROUNDS, runGeneration, type GenerationProgress } from 'core/assistant/generate';
import { ExchangeError } from 'core/exchange';
import type { JobOffer, Library } from 'core/model';
import { patchFileName, validatePatch, type CvPatch } from 'core/patch';
import { getLibrary, importPatchWithNote, listCvs, listOffers } from 'db/repository';
import { errorText } from 'pages/assistant/useAssistant';
import PatchReviewDialog from 'pages/settings/PatchReviewDialog';
import rules from '../../../.claude/skills/cv-ats-build/references/redaction.md?raw';

interface Props {
  offer: JobOffer;
  apiKey: string;
  model: string;
  onClose: () => void;
}

type Phase =
  | { kind: 'running' }
  /** `errors`: validation against the data as it is once the generation ended. */
  | { kind: 'review'; patch: CvPatch; library: Library; staleVariants: string[]; errors: string[] }
  | { kind: 'error'; message: string };

function progressText(p: GenerationProgress): string {
  switch (p.step) {
    case 'reading':
      return 'Lecture de la bibliothèque…';
    case 'round':
      return `Tour ${p.round}/${MAX_SCORE_ROUNDS} : score ${p.score}, ${p.words} mots`;
    case 'finalizing':
      return 'Finalisation…';
  }
}

/** Validates the patch against the current db state, so changes made during the generation show up in the review. */
async function reviewPhase(patch: CvPatch, snapshot: Library): Promise<Phase> {
  try {
    const [library, cvs, offers] = await Promise.all([getLibrary(), listCvs(), listOffers()]);
    const { errors, staleVariants } = validatePatch(patch, { library, cvs, offers });
    return { kind: 'review', patch, library, staleVariants, errors };
  } catch (e) {
    // Keep the patch reviewable (and downloadable) even if the db cannot be read.
    return { kind: 'review', patch, library: snapshot, staleVariants: [], errors: [errorText(e)] };
  }
}

/** Generates a CV for an offer with Claude, shows the progress, then the patch review; writes only on « Appliquer ». */
export default function GenerateCvDialog({ offer, apiKey, model, onClose }: Props) {
  const navigate = useNavigate();
  const [confirm, confirmDialog] = useConfirm();
  const [phase, setPhase] = useState<Phase>({ kind: 'running' });
  const [progress, setProgress] = useState<string[]>([]);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string>();
  const applyingRef = useRef(false);
  const controllerRef = useRef<AbortController>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    (async () => {
      try {
        const [library, cvs, offers] = await Promise.all([getLibrary(), listCvs(), listOffers()]);
        signal.throwIfAborted();
        const patch = await runGeneration({
          apiKey,
          model,
          rules,
          library,
          cvs,
          offers,
          offer: offers.find((o) => o.id === offer.id) ?? offer,
          now: new Date(),
          signal,
          onProgress: (p) => {
            if (!signal.aborted) setProgress((lines) => [...lines, progressText(p)]);
          },
        });
        if (signal.aborted) return;
        const next = await reviewPhase(patch, library);
        if (!signal.aborted) setPhase(next);
      } catch (e) {
        // After a cancel the dialog is gone: the « Annulé » error is expected.
        if (!signal.aborted) setPhase({ kind: 'error', message: errorText(e) });
      }
    })();
    return () => controller.abort();
    // Generation runs once per opening of the dialog: later prop changes must not restart it.
  }, []);

  const cancel = () => {
    controllerRef.current?.abort();
    onClose();
  };

  /** The generated patch cost several model calls: confirm before dropping it. */
  const discard = async () => {
    if (applyingRef.current) return;
    const ok = await confirm({
      title: 'Abandonner ce CV généré ?',
      description: 'Le CV généré sera perdu.',
      confirmLabel: 'Abandonner',
      destructive: true,
    });
    if (ok) onClose();
  };

  const apply = async (patch: CvPatch) => {
    if (applyingRef.current) return;
    applyingRef.current = true;
    setApplying(true);
    setApplyError(undefined);
    try {
      await importPatchWithNote(patch);
      toast.success('CV créé');
      onClose();
      navigate(`/cv/${patch.cvs[0].id}`);
    } catch (e) {
      // Nothing was written: stay in the review so Kevin can retry or download the patch.
      setApplyError(`Échec de l'application : ${e instanceof ExchangeError ? e.message : errorText(e)}`);
    } finally {
      applyingRef.current = false;
      setApplying(false);
    }
  };

  if (phase.kind === 'review') {
    const { patch } = phase;
    const validationError = phase.errors.length > 0 ? `Le patch ne s'applique plus : ${phase.errors.join(' ; ')}` : undefined;
    return (
      <>
        <PatchReviewDialog
          patch={patch}
          library={phase.library}
          staleVariants={phase.staleVariants}
          applying={applying}
          applyDisabled={phase.errors.length > 0}
          error={applyError ?? validationError}
          onApply={() => apply(patch)}
          onCancel={discard}
          actions={
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                downloadJson(patchFileName(offer.title, format(new Date(), 'yyyy-MM-dd')), JSON.stringify(patch, null, 2))
              }
            >
              <Download />
              Télécharger le patch
            </Button>
          }
        />
        {confirmDialog}
      </>
    );
  }

  const running = phase.kind === 'running';
  return (
    // While the generation runs only « Annuler » stops it: Escape, an overlay click or a close cross would drop paid calls.
    <Dialog open onOpenChange={(open) => !open && !running && cancel()}>
      <DialogContent
        className="sm:max-w-md"
        showCloseButton={!running}
        onEscapeKeyDown={(e) => running && e.preventDefault()}
        onInteractOutside={(e) => running && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Génération du CV</DialogTitle>
          <DialogDescription>{offer.title}</DialogDescription>
        </DialogHeader>
        <ol aria-label="Progression" className="flex flex-col gap-1.5 text-sm">
          {progress.map((line, i) => (
            <li key={i} className={i === progress.length - 1 && running ? 'font-medium' : 'text-muted-foreground'}>
              {line}
            </li>
          ))}
          {running && (
            <li className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              <span className="sr-only">En cours</span>
            </li>
          )}
        </ol>
        {phase.kind === 'error' && (
          <p role="alert" className="text-sm text-destructive">
            {phase.message}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={cancel}>
            {running ? 'Annuler' : 'Fermer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
