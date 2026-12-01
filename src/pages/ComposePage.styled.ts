import styled from 'styled-components';

export const PREVIEW_SCALE = 0.75;

export const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: 1.5rem;
  align-items: start;
`;

export const Controls = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

export const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;

  h1 {
    margin: 0;
    font-size: 1.4rem;
  }
`;

export const PreviewColumn = styled.div`
  position: sticky;
  top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

export const PreviewFrame = styled.section`
  width: calc(210mm * ${PREVIEW_SCALE});
  height: calc(297mm * ${PREVIEW_SCALE});
  overflow: hidden;
  box-shadow: 0 0 6px rgba(0, 0, 0, 0.25);
`;

export const PreviewScaler = styled.div`
  width: 210mm;
  transform: scale(${PREVIEW_SCALE});
  transform-origin: top left;
`;
