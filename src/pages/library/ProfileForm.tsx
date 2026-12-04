import { useEffect, useRef, useState } from 'react';
import { ImageUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import useConfirm from 'components/confirm/useConfirm';
import { newId } from 'core/ids';
import type { Contact, Profile, Variant } from 'core/model';
import { updateProfile } from 'db/repository';
import DraftField from 'pages/library/DraftField';
import { HEADLINE_FIELDS, hasMissingTranslation } from 'pages/library/fields';
import LocalizedFields from 'pages/library/LocalizedFields';
import VariantBar from 'pages/library/VariantBar';

const CONTACT_FIELDS: { key: keyof Contact; label: string }[] = [
  { key: 'email', label: 'E-mail' },
  { key: 'phone', label: 'Téléphone' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'github', label: 'GitHub' },
];

export default function ProfileForm({ profile }: { profile: Profile }) {
  const [selectedId, setSelectedId] = useState(profile.headlines[0]?.id ?? '');
  const [confirm, confirmDialog] = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);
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
  const updateHeadlines = (fn: (headlines: Variant[]) => Variant[]) =>
    updateProfile((p) => ({ ...p, headlines: fn(p.headlines) }));
  const addHeadline = async (variant: Variant) => {
    await updateHeadlines((list) => [...list, variant]);
    setSelectedId(variant.id);
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Informations</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <DraftField label="Nom" value={profile.name} onCommit={(name) => updateProfile((p) => ({ ...p, name }))} />
            {CONTACT_FIELDS.map(({ key, label }) => (
              <DraftField
                key={key}
                label={label}
                value={profile.contact[key]}
                onCommit={(value) => updateProfile((p) => ({ ...p, contact: { ...p.contact, [key]: value } }))}
              />
            ))}
          </div>
          <div className="flex items-center gap-4">
            {photoUrl && <img src={photoUrl} alt="Photo de profil" className="size-20 rounded-full object-cover" />}
            <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
              <ImageUp />
              Changer la photo
            </Button>
            <input
              ref={fileInput}
              type="file"
              hidden
              aria-label="Photo"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) updateProfile((p) => ({ ...p, photo: file }));
              }}
            />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Accroches</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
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
                onRename={(name) => updateHeadlines((list) => list.map((v) => (v.id === current.id ? { ...v, name } : v)))}
                onDelete={async () => {
                  if (!(await confirm({ title: `Supprimer l'accroche « ${current.name} » ?`, confirmLabel: 'Supprimer', destructive: true }))) return;
                  const rest = headlines.filter((v) => v.id !== current.id);
                  updateHeadlines((list) => list.filter((v) => v.id !== current.id));
                  setSelectedId(rest[0].id);
                }}
              />
              <LocalizedFields
                fields={HEADLINE_FIELDS}
                content={current.content}
                onChange={(fn) =>
                  updateHeadlines((list) => list.map((v) => (v.id === current.id ? { ...v, content: fn(v.content) } : v)))
                }
              />
            </>
          )}
        </CardContent>
      </Card>
      {confirmDialog}
    </div>
  );
}
