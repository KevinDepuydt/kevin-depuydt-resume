import styled from 'styled-components';


export const List = styled.ul`
  list-style-type: square;
  margin-block-start: 6px;
  margin-block-end: 6px;
  margin-inline-start: 0;
  margin-inline-end: 0;
  padding-inline-start: 12px;
  font-family: 'Noto Serif', serif;
  
  @media print {
    padding-inline-start: 15.6px;
  }
`;

export const ListItem = styled.li`
  &::marker, span.material-icons, svg {
    color: ${({ theme }) => theme.secondaryColor};
  }
`;
