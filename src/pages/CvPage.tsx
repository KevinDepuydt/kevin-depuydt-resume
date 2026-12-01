import { useParams } from 'react-router-dom';
import CvDocument from 'templates/CvDocument';
import useResolvedCv from 'pages/useResolvedCv';

/** Placeholder until the CV editor lands: shows the CV preview. */
export default function CvPage() {
  const { id = '' } = useParams();
  const cv = useResolvedCv(id);
  return cv ? <CvDocument cv={cv} /> : <p>Chargement…</p>;
}
