import { useParams } from 'react-router-dom';
import CvNotFound from 'pages/CvNotFound';
import CvDocument from 'templates/CvDocument';
import useResolvedCv from 'pages/useResolvedCv';

/** Bare CV rendering meant for the browser print dialog. */
export default function PrintPage() {
  const { id = '' } = useParams();
  const cv = useResolvedCv(id);
  if (cv === null) return <CvNotFound />;
  return cv ? <CvDocument cv={cv} /> : <p data-screen-only>Chargement…</p>;
}
