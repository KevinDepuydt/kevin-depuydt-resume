import { ChevronDown, ChevronRight, ChevronUp, GripVertical, Pencil } from 'lucide-react';
import { useId, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import type { Cv, CvItem, Entry, EntryKind, Lang } from 'core/model';
import { updateEntry } from 'db/repository';
import { moveItem, setVariant, toggleItem } from 'pages/compose/compose';
import IconAction from 'components/page/IconAction';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { NativeSelect } from '@/components/ui/native-select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import ImproveButton from 'pages/assistant/ImproveButton';
import VariantEditor from 'pages/library/VariantEditor';

/** Display label of an entry, read from the given variant in `lang` with fallback to the other language. */
export function entryLabel(entry: Entry, variantId: string | undefined, lang: Lang): string {
  const variant = entry.variants.find((v) => v.id === variantId) ?? entry.variants[0];
  const other: Lang = lang === 'fr' ? 'en' : 'fr';
  const text = (key: string): string => {
    const pick = (l: Lang) => {
      const value = variant?.content[l]?.[key];
      return Array.isArray(value) ? value.join(', ') : (value ?? '');
    };
    return pick(lang) || pick(other);
  };
  switch (entry.kind) {
    case 'experience':
      return [text('title'), entry.facts.company].filter(Boolean).join(' - ');
    case 'education':
      return text('diploma');
    case 'reference':
      return entry.facts.name ?? '';
    default:
      return text('label');
  }
}

interface EntryRowProps {
  entry: Entry;
  item?: CvItem;
  lang: Lang;
  onToggle: () => void;
  onVariant: (variantId: string) => void;
  dragHandle?: ReactNode;
  rowProps?: HTMLAttributes<HTMLLIElement> & { ref?: (node: HTMLElement | null) => void };
}

function EntryRow({ entry, item, lang, onToggle, onVariant, dragHandle, rowProps }: EntryRowProps) {
  const [editing, setEditing] = useState(false);
  const label = entryLabel(entry, item?.variantId, lang) || 'Sans titre';
  const variantId = item?.variantId ?? entry.variants[0]?.id;

  const checkboxId = useId();

  return (
    <li {...rowProps} className={cn('rounded-md', !item && 'text-muted-foreground')}>
      <div className="flex items-center gap-1.5 py-1">
        {dragHandle}
        <Checkbox id={checkboxId} checked={!!item} onCheckedChange={onToggle} />
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <label htmlFor={checkboxId} className="min-w-0 flex-1 cursor-pointer truncate text-sm">
                {label}
              </label>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        {item && entry.variants.length > 1 && (
          <div className="w-[120px] shrink-0">
            <NativeSelect
              aria-label={`Variante de ${label}`}
              className="h-7 pl-2 text-xs md:text-xs"
              value={item.variantId}
              onChange={(e) => onVariant(e.target.value)}
            >
              {entry.variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        {item && <ImproveButton target={`« ${label} »`} />}
        <IconAction
          label={`Modifier le texte de ${label}`}
          icon={Pencil}
          aria-expanded={editing}
          onClick={() => setEditing((e) => !e)}
        />
      </div>
      {editing && variantId && (
        <div className="mb-1 rounded-md bg-muted/50 p-2">
          <VariantEditor entry={entry} variantId={variantId} onChange={(fn) => updateEntry(entry.id, fn)} />
        </div>
      )}
    </li>
  );
}

function SortableEntryRow(props: Omit<EntryRowProps, 'dragHandle' | 'rowProps'>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.entry.id });
  const style: CSSProperties = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    transition,
    zIndex: isDragging ? 1 : undefined,
    position: 'relative',
  };
  return (
    <EntryRow
      {...props}
      rowProps={{ ref: setNodeRef, style }}
      dragHandle={
        <button
          type="button"
          aria-label="Déplacer"
          className="cursor-grab touch-none text-muted-foreground"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
      }
    />
  );
}

interface SectionPanelProps {
  cv: Cv;
  kind: EntryKind;
  title: string;
  entries: Entry[];
  /** Receives a mutator applied to the latest stored CV. */
  onChange: (fn: (cv: Cv) => Cv) => void;
  /** Section ▲/▼ buttons are shown only for kinds present in the CV; a missing handler disables the button. */
  showMoveButtons: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

/** One collapsible section: the CV's selected entries (sortable) then the other library entries of that kind. */
export default function SectionPanel({ cv, kind, title, entries, onChange, showMoveButtons, onMoveUp, onMoveDown }: SectionPanelProps) {
  const [open, setOpen] = useState(true);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const items = cv.sections.find((s) => s.kind === kind)?.items ?? [];
  const byId = new Map(entries.map((e) => [e.id, e]));
  const selected = items.flatMap((item) => {
    const entry = byId.get(item.entryId);
    return entry ? [{ entry, item }] : [];
  });
  const unselected = entries.filter((e) => !items.some((i) => i.entryId === e.id));

  const toggle = (entry: Entry) => onChange((c) => toggleItem(c, kind, entry.id, entry.variants[0]?.id ?? ''));
  const changeVariant = (entry: Entry, variantId: string) => onChange((c) => setVariant(c, entry.id, variantId));

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onChange((c) => {
      const current = c.sections.find((s) => s.kind === kind)?.items ?? [];
      const from = current.findIndex((i) => i.entryId === active.id);
      const to = current.findIndex((i) => i.entryId === over.id);
      return moveItem(c, kind, from, to);
    });
  };

  const headingId = `section-${kind}`;

  return (
    <Collapsible open={open} onOpenChange={setOpen} asChild>
      <section aria-labelledby={headingId} className="rounded-lg border bg-card">
        <div className="flex items-center gap-1 pr-1">
          <h2 id={headingId} className="min-w-0 flex-1">
            <CollapsibleTrigger className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold">
              <ChevronRight className={cn('size-4 shrink-0 transition-transform', open && 'rotate-90')} />
              <span className="truncate">{title}</span>
              <Badge variant="secondary">{`${selected.length}/${entries.length}`}</Badge>
            </CollapsibleTrigger>
          </h2>
          {showMoveButtons && (
            <>
              <IconAction label={`Monter la section ${title}`} icon={ChevronUp} disabled={!onMoveUp} onClick={onMoveUp} />
              <IconAction label={`Descendre la section ${title}`} icon={ChevronDown} disabled={!onMoveDown} onClick={onMoveDown} />
            </>
          )}
        </div>
        <CollapsibleContent>
          <ul className="px-3 pb-2">
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={selected.map(({ entry }) => entry.id)} strategy={verticalListSortingStrategy}>
                {selected.map(({ entry, item }) => (
                  <SortableEntryRow
                    key={entry.id}
                    entry={entry}
                    item={item}
                    lang={cv.lang}
                    onToggle={() => toggle(entry)}
                    onVariant={(variantId) => changeVariant(entry, variantId)}
                  />
                ))}
              </SortableContext>
            </DndContext>
            {unselected.map((entry) => (
              <EntryRow
                key={entry.id}
                entry={entry}
                lang={cv.lang}
                onToggle={() => toggle(entry)}
                onVariant={(variantId) => changeVariant(entry, variantId)}
              />
            ))}
          </ul>
        </CollapsibleContent>
      </section>
    </Collapsible>
  );
}
