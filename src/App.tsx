import { useEffect, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ensureSeeded } from 'db/repository';
import AppRoutes from 'routes';
import { GlobalStyles } from 'styling/global-styles';

import profilePhotoSrc from 'assets/photo-cv.jpg';


async function loadPhoto(): Promise<Blob | undefined> {
  try {
    const response = await fetch(profilePhotoSrc);
    return response.ok ? await response.blob() : undefined;
  } catch {
    return undefined;
  }
}

/** App component seeds the local database on first launch, then renders the routes. */
export default function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    loadPhoto()
      .then((photo) => ensureSeeded(photo))
      .catch((error) => console.error('Failed to seed the database', error))
      .finally(() => setReady(true));
  }, []);

  return (
    <>
      <GlobalStyles />
      {ready ? (
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      ) : (
        <p>Chargement…</p>
      )}
    </>
  );
}
