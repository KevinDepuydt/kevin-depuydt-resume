import { createGlobalStyle } from 'styled-components';

/** App-level styles, independent from the CV theme. */
export const GlobalStyles = createGlobalStyle`
  html, body {
    margin: 0;
  }

  /* The CV is isolated from Tailwind's preflight (see index.css); these are its base typography. */
  :where([data-cv-root]) {
    font-family: 'Roboto', sans-serif;
    font-size: 12px;
    line-height: normal;
    color: black;
  }

  :where([data-cv-root]) :where(h1, h2, h3, h4, h5, h6) {
    margin: 0;
    font-weight: 900;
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

  @page {
    size: A4;
    margin: 0;
  }

  @media print {
    #app-shell, [data-screen-only], [data-slot="sidebar-gap"] {
      display: none !important;
    }
  }
`;
