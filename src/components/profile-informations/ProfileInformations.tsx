import React from 'react';
import { Container } from 'components/common/containers.styled';
import { FullName, JobTitle } from 'components/profile-informations/ProfileInformations.styled';


interface ProfileInformationsProps {
  name: string;
  title: string;
}

export default function ProfileInformations({ name, title }: ProfileInformationsProps) {
  return (
    <Container>
      <FullName>{name}</FullName>
      <JobTitle>{title}</JobTitle>
    </Container>
  );
}
