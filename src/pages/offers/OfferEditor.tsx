import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Loader2, Sparkles, WandSparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import useConfirm from 'components/confirm/useConfirm';
import { extractCriteria, ExtractionError, type ExtractionErrorKind } from 'core/ats/extract';
import { MAX_GENERATION_TOOL_CALLS, MAX_SCORE_ROUNDS } from 'core/assistant/generate';
import type { JobOffer } from 'core/model';
import { getOffer, modifyOffer, updateOffer } from 'db/repository';
import DraftField from 'pages/library/DraftField';
import CriteriaEditor from 'pages/offers/CriteriaEditor';
import GenerateCvDialog from 'pages/offers/GenerateCvDialog';

const ERROR_MESSAGES: Record<ExtractionErrorKind, string> = {
  auth: 'Clé API refusée',
  network: 'Réseau indisponible',
  invalidResponse: 'Réponse inattendue, réessayer',
  refusal: 'Le modèle a refusé de traiter cette offre',
  noApiKey: 'Aucune clé API configurée',
};

interface OfferEditorProps {
  offer: JobOffer;
  apiKey: string;
  model: string;
}

function errorMessage(error: unknown): string {
  if (!(error instanceof ExtractionError)) return ERROR_MESSAGES.network;
  // API errors other than auth carry their HTTP status in the message.
  if (error.kind === 'network' && error.message.startsWith('HTTP ')) return `${ERROR_MESSAGES.network} (${error.message})`;
  return ERROR_MESSAGES[error.kind];
}

/** Edits an offer and extracts its ATS criteria with Claude. */
export default function OfferEditor({ offer, apiKey, model }: OfferEditorProps) {
  const [confirm, confirmDialog] = useConfirm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const hasApiKey = apiKey.trim() !== '';
  const extracted = offer.criteria !== undefined;
  const [generating, setGenerating] = useState(false);
  const generateReasonId = useId();
  const generateUnavailable = !hasApiKey
    ? 'Ajoutez une clé API dans les Réglages'
    : !offer.criteria?.length
      ? "Extrayez d'abord les critères"
      : undefined;

  const generate = async () => {
    if (generateUnavailable || generating) return;
    const ok = await confirm({
      title: 'Générer un CV ?',
      description: `Jusqu'à ${MAX_GENERATION_TOOL_CALLS} appels au modèle ${model} (${MAX_SCORE_ROUNDS} tours de score au plus).`,
      confirmLabel: 'Générer',
    });
    if (ok) setGenerating(true);
  };

  const extract = async () => {
    if (
      offer.criteria?.length &&
      !(await confirm({
        title: 'Ré-extraire les critères ?',
        description: 'Les critères actuels seront écrasés.',
        confirmLabel: 'Ré-extraire',
      }))
    ) {
      return;
    }
    setLoading(true);
    setError(undefined);
    try {
      // Re-read so a text edit committed on blur just before the click is used.
      const latest = (await getOffer(offer.id)) ?? offer;
      const { lang, criteria } = await extractCriteria(latest.rawText, { apiKey, model });
      await updateOffer(offer.id, { lang, criteria, extractedAt: new Date().toISOString() });
      toast.success('Critères extraits');
    } catch (e) {
      setError(errorMessage(e));
      toast.error("Échec de l'extraction");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {!hasApiKey && (
        <Card className="py-3">
          <CardContent className="flex items-center gap-3 px-4 text-sm">
            <KeyRound className="size-4 shrink-0 text-muted-foreground" />
            <p>
              Ajoutez une clé API Claude dans les{' '}
              <Link to="/settings" className="font-medium underline underline-offset-4">
                Réglages
              </Link>{' '}
              pour extraire les critères.
            </p>
          </CardContent>
        </Card>
      )}
      <Card className="py-5">
        <CardContent className="flex flex-col gap-5 px-5">
          <DraftField label="Titre" value={offer.title} onCommit={(title) => updateOffer(offer.id, { title })} />
          <DraftField
            label="Entreprise"
            value={offer.company ?? ''}
            onCommit={(company) => updateOffer(offer.id, { company: company || undefined })}
          />
          <DraftField
            label="Texte de l'offre"
            multiline
            value={offer.rawText}
            onCommit={(rawText) => updateOffer(offer.id, { rawText })}
          />
          <div className="flex items-center gap-3">
            <Button type="button" disabled={!hasApiKey || loading || !offer.rawText.trim()} onClick={extract}>
              {loading ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {extracted ? 'Ré-extraire' : 'Extraire les critères'}
            </Button>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    aria-disabled={generateUnavailable ? true : undefined}
                    aria-describedby={generateUnavailable ? generateReasonId : undefined}
                    className={generateUnavailable ? 'opacity-50' : undefined}
                    onClick={generate}
                  >
                    <WandSparkles />
                    Générer un CV pour l'offre
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{generateUnavailable ?? 'Crée un CV une colonne ciblé sur cette offre'}</TooltipContent>
              </Tooltip>
              {generateUnavailable && (
                <span id={generateReasonId} className="sr-only">
                  {generateUnavailable}
                </span>
              )}
            </TooltipProvider>
            {loading && (
              <span role="status" className="text-sm text-muted-foreground">
                Extraction en cours…
              </span>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>
      {extracted && (
        <Card className="py-5">
          <CardContent className="px-5">
            <CriteriaEditor
              criteria={offer.criteria!}
              onChange={(fn) => modifyOffer(offer.id, (o) => ({ ...o, criteria: fn(o.criteria ?? []) }))}
            />
          </CardContent>
        </Card>
      )}
      {confirmDialog}
      {generating && (
        <GenerateCvDialog offer={offer} apiKey={apiKey} model={model} onClose={() => setGenerating(false)} />
      )}
    </div>
  );
}
