import { useState } from 'react';
import { Link } from 'react-router-dom';
import { extractCriteria, ExtractionError, type ExtractionErrorKind } from 'core/ats/extract';
import type { JobOffer } from 'core/model';
import { getOffer, modifyOffer, updateOffer } from 'db/repository';
import DraftField from 'pages/library/DraftField';
import { Panel, Row } from 'pages/library/library.styled';
import CriteriaEditor from 'pages/offers/CriteriaEditor';
import { ErrorMessage, Hint } from 'pages/offers/offers.styled';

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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const hasApiKey = apiKey.trim() !== '';
  const extracted = offer.criteria !== undefined;

  const extract = async () => {
    if (offer.criteria?.length && !window.confirm('Ré-extraire les critères ? Les critères actuels seront écrasés.')) {
      return;
    }
    setLoading(true);
    setError(undefined);
    try {
      // Re-read so a text edit committed on blur just before the click is used.
      const latest = (await getOffer(offer.id)) ?? offer;
      const { lang, criteria } = await extractCriteria(latest.rawText, { apiKey, model });
      await updateOffer(offer.id, { lang, criteria, extractedAt: new Date().toISOString() });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Panel>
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
      <Row>
        <button type="button" disabled={!hasApiKey || loading || !offer.rawText.trim()} onClick={extract}>
          {extracted ? 'Ré-extraire' : 'Extraire les critères'}
        </button>
        {loading && <span role="status">Extraction en cours…</span>}
        {!hasApiKey && (
          <Hint>
            Ajoutez une clé API dans <Link to="/settings">Réglages</Link>.
          </Hint>
        )}
      </Row>
      {error && <ErrorMessage role="alert">{error}</ErrorMessage>}
      {extracted && (
        <CriteriaEditor
          criteria={offer.criteria!}
          onChange={(fn) => modifyOffer(offer.id, (o) => ({ ...o, criteria: fn(o.criteria ?? []) }))}
        />
      )}
    </Panel>
  );
}
