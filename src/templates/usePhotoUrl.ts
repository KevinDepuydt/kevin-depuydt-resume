import { useEffect, useState } from 'react';

/** Object URL of the photo blob, revoked when the blob changes or the component unmounts. */
export default function usePhotoUrl(photo?: Blob): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!photo) {
      setUrl(undefined);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(photo);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);
  return url;
}
