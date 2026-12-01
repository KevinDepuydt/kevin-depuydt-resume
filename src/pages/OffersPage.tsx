import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_MODEL } from 'core/ats/extract';
import { newId } from 'core/ids';
import { useOffers } from 'db/hooks';
import { getSetting, saveOffer } from 'db/repository';
import { Field, List, ListButton, Page, Split } from 'pages/library/library.styled';
import OfferEditor from 'pages/offers/OfferEditor';
import { CreateForm } from 'pages/offers/offers.styled';

/** Lists job offers, creates new ones from pasted text and edits the selected one. */
export default function OffersPage() {
  const offers = useOffers();
  const [selectedId, setSelectedId] = useState<string>();
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [rawText, setRawText] = useState('');

  useEffect(() => {
    getSetting<string>('anthropicApiKey').then((value) => value && setApiKey(value));
    getSetting<string>('anthropicModel').then((value) => value && setModel(value));
  }, []);

  if (!offers) return <p>Chargement…</p>;

  const selected = offers.find((o) => o.id === selectedId) ?? offers[0];

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const id = newId();
    await saveOffer({ id, title: title.trim(), company: company.trim() || undefined, rawText });
    setSelectedId(id);
    setTitle('');
    setCompany('');
    setRawText('');
  };

  return (
    <Page>
      <h1>Offres</h1>
      <Split>
        <div>
          <CreateForm onSubmit={create} aria-label="Nouvelle offre">
            <Field>
              Titre
              <input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </Field>
            <Field>
              Entreprise
              <input value={company} onChange={(e) => setCompany(e.target.value)} />
            </Field>
            <Field>
              Texte de l'offre
              <textarea rows={6} value={rawText} onChange={(e) => setRawText(e.target.value)} required />
            </Field>
            <button type="submit">Créer l'offre</button>
          </CreateForm>
          <List aria-label="Offres">
            {offers.map((offer) => (
              <li key={offer.id}>
                <ListButton type="button" $active={offer.id === selected?.id} onClick={() => setSelectedId(offer.id)}>
                  {offer.company ? `${offer.title} — ${offer.company}` : offer.title}
                </ListButton>
              </li>
            ))}
          </List>
        </div>
        {selected && <OfferEditor key={selected.id} offer={selected} apiKey={apiKey} model={model} />}
      </Split>
    </Page>
  );
}
