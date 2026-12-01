import styled from 'styled-components';

export const SettingsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem 1rem;
  padding: 1rem;
  border: 1px solid #ddd;
  border-radius: 4px;
`;

export const SettingField = styled.label`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.9rem;

  input,
  select {
    padding: 0.4rem;
    font-size: 1rem;
    font-family: inherit;
  }
`;

export const CheckboxField = styled.label`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
`;

export const Panel = styled.section`
  border: 1px solid #ddd;
  border-radius: 4px;
`;

export const PanelHeader = styled.header`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: #f5f5f5;

  h2 {
    flex: 1;
    margin: 0;
    font-size: 1rem;
  }

  button {
    cursor: pointer;
  }
`;

export const ToggleButton = styled.button`
  border: none;
  background: none;
  padding: 0;
  font: inherit;
  font-weight: 600;
  text-align: left;
`;

export const ItemList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0.5rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
`;

export const ItemRow = styled.li<{ $selected?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.4rem 0.5rem;
  border: 1px solid ${({ $selected }) => ($selected ? '#bbb' : 'transparent')};
  border-radius: 3px;
  background: #fff;
  color: ${({ $selected }) => ($selected ? '#222' : '#666')};
`;

export const ItemLine = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;

  label {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  select {
    max-width: 10rem;
  }
`;

export const DragHandle = styled.button`
  border: none;
  background: none;
  padding: 0 0.25rem;
  cursor: grab;
  touch-action: none;
  color: #888;
`;
