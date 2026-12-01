import styled from 'styled-components';
import { RESUME_CONTAINER_ID } from 'templates/TwoColumns.styled';

export const Page = styled.div.attrs({ id: RESUME_CONTAINER_ID })`
  margin: 0 auto;
  box-sizing: border-box;
  width: ${({ theme }) => theme.A4PageWidth};
  min-height: ${({ theme }) => theme.A4PageHeight};
  padding: ${({ theme }) => theme.containerSpacing};
  background: #fff;
  color: ${({ theme }) => theme.textColor};
  box-shadow: 0 0 10px rgba(0, 0, 0, 0.25);

  h1, h2, p, ul {
    margin: 0;
  }

  h2 {
    margin: ${({ theme }) => theme.defaultSpacing} 0 0.4rem;
    font-size: 1.1rem;
    text-transform: uppercase;
    color: ${({ theme }) => theme.primaryColor};
  }

  ul {
    padding-left: 1.2rem;
  }

  article {
    margin-bottom: 0.6rem;
  }

  @media print {
    box-shadow: none;
  }
`;

export const Header = styled.header`
  overflow: hidden;

  h1 {
    font-size: 1.8rem;
    color: ${({ theme }) => theme.titleColor};
  }

  p {
    margin-top: 0.2rem;
  }

  img {
    float: right;
    width: 25mm;
    height: 25mm;
    object-fit: cover;
    margin-left: ${({ theme }) => theme.defaultSpacing};
  }
`;

export const Subtle = styled.p`
  font-size: 0.9rem;
`;
