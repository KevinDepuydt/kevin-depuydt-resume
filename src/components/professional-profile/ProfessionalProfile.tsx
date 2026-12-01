import React from 'react';
import { Container } from 'components/common/containers.styled';
import { Text } from 'components/professional-profile/ProfessionalProfile.styled';


interface ProfessionalProfileProps {
  introduction: string;
}

export default function ProfessionalProfile({ introduction }: ProfessionalProfileProps) {
  return (
    <Container>
      <Text>{introduction}</Text>
    </Container>
  );
}
