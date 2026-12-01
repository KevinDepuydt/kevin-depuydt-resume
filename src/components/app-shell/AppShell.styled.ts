import styled from 'styled-components';

export const Bar = styled.nav.attrs({ id: 'app-shell' })`
  align-self: stretch;
  display: flex;
  gap: 1.5rem;
  align-items: center;
  padding: 0.75rem 1.5rem;
  background: #222;

  a {
    color: rgba(255, 255, 255, 0.7);
    text-decoration: none;
    font-size: 1rem;
  }

  a:hover, a.active {
    color: #fff;
  }
`;

export const Content = styled.main`
  align-self: stretch;
  padding: 1.5rem;
`;
