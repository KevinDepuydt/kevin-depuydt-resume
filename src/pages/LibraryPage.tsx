import { useState } from 'react';
import { newId } from 'core/ids';
import type { EntryKind } from 'core/model';
import { useLibrary } from 'db/hooks';
import { saveEntry } from 'db/repository';
import EntryEditor from 'pages/library/EntryEditor';
import EntryList from 'pages/library/EntryList';
import { KIND_TABS } from 'pages/library/fields';
import { Page, Split, Tab, Tabs } from 'pages/library/library.styled';
import ProfileForm from 'pages/library/ProfileForm';

type TabId = EntryKind | 'profile';

export default function LibraryPage() {
  const library = useLibrary();
  const [tab, setTab] = useState<TabId>('profile');
  const [selected, setSelected] = useState<Record<string, string>>({});

  if (!library) return <p>Chargement…</p>;

  const entries = tab === 'profile' ? [] : library.entries.filter((e) => e.kind === tab);
  const entry = entries.find((e) => e.id === selected[tab]) ?? entries[0];

  const addEntry = async () => {
    if (tab === 'profile') return;
    const id = newId();
    await saveEntry({
      id,
      kind: tab,
      facts: {},
      variants: [{ id: newId(), name: 'par défaut', content: { fr: {}, en: {} } }],
    });
    setSelected((s) => ({ ...s, [tab]: id }));
  };

  return (
    <Page>
      <h1>Bibliothèque</h1>
      <Tabs role="tablist">
        <Tab type="button" role="tab" aria-selected={tab === 'profile'} $active={tab === 'profile'} onClick={() => setTab('profile')}>
          Profil
        </Tab>
        {KIND_TABS.map(({ kind, label }) => (
          <Tab key={kind} type="button" role="tab" aria-selected={tab === kind} $active={tab === kind} onClick={() => setTab(kind)}>
            {label}
          </Tab>
        ))}
      </Tabs>
      {tab === 'profile' ? (
        <ProfileForm profile={library.profile} />
      ) : (
        <Split>
          <EntryList
            entries={entries}
            selectedId={entry?.id}
            onSelect={(id) => setSelected((s) => ({ ...s, [tab]: id }))}
            onAdd={addEntry}
          />
          {entry && <EntryEditor key={entry.id} entry={entry} />}
        </Split>
      )}
    </Page>
  );
}
