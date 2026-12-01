import styled from 'styled-components';

export const Page = styled.section`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

export const Tabs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  border-bottom: 1px solid #ccc;
`;

export const Tab = styled.button<{ $active?: boolean }>`
  padding: 0.5rem 0.9rem;
  border: 1px solid transparent;
  border-bottom: none;
  background: ${({ $active }) => ($active ? '#222' : 'transparent')};
  color: ${({ $active }) => ($active ? '#fff' : '#222')};
  cursor: pointer;
  font-size: 1rem;
`;

export const Split = styled.div`
  display: grid;
  grid-template-columns: 16rem 1fr;
  gap: 1.5rem;
  align-items: start;
`;

export const List = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
`;

export const ListButton = styled.button<{ $active?: boolean }>`
  width: 100%;
  text-align: left;
  padding: 0.5rem;
  border: 1px solid #ccc;
  background: ${({ $active }) => ($active ? '#eee' : '#fff')};
  cursor: pointer;
  font-size: 0.95rem;
`;

export const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

export const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.9rem;

  input,
  textarea {
    padding: 0.4rem;
    font-size: 1rem;
    font-family: inherit;
  }
`;

export const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
`;

export const Columns = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.5rem;
`;

export const Column = styled.fieldset`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin: 0;
  padding: 0.75rem;
  border: 1px solid #ccc;

  legend {
    font-weight: 600;
  }
`;

export const Badge = styled.span`
  display: inline-block;
  padding: 0.1rem 0.4rem;
  background: #fff3cd;
  color: #7a5b00;
  font-size: 0.75rem;
  border-radius: 3px;
`;

export const Photo = styled.img`
  width: 6rem;
  height: 6rem;
  object-fit: cover;
`;
