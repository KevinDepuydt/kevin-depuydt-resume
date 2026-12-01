import { useEffect } from 'react';
import { resolveCv } from 'core/resolve';
import { useCvs, useLibrary } from 'db/hooks';
import { ensureSeeded } from 'db/repository';
import { getDeveloperActivityYears } from 'helpers/dates';
import CvDocument from 'templates/CvDocument';

import profilePhotoSrc from 'assets/photo-cv.jpg';


async function loadPhoto(): Promise<Blob | undefined> {
  try {
    const response = await fetch(profilePhotoSrc);
    return response.ok ? await response.blob() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * App component seeds the local database on first launch,
 * then displays the most recently updated CV (routing comes later).
 */
export default function App() {
  const library = useLibrary();
  const cvs = useCvs();

  useEffect(() => {
    loadPhoto()
      .then((photo) => ensureSeeded(photo))
      .catch((error) => console.error('Failed to seed the database', error));
  }, []);

  const cv = cvs?.[0];
  if (!library || !cv) return null;

  return <CvDocument cv={resolveCv(cv, library, { years: getDeveloperActivityYears() })} />;
}
