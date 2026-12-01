import type { Variant } from 'core/model';
import { Badge, List, ListButton, Row } from 'pages/library/library.styled';
import DraftField from 'pages/library/DraftField';

interface VariantBarProps {
  variants: Variant[];
  selectedId: string;
  isMissingTranslation: (variant: Variant) => boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onDuplicate: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
}

export default function VariantBar({
  variants,
  selectedId,
  isMissingTranslation,
  onSelect,
  onAdd,
  onDuplicate,
  onRename,
  onDelete,
}: VariantBarProps) {
  const selected = variants.find((v) => v.id === selectedId);
  return (
    <div>
      <List aria-label="Variantes">
        {variants.map((v) => (
          <li key={v.id}>
            <ListButton type="button" $active={v.id === selectedId} onClick={() => onSelect(v.id)}>
              {v.name}{' '}
              {isMissingTranslation(v) && <Badge>Traduction manquante</Badge>}
            </ListButton>
          </li>
        ))}
      </List>
      <Row>
        <button type="button" onClick={onAdd}>
          Ajouter une variante
        </button>
        <button type="button" onClick={onDuplicate}>
          Dupliquer la variante
        </button>
        <button type="button" disabled={variants.length <= 1} onClick={onDelete}>
          Supprimer la variante
        </button>
      </Row>
      {selected && (
        <DraftField label="Nom de la variante" value={selected.name} onCommit={onRename} />
      )}
    </div>
  );
}
