import { Link } from 'react-router-dom';

/** Shown when the CV in the URL does not exist (deleted or wrong link). */
export default function CvNotFound() {
  return (
    <section data-screen-only>
      <p>CV introuvable</p>
      <Link to="/">Retour à la liste</Link>
    </section>
  );
}
