import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Link } from 'react-router-dom';
import { useCvs } from 'db/hooks';
import { deleteCv, duplicateCv } from 'db/repository';
import { Actions, List, Meta, Name, Row } from 'pages/CvListPage.styled';

/** Lists every CV with its metadata and actions. */
export default function CvListPage() {
  const cvs = useCvs();

  if (!cvs) return <p>Chargement…</p>;

  return (
    <section>
      <h1>Mes CV</h1>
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
