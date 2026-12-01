import { createGlobalStyle } from 'styled-components';
import { RESUME_CONTAINER_ID } from 'templates/TwoColumns.styled';

/** Print rules that depend on the CV theme (A4 size, no page shadow). */
export const CvPrintStyles = createGlobalStyle`
  @media print {
    #root {
      margin: 0;
      padding: 0;
      width: ${({ theme }) => theme.A4PageWidth};
      min-height: ${({ theme }) => theme.A4PageHeight};
      box-shadow: initial;
      background: initial;

      #${RESUME_CONTAINER_ID} {
        box-shadow: none;
      }
    }
  }
`;
