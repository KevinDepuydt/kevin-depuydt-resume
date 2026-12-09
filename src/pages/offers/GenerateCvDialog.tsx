import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MAX_SCORE_ROUNDS, runGeneration, type GenerationProgress } from 'core/assistant/generate';
import { ExchangeError } from 'core/exchange';
import type { JobOffer, Library } from 'core/model';
import { validatePatch, type CvPatch } from 'core/patch';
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
  | { kind: 'review'; patch: CvPatch; library: Library; staleVariants: string[] }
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

/** Generates a CV for an offer with Claude, shows the progress, then the patch review; writes only on « Appliquer ». */
export default function GenerateCvDialog({ offer, apiKey, model, onClose }: Props) {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>({ kind: 'running' });
  const [progress, setProgress] = useState<string[]>([]);
  const [applying, setApplying] = useState(false);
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
        const { staleVariants } = validatePatch(patch, { library, cvs, offers });
        setPhase({ kind: 'review', patch, library, staleVariants });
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

  const apply = async (patch: CvPatch) => {
    setApplying(true);
    try {
      await importPatchWithNote(patch);
      toast.success('CV créé');
      onClose();
      navigate(`/cv/${patch.cvs[0].id}`);
    } catch (e) {
      setPhase({ kind: 'error', message: e instanceof ExchangeError ? e.message : errorText(e) });
    } finally {
      setApplying(false);
    }
  };

  if (phase.kind === 'review') {
    return (
      <PatchReviewDialog
        patch={phase.patch}
        library={phase.library}
        staleVariants={phase.staleVariants}
        applying={applying}
        onApply={() => apply(phase.patch)}
        onCancel={onClose}
      />
    );
  }

  const running = phase.kind === 'running';
  return (
    <Dialog open onOpenChange={(open) => !open && cancel()}>
      <DialogContent className="sm:max-w-md">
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
