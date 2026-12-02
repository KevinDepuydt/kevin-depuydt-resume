import { useState } from 'react';
import { newId } from 'core/ids';
import type { Entry, Variant } from 'core/model';
import { deleteEntry, deleteVariant, updateEntry } from 'db/repository';
import DraftField from 'pages/library/DraftField';
import { ENTRY_FIELDS, hasMissingTranslation } from 'pages/library/fields';
import { Panel } from 'pages/library/library.styled';
import VariantBar from 'pages/library/VariantBar';
import VariantEditor from 'pages/library/VariantEditor';

interface EntryEditorProps {
  entry: Entry;
  onDeleted?: () => void;
}

export default function EntryEditor({ entry, onDeleted }: EntryEditorProps) {
  const [selectedId, setSelectedId] = useState(entry.variants[0].id);
  const fields = ENTRY_FIELDS[entry.kind];
  const current = entry.variants.find((v) => v.id === selectedId) ?? entry.variants[0];

  const update = (fn: (current: Entry) => Entry) => updateEntry(entry.id, fn);

  const addVariant = async (variant: Variant) => {
    await update((current) => ({ ...current, variants: [...current.variants, variant] }));
    setSelectedId(variant.id);
  };

  const handleDelete = async () => {
    if (!window.confirm(`Supprimer la variante « ${current.name} » ?`)) return;
    await deleteVariant(entry.id, current.id);
    setSelectedId(entry.variants.find((v) => v.id !== current.id)!.id);
  };

  const handleDeleteEntry = async () => {
    if (!window.confirm('Supprimer cette entrée et toutes ses variantes ?')) return;
    await deleteEntry(entry.id);
    onDeleted?.();
  };

  return (
    <Panel>
      {fields.facts.map((fact) => (
        <DraftField
          key={fact.key}
          label={fact.label}
          value={entry.facts[fact.key] ?? ''}
          onCommit={(value) => update((current) => ({ ...current, facts: { ...current.facts, [fact.key]: value } }))}
        />
      ))}
      <VariantBar
        variants={entry.variants}
        selectedId={current.id}
        isMissingTranslation={(v) => hasMissingTranslation(v.content, fields.text)}
        onSelect={setSelectedId}
        onAdd={() => addVariant({ id: newId(), name: 'nouvelle variante', content: { fr: {}, en: {} } })}
        onDuplicate={() =>
          addVariant({
            id: newId(),
            name: `${current.name} (copie)`,
            content: structuredClone(current.content),
          })
        }
        onRename={(name) =>
          update((stored) => ({
            ...stored,
            variants: stored.variants.map((v) => (v.id === current.id ? { ...v, name } : v)),
          }))
        }
        onDelete={handleDelete}
      />
      <VariantEditor entry={entry} variantId={current.id} onChange={update} />
      <div>
        <button type="button" onClick={handleDeleteEntry}>
          Supprimer l'entrée
        </button>
      </div>
    </Panel>
  );
}
