import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import useConfirm from 'components/confirm/useConfirm';
import { newId } from 'core/ids';
import type { Entry, Variant } from 'core/model';
import { deleteEntry, deleteVariant, updateEntry } from 'db/repository';
import DraftField from 'pages/library/DraftField';
import { DOSSIER_KINDS, DOSSIER_TEMPLATE, ENTRY_FIELDS, hasMissingTranslation } from 'pages/library/fields';
import VariantBar from 'pages/library/VariantBar';
import VariantEditor from 'pages/library/VariantEditor';

interface EntryEditorProps {
  entry: Entry;
  onDeleted?: () => void;
}

export default function EntryEditor({ entry, onDeleted }: EntryEditorProps) {
  const [confirm, confirmDialog] = useConfirm();
  const [selectedId, setSelectedId] = useState(entry.variants[0].id);
  const fields = ENTRY_FIELDS[entry.kind];
  const current = entry.variants.find((v) => v.id === selectedId) ?? entry.variants[0];

  const update = (fn: (current: Entry) => Entry) => updateEntry(entry.id, fn);

  const addVariant = async (variant: Variant) => {
    await update((current) => ({ ...current, variants: [...current.variants, variant] }));
    setSelectedId(variant.id);
  };

  const handleDelete = async () => {
    if (!(await confirm({ title: `Supprimer la variante « ${current.name} » ?`, confirmLabel: 'Supprimer', destructive: true }))) return;
    await deleteVariant(entry.id, current.id);
    setSelectedId(entry.variants.find((v) => v.id !== current.id)!.id);
  };

  const handleDeleteEntry = async () => {
    if (!(await confirm({ title: 'Supprimer cette entrée et toutes ses variantes ?', confirmLabel: 'Supprimer', destructive: true }))) return;
    await deleteEntry(entry.id);
    onDeleted?.();
  };

  return (
    <Card className="py-5">
      <CardContent className="flex flex-col gap-5 px-5">
      {fields.facts.map((fact) => (
        <DraftField
          key={fact.key}
          label={fact.label}
          value={entry.facts[fact.key] ?? ''}
          onCommit={(value) => update((current) => ({ ...current, facts: { ...current.facts, [fact.key]: value } }))}
        />
      ))}
      {DOSSIER_KINDS.includes(entry.kind) && (
        <DraftField
          label="Dossier (non imprimé)"
          placeholder={DOSSIER_TEMPLATE}
          multiline
          rows={12}
          value={entry.dossier ?? ''}
          onCommit={(value) => update((current) => ({ ...current, dossier: value }))}
        />
      )}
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
        <Button type="button" variant="outline" onClick={handleDeleteEntry}>
          <Trash2 />
          Supprimer l'entrée
        </Button>
      </div>
      </CardContent>
      {confirmDialog}
    </Card>
  );
}
