import { useState } from 'react';
import { User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import PageHeader from 'components/page/PageHeader';
import { newId } from 'core/ids';
import type { EntryKind } from 'core/model';
import { useLibrary } from 'db/hooks';
import { saveEntry } from 'db/repository';
import EntryEditor from 'pages/library/EntryEditor';
import EntryList from 'pages/library/EntryList';
import { KIND_TABS } from 'pages/library/fields';
import ProfileForm from 'pages/library/ProfileForm';

type TabId = EntryKind | 'profile';

export default function LibraryPage() {
  const library = useLibrary();
  const [tab, setTab] = useState<TabId>('profile');
  const [selected, setSelected] = useState<Record<string, string>>({});

  if (!library) return <p>Chargement…</p>;

  const addEntry = async (kind: EntryKind) => {
    const id = newId();
    await saveEntry({
      id,
      kind,
      facts: {},
      variants: [{ id: newId(), name: 'par défaut', content: { fr: {}, en: {} } }],
    });
    setSelected((s) => ({ ...s, [kind]: id }));
  };

  return (
    <div>
      <PageHeader title="Bibliothèque" />
      <Tabs value={tab} onValueChange={(value) => setTab(value as TabId)} className="gap-4">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="profile" aria-label="Profil">
            <User />
            Profil
          </TabsTrigger>
          {KIND_TABS.map(({ kind, label, icon: Icon }) => (
            <TabsTrigger key={kind} value={kind} aria-label={label}>
              <Icon />
              {label}
              <Badge variant="secondary" className="px-1.5">
                {library.entries.filter((e) => e.kind === kind).length}
              </Badge>
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="profile">
          <ProfileForm profile={library.profile} />
        </TabsContent>
        {KIND_TABS.map(({ kind }) => {
          const entries = library.entries.filter((e) => e.kind === kind);
          const entry = entries.find((e) => e.id === selected[kind]) ?? entries[0];
          return (
            <TabsContent key={kind} value={kind} className="grid grid-cols-[300px_1fr] items-start gap-4">
              <EntryList
                entries={entries}
                selectedId={entry?.id}
                onSelect={(id) => setSelected((s) => ({ ...s, [kind]: id }))}
                onAdd={() => addEntry(kind)}
              />
              {entry && <EntryEditor key={entry.id} entry={entry} />}
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
}
