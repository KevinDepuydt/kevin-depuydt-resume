import styled from 'styled-components';

export const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 32rem;
`;

export const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;

  input {
    padding: 0.4rem;
    font-size: 1rem;
  }
`;

export const Group = styled.div`
  display: flex;
  gap: 0.75rem;
  align-items: center;
`;

export const ErrorMessage = styled.p`
  margin: 0;
  color: #b00020;
`;

export const SuccessMessage = styled.p`
  margin: 0;
  color: #1b7a3d;
`;
