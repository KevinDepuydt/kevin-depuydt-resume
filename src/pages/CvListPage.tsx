import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Link, useNavigate } from 'react-router-dom';
import { useCvs } from 'db/hooks';
import { deleteCv, duplicateCv } from 'db/repository';
import { Actions, Header, List, Meta, Name, Row } from 'pages/CvListPage.styled';

/** Lists every CV with its metadata and actions. */
export default function CvListPage() {
  const cvs = useCvs();
  const navigate = useNavigate();

  if (!cvs) return <p>Chargement…</p>;

  // cvs is sorted by updatedAt desc, so the first one is the most recent.
  const createCv = async () => {
    const copy = await duplicateCv(cvs[0].id, 'Nouveau CV');
    navigate(`/cv/${copy.id}`);
  };

  return (
    <section>
      <Header>
        <h1>Mes CV</h1>
        <button type="button" disabled={cvs.length === 0} onClick={createCv}>
          Nouveau CV
        </button>
      </Header>
      <List>
        {cvs.map((cv) => (
          <Row key={cv.id}>
            <Name>{cv.name}</Name>
            <Meta>{cv.lang}</Meta>
            <Meta>{cv.template}</Meta>
            <Meta>{format(new Date(cv.updatedAt), 'd MMM yyyy HH:mm', { locale: fr })}</Meta>
            <Actions>
              <Link to={`/cv/${cv.id}`}>Ouvrir</Link>
              <Link to={`/cv/${cv.id}/print`}>Imprimer</Link>
              <button type="button" onClick={() => duplicateCv(cv.id, `${cv.name} (copie)`)}>
                Dupliquer
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Supprimer « ${cv.name} » ?`)) deleteCv(cv.id);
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
