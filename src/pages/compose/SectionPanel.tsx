import { useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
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
import {
  DragHandle,
  ItemLine,
  ItemList,
  ItemRow,
  Panel,
  PanelHeader,
  ToggleButton,
} from 'pages/compose/compose.styled';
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
      return [text('title'), entry.facts.company].filter(Boolean).join(' — ');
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

  return (
    <ItemRow $selected={!!item} {...rowProps}>
      <ItemLine>
        {dragHandle}
        <label>
          <input type="checkbox" checked={!!item} onChange={onToggle} />
          {label}
        </label>
        {item && entry.variants.length > 1 && (
          <select aria-label={`Variante de ${label}`} value={item.variantId} onChange={(e) => onVariant(e.target.value)}>
            {entry.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        )}
        <button type="button" aria-expanded={editing} onClick={() => setEditing((e) => !e)}>
          Modifier le texte
        </button>
      </ItemLine>
      {editing && variantId && <VariantEditor entry={entry} variantId={variantId} onChange={(fn) => updateEntry(entry.id, fn)} />}
    </ItemRow>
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
        <DragHandle type="button" aria-label="Déplacer" {...attributes} {...listeners}>
          ⠿
        </DragHandle>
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
    <Panel aria-labelledby={headingId}>
      <PanelHeader>
        <h2 id={headingId}>
          <ToggleButton type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? '▾' : '▸'} {title}
          </ToggleButton>
        </h2>
        {showMoveButtons && (
          <>
            <button type="button" aria-label={`Monter la section ${title}`} disabled={!onMoveUp} onClick={onMoveUp}>
              ▲
            </button>
            <button type="button" aria-label={`Descendre la section ${title}`} disabled={!onMoveDown} onClick={onMoveDown}>
              ▼
            </button>
          </>
        )}
      </PanelHeader>
      {open && (
        <ItemList>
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
        </ItemList>
      )}
    </Panel>
  );
}
