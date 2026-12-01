import styled from 'styled-components';

export const CreateForm = styled.form`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;

export const CriterionRow = styled.li`
  display: grid;
  grid-template-columns: 1fr 1.5fr auto auto auto;
  gap: 0.5rem;
  align-items: end;
`;

export const CriteriaList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;

export const Select = styled.label`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.9rem;

  select {
    padding: 0.4rem;
    font-size: 1rem;
  }
`;

export const ErrorMessage = styled.p`
  margin: 0;
  color: #b00020;
`;

export const Hint = styled.p`
  margin: 0;
  font-size: 0.9rem;
  color: #555;
`;
