import styled from 'styled-components';
import { secondaryInformationCss } from 'components/common/texts.styled';


export const Item = styled.div`
  padding-top: 12px;
  color: ${({ theme }) => theme.textColor};
  
  @media print {
    break-inside: avoid;
  }
`;

export const ItemGroup = styled.div`
  margin-top: 2.4px;
`;

export const ItemTitle = styled.span`
  color: ${({ theme }) => theme.primaryColor};
  font-family: 'Roboto', sans-serif;
  font-weight: 700;
  font-size: 13.2px;
`;

export const ItemSecondaryText = styled.span`
  ${secondaryInformationCss};
`;

export const ItemContext = styled.span`
  display: block;
  padding-top: 6px;
  font-family: 'Noto Serif', serif;
`;

export const ItemDescription = styled.p`
  margin: 0;
  padding-top: 6px;
  font-family: 'Noto Serif', serif;
  text-align: justify;
`;

export const ItemTechnologies = styled.span`
  ${secondaryInformationCss};
  font-size: 10.8px;
  opacity: 1;
  // color: black;
`;