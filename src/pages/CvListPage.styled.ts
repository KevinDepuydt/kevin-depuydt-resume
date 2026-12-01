import styled from 'styled-components';

export const Header = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
`;

export const List = styled.ul`
  list-style: none;
  margin: 1rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;

export const Row = styled.li`
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 1rem;
  border: 1px solid #ddd;
  border-radius: 4px;
`;

export const Name = styled.strong`
  flex: 1;
  font-size: 1.1rem;
`;

export const Meta = styled.span`
  color: #666;
`;

export const Actions = styled.div`
  display: flex;
  gap: 0.75rem;
  align-items: center;
`;
