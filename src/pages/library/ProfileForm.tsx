import { useEffect, useState } from 'react';
import { newId } from 'core/ids';
import type { Contact, Profile, Variant } from 'core/model';
import { saveProfile } from 'db/repository';
import DraftField from 'pages/library/DraftField';
import { HEADLINE_FIELDS, hasMissingTranslation } from 'pages/library/fields';
import LocalizedFields from 'pages/library/LocalizedFields';
import { Panel, Photo } from 'pages/library/library.styled';
import VariantBar from 'pages/library/VariantBar';

const CONTACT_FIELDS: { key: keyof Contact; label: string }[] = [
  { key: 'email', label: 'E-mail' },
  { key: 'phone', label: 'Téléphone' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'github', label: 'GitHub' },
];

export default function ProfileForm({ profile }: { profile: Profile }) {
  const [selectedId, setSelectedId] = useState(profile.headlines[0]?.id ?? '');
  const [photoUrl, setPhotoUrl] = useState<string>();

  useEffect(() => {
    if (!profile.photo || typeof URL.createObjectURL !== 'function') {
      setPhotoUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(profile.photo);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL?.(url);
  }, [profile.photo]);

  const headlines = profile.headlines;
  const current = headlines.find((v) => v.id === selectedId) ?? headlines[0];
  const setHeadlines = (next: Variant[]) => saveProfile({ ...profile, headlines: next });
  const addHeadline = async (variant: Variant) => {
    await setHeadlines([...headlines, variant]);
    setSelectedId(variant.id);
  };

  return (
    <Panel>
      <DraftField label="Nom" value={profile.name} onCommit={(name) => saveProfile({ ...profile, name })} />
      {CONTACT_FIELDS.map(({ key, label }) => (
        <DraftField
          key={key}
          label={label}
          value={profile.contact[key]}
          onCommit={(value) => saveProfile({ ...profile, contact: { ...profile.contact, [key]: value } })}
        />
      ))}
      <div>
        {photoUrl && <Photo src={photoUrl} alt="Photo de profil" />}
        <label>
          Photo
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) saveProfile({ ...profile, photo: file });
            }}
          />
        </label>
      </div>
      <h2>Accroches</h2>
      {current && (
        <>
          <VariantBar
            variants={headlines}
            selectedId={current.id}
            isMissingTranslation={(v) => hasMissingTranslation(v.content, HEADLINE_FIELDS)}
            onSelect={setSelectedId}
            onAdd={() => addHeadline({ id: newId(), name: 'nouvelle accroche', content: { fr: {}, en: {} } })}
            onDuplicate={() =>
              addHeadline({ id: newId(), name: `${current.name} (copie)`, content: structuredClone(current.content) })
            }
            onRename={(name) => setHeadlines(headlines.map((v) => (v.id === current.id ? { ...v, name } : v)))}
            onDelete={() => {
              if (!window.confirm(`Supprimer l'accroche « ${current.name} » ?`)) return;
              const rest = headlines.filter((v) => v.id !== current.id);
              setHeadlines(rest);
              setSelectedId(rest[0].id);
            }}
          />
          <LocalizedFields
            fields={HEADLINE_FIELDS}
            content={current.content}
            onChange={(content) => setHeadlines(headlines.map((v) => (v.id === current.id ? { ...v, content } : v)))}
          />
        </>
      )}
    </Panel>
  );
}
