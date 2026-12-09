import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Copy, Plus, Printer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import useConfirm from 'components/confirm/useConfirm';
import IconAction from 'components/page/IconAction';
import PageHeader from 'components/page/PageHeader';
import { newId } from 'core/ids';
import { useCvs, useLibrary, useOffers } from 'db/hooks';
import { deleteCv, duplicateCv, saveCv } from 'db/repository';

const TEMPLATE_LABELS = { 'two-columns': 'Deux colonnes', modern: 'Moderne (ATS)' } as const;

/** Lists every CV as a card with its metadata and actions. */
export default function CvListPage() {
  const cvs = useCvs();
  const library = useLibrary();
  const offers = useOffers();
  const [error, setError] = useState<string>();
  const [confirm, confirmDialog] = useConfirm();
  const navigate = useNavigate();

  if (!cvs) return <p>Chargement…</p>;

  // cvs is sorted by updatedAt desc, so the first one is the most recent; without any CV, start blank.
  const createCv = async () => {
    if (cvs.length > 0) {
      const copy = await duplicateCv(cvs[0].id, 'Nouveau CV');
      navigate(`/cv/${copy.id}`);
      return;
    }
    const id = newId();
    await saveCv({
      id,
      name: 'Nouveau CV',
      lang: 'fr',
      theme: 'default',
      template: 'modern',
      showPhoto: true,
      headlineVariantId: library?.profile.headlines[0]?.id ?? '',
      sections: [],
      updatedAt: new Date().toISOString(),
    });
    navigate(`/cv/${id}`);
  };

  const handleCreate = () => createCv().catch(() => setError('Échec de la création du CV'));
  const createDisabled = cvs.length === 0 && !library;

  const handleDuplicate = (id: string, name: string) =>
    duplicateCv(id, `${name} (copie)`).then(
      () => toast.success('CV dupliqué'),
      () => setError('Échec de la duplication du CV'),
    );

  const handleDelete = async (id: string, name: string) => {
    const confirmed = await confirm({
      title: `Supprimer « ${name} » ?`,
      description:
        "Cette action est définitive. Sa discussion avec l'assistant et les variantes créées pour lui (non utilisées ailleurs) seront aussi supprimées.",
      confirmLabel: 'Supprimer',
      destructive: true,
    });
    if (!confirmed) return;
    deleteCv(id).then(
      () => toast.success('CV supprimé'),
      () => setError('Échec de la suppression du CV'),
    );
  };

  return (
    <section>
      <PageHeader
        title="Mes CV"
        actions={
          cvs.length > 0 && (
            <Button type="button" onClick={handleCreate}>
              <Plus /> Nouveau CV
            </Button>
          )
        }
      />
      {error && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {error}
        </p>
      )}
      {cvs.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 text-center">
            <p className="font-medium">Aucun CV</p>
            <Button type="button" disabled={createDisabled} onClick={handleCreate}>
              <Plus /> Nouveau CV
            </Button>
          </CardContent>
        </Card>
      )}
      <ul aria-label="CV" className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
        {cvs.map((cv) => {
          const offer = cv.offerId ? offers?.find((o) => o.id === cv.offerId) : undefined;
          return (
            <li key={cv.id}>
              <Card className="relative h-full gap-4 transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-md">
                <CardContent className="flex flex-col gap-2">
                  <Link to={`/cv/${cv.id}`} className="text-lg font-semibold after:absolute after:inset-0 after:content-['']">
                    {cv.name}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    Modifié le {format(new Date(cv.updatedAt), 'd MMM yyyy HH:mm', { locale: fr })}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="secondary">{cv.lang.toUpperCase()}</Badge>
                    <Badge variant="outline">{TEMPLATE_LABELS[cv.template]}</Badge>
                    {offer && <Badge variant="outline">{offer.title}</Badge>}
                  </div>
                </CardContent>
                <CardFooter className="relative z-10 justify-end gap-1">
                  <IconAction label="Imprimer" icon={Printer} asChild>
                    <Link to={`/cv/${cv.id}/print`} target="_blank" rel="noopener" />
                  </IconAction>
                  <IconAction label="Dupliquer" icon={Copy} onClick={() => handleDuplicate(cv.id, cv.name)} />
                  <IconAction label="Supprimer" icon={Trash2} onClick={() => handleDelete(cv.id, cv.name)} />
                </CardFooter>
              </Card>
            </li>
          );
        })}
      </ul>
      {confirmDialog}
    </section>
  );
}
