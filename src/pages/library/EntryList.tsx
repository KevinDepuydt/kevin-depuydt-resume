import type { Entry } from 'core/model';
import { ENTRY_FIELDS } from 'pages/library/fields';
import { List, ListButton } from 'pages/library/library.styled';

interface EntryListProps {
  entries: Entry[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
}

export function entryLabel(entry: Entry): string {
  const fact = ENTRY_FIELDS[entry.kind].facts.map((f) => entry.facts[f.key]).find((v) => v);
  if (fact) return fact;
  const content = entry.variants[0]?.content.fr ?? {};
  const text = ENTRY_FIELDS[entry.kind].text.map((f) => content[f.key]).find((v) => typeof v === 'string' && v);
  return typeof text === 'string' ? text : 'Sans titre';
}

export default function EntryList({ entries, selectedId, onSelect, onAdd }: EntryListProps) {
  return (
    <div>
      <button type="button" onClick={onAdd}>
        Ajouter une entrée
      </button>
      <List aria-label="Entrées">
        {entries.map((entry) => (
          <li key={entry.id}>
            <ListButton type="button" $active={entry.id === selectedId} onClick={() => onSelect(entry.id)}>
              {entryLabel(entry)}
            </ListButton>
          </li>
        ))}
      </List>
    </div>
  );
}
