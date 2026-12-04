import styled from 'styled-components';


export const H1 = styled.h1``;

export const H2 = styled.h1``;

export const H3 = styled.h3``;

export const SectionHeader = styled(H3)<{ $primary?: boolean }>`
  text-transform: uppercase;
`;
