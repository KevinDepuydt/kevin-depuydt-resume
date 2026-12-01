import styled from 'styled-components';

export const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 0.9rem;

  h2,
  h3 {
    margin: 0;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
`;

export const Score = styled.p`
  margin: 0;
  font-size: 2rem;
  font-weight: 700;
`;

export const SubScore = styled.p`
  margin: 0;
  color: #555;
`;

export const Meta = styled.span`
  color: #666;
  font-size: 0.8rem;
`;

export const Suggestions = styled.ul`
  margin: 0.25rem 0 0 1rem !important;
`;

export const SuggestionButton = styled.button`
  text-align: left;
  font-family: inherit;
  cursor: pointer;
`;
