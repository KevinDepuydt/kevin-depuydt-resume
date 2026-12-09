import { Copy, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import IconAction from 'components/page/IconAction';
import type { Variant } from 'core/model';
import { useCvs } from 'db/hooks';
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
  const cvs = useCvs();
  /** Badge of a variant dedicated to one CV; nothing while the CVs are loading. */
  const cvLabel = (cvId: string) => {
    if (!cvs) return null;
    const cv = cvs.find((c) => c.id === cvId);
    return cv ? `CV : ${cv.name}` : 'CV supprimé';
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ul aria-label="Variantes" className="flex flex-wrap items-center gap-1.5">
          {variants.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                aria-pressed={v.id === selectedId}
                onClick={() => onSelect(v.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm hover:bg-accent',
                  v.id === selectedId && 'border-primary bg-accent font-medium',
                )}
              >
                {v.name}
                {v.cvId && cvLabel(v.cvId) && <Badge variant="secondary">{cvLabel(v.cvId)}</Badge>}
                {isMissingTranslation(v) && <Badge variant="outline">Traduction manquante</Badge>}
              </button>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex items-center">
          <IconAction label="Ajouter une variante" icon={Plus} onClick={onAdd} />
          <IconAction label="Dupliquer la variante" icon={Copy} onClick={onDuplicate} />
          <IconAction label="Supprimer la variante" icon={Trash2} disabled={variants.length <= 1} onClick={onDelete} />
        </div>
      </div>
      {selected && <DraftField label="Nom de la variante" value={selected.name} onCommit={onRename} />}
    </div>
  );
}
