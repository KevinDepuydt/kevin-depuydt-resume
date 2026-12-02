import type { Entry } from 'core/model';
import { ENTRY_FIELDS } from 'pages/library/fields';
import LocalizedFields from 'pages/library/LocalizedFields';

interface VariantEditorProps {
  entry: Entry;
  variantId: string;
  /** Receives a mutator applied to the latest stored entry. */
  onChange: (fn: (entry: Entry) => Entry) => void;
}

/** Edits the FR and EN text of one variant; reports the updated entry on blur. */
export default function VariantEditor({ entry, variantId, onChange }: VariantEditorProps) {
  const variant = entry.variants.find((v) => v.id === variantId);
  if (!variant) return null;

  return (
    <LocalizedFields
      fields={ENTRY_FIELDS[entry.kind].text}
      content={variant.content}
      onChange={(fn) =>
        onChange((current) => ({
          ...current,
          variants: current.variants.map((v) => (v.id === variantId ? { ...v, content: fn(v.content) } : v)),
        }))
      }
    />
  );
}
