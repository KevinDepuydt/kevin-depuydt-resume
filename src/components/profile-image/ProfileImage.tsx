import React, { useEffect, useState } from 'react';
import { useTheme } from 'styled-components';
import { Container } from 'components/common/containers.styled';
import { Image, Logo } from 'components/profile-image/ProfileImage.styled';


interface ProfileImageProps {
  /** Photo to display; nothing is shown for it when undefined. */
  photo?: Blob;
}

export default function ProfileImage({ photo }: ProfileImageProps) {
  const { logoSrc } = useTheme();
  const [photoSrc, setPhotoSrc] = useState<string>();

  useEffect(() => {
    if (!photo) {
      setPhotoSrc(undefined);
      return undefined;
    }
    const url = URL.createObjectURL(photo);
    setPhotoSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  if (!photo && !logoSrc) return null;

  return (
    <Container>
      {photo && photoSrc && <Image src={photoSrc} />}
      {logoSrc && <Logo src={logoSrc} alt="" />}
    </Container>
  );
}
