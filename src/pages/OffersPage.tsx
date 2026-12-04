import { useEffect, useState, type FormEvent } from 'react';
import { FileText, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import PageHeader from 'components/page/PageHeader';
import { DEFAULT_MODEL } from 'core/ats/extract';
import { newId } from 'core/ids';
import { useOffers } from 'db/hooks';
import { getSetting, saveOffer } from 'db/repository';
import OfferEditor from 'pages/offers/OfferEditor';

/** Lists job offers, creates new ones from pasted text and edits the selected one. */
export default function OffersPage() {
  const offers = useOffers();
  const [selectedId, setSelectedId] = useState<string>();
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [open, setOpen] = useState(false);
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
    setOpen(false);
  };

  const newOfferButton = (
    <Button type="button" onClick={() => setOpen(true)}>
      <Plus />
      Nouvelle offre
    </Button>
  );

  return (
    <div>
      <PageHeader title="Offres" actions={offers.length > 0 ? newOfferButton : undefined} />
      {offers.length === 0 ? (
        <Card className="py-10">
          <CardContent className="flex flex-col items-center gap-3 text-center">
            <FileText className="size-8 text-muted-foreground" />
            <p className="font-medium">Aucune offre</p>
            <p className="text-sm text-muted-foreground">Collez le texte d'une offre pour extraire ses critères.</p>
            {newOfferButton}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-[300px_1fr] items-start gap-4">
          <Card className="py-4">
            <CardContent className="px-4">
              <ul aria-label="Offres" className="flex flex-col gap-1">
                {offers.map((offer) => (
                  <li key={offer.id}>
                    <button
                      type="button"
                      aria-current={offer.id === selected?.id ? 'true' : undefined}
                      onClick={() => setSelectedId(offer.id)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent',
                        offer.id === selected?.id && 'bg-accent font-medium',
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{offer.title}</span>
                        {offer.company && (
                          <span className="block truncate text-xs font-normal text-muted-foreground">
                            {offer.company}
                          </span>
                        )}
                      </span>
                      {offer.criteria && (
                        <Badge variant="secondary" className="px-1.5" title="Critères">
                          {offer.criteria.length}
                        </Badge>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          {selected && <OfferEditor key={selected.id} offer={selected} apiKey={apiKey} model={model} />}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouvelle offre</DialogTitle>
            <DialogDescription>Collez le texte de l'offre ; les critères seront extraits ensuite.</DialogDescription>
          </DialogHeader>
          <form onSubmit={create} aria-label="Nouvelle offre" className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Titre
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Entreprise
              <Input value={company} onChange={(e) => setCompany(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Texte de l'offre
              <Textarea rows={8} value={rawText} onChange={(e) => setRawText(e.target.value)} required />
            </label>
            <DialogFooter>
              <Button type="submit">Créer l'offre</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
