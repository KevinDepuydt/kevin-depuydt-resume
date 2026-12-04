import { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { Entry } from 'core/model';
import { ENTRY_FIELDS } from 'pages/library/fields';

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

const SECONDARY_KEY: Partial<Record<Entry['kind'], string>> = { experience: 'title', education: 'diploma' };

/** Muted second line of a list item (job title, diploma), empty when absent or equal to the label. */
export function entrySubtitle(entry: Entry): string {
  const key = SECONDARY_KEY[entry.kind];
  if (!key) return '';
  const content = entry.variants[0]?.content;
  const value = content?.fr[key] || content?.en[key];
  const text = typeof value === 'string' ? value.trim() : '';
  return text === entryLabel(entry) ? '' : text;
}

export default function EntryList({ entries, selectedId, onSelect, onAdd }: EntryListProps) {
  const [filter, setFilter] = useState('');
  const needle = filter.trim().toLowerCase();
  const shown = needle ? entries.filter((e) => `${entryLabel(e)} ${entrySubtitle(e)}`.toLowerCase().includes(needle)) : entries;

  return (
    <Card className="py-4">
      <CardContent className="flex flex-col gap-3 px-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            aria-label="Filtrer"
            placeholder="Filtrer"
            className="pl-8"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <ul aria-label="Entrées" className="flex flex-col gap-1">
          {shown.map((entry) => {
            const subtitle = entrySubtitle(entry);
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  aria-current={entry.id === selectedId ? 'true' : undefined}
                  onClick={() => onSelect(entry.id)}
                  className={cn(
                    'w-full truncate rounded-md px-3 py-2 text-left text-sm hover:bg-accent',
                    entry.id === selectedId && 'bg-accent font-medium',
                  )}
                >
                  <span className="block truncate">{entryLabel(entry)}</span>
                  {subtitle && <span className="block truncate text-xs font-normal text-muted-foreground">{subtitle}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <Button type="button" variant="outline" onClick={onAdd}>
          <Plus />
          Ajouter une entrée
        </Button>
      </CardContent>
    </Card>
  );
}
