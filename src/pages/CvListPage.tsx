import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { newId } from 'core/ids';
import { useCvs, useLibrary } from 'db/hooks';
import { deleteCv, duplicateCv, saveCv } from 'db/repository';
import { Actions, Header, List, Meta, Name, Row } from 'pages/CvListPage.styled';

/** Lists every CV with its metadata and actions. */
export default function CvListPage() {
  const cvs = useCvs();
  const library = useLibrary();
  const [error, setError] = useState<string>();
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
      template: 'one-column',
      showPhoto: true,
      headlineVariantId: library?.profile.headlines[0]?.id ?? '',
      sections: [],
      updatedAt: new Date().toISOString(),
    });
    navigate(`/cv/${id}`);
  };

  return (
    <section>
      <Header>
        <h1>Mes CV</h1>
        <button type="button" disabled={cvs.length === 0 && !library} onClick={() => createCv().catch(() => setError('Échec de la création du CV'))}>
          Nouveau CV
        </button>
      </Header>
      {error && <p role="alert">{error}</p>}
      <List aria-label="CV">
        {cvs.map((cv) => (
          <Row key={cv.id}>
            <Name>{cv.name}</Name>
            <Meta>{cv.lang}</Meta>
            <Meta>{cv.template}</Meta>
            <Meta>{format(new Date(cv.updatedAt), 'd MMM yyyy HH:mm', { locale: fr })}</Meta>
            <Actions>
              <Link to={`/cv/${cv.id}`}>Ouvrir</Link>
              <Link to={`/cv/${cv.id}/print`}>Imprimer</Link>
              <button
                type="button"
                onClick={() =>
                  duplicateCv(cv.id, `${cv.name} (copie)`).catch(() => setError('Échec de la duplication du CV'))
                }
              >
                Dupliquer
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm(`Supprimer « ${cv.name} » ?`)) return;
                  deleteCv(cv.id).catch(() => setError('Échec de la suppression du CV'));
                }}
              >
                Supprimer
              </button>
            </Actions>
          </Row>
        ))}
      </List>
    </section>
  );
}
