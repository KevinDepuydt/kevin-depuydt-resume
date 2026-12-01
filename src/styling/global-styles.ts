import { createGlobalStyle } from 'styled-components';

/** App-level styles, independent from the CV theme. */
export const GlobalStyles = createGlobalStyle`
  html, body {
    margin: 0;
    font-family: 'Roboto', sans-serif;
    font-size: 12px;
  }

  * {
    box-sizing: border-box;
  }

  #root {
    display: flex;
    flex-direction: column;
    align-items: center;
    background: white;
  }

  h1, h2, h3, h4, h5, h6 {
    margin: 0;
    font-weight: 900;
  }

  @page {
    size: A4;
    margin: 0;
  }

  @media print {
    #app-shell, [data-screen-only] {
      display: none !important;
    }
  }
`;
