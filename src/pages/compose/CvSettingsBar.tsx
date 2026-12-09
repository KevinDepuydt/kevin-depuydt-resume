import type { Cv, JobOffer, Lang, Library, TemplateId, ThemeId } from 'core/model';
import ImproveButton from 'pages/assistant/ImproveButton';
import DraftField from 'pages/library/DraftField';
import { themes } from 'styling/theme';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';

const THEME_LABELS: Record<ThemeId, string> = { default: 'Défaut', axiome: 'Axiome' };
const TEMPLATE_LABELS: Record<TemplateId, string> = { 'two-columns': 'Deux colonnes', modern: 'Moderne (ATS)' };
const NO_OFFER = '';

/** DOM id of the « Offre liée » select, so the page can focus it. */
export const OFFER_SELECT_ID = 'cv-setting-offer';

interface CvSettingsBarProps {
  cv: Cv;
  library: Library;
  offers: JobOffer[];
  /** Receives a mutator applied to the latest stored CV. */
  onChange: (fn: (cv: Cv) => Cv) => void;
}

function SettingField({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

/** CV-level settings: name, language, theme, template, photo, headline and linked offer. */
export default function CvSettingsBar({ cv, library, offers, onChange }: CvSettingsBarProps) {
  const setOffer = (offerId: string) =>
    onChange((current) => {
      if (offerId !== NO_OFFER) return { ...current, offerId };
      const { offerId: _offerId, ...rest } = current;
      return rest;
    });

  return (
    <div className="grid grid-cols-2 gap-3 rounded-lg border bg-card p-3">
      <div className="col-span-2">
        <DraftField label="Nom" value={cv.name} onCommit={(name) => onChange((c) => ({ ...c, name }))} />
      </div>
      <SettingField id="cv-setting-lang" label="Langue">
        <NativeSelect
          id="cv-setting-lang"
          value={cv.lang}
          onChange={(e) => {
            const lang = e.target.value as Lang;
            onChange((c) => ({ ...c, lang }));
          }}
        >
          <option value="fr">FR</option>
          <option value="en">EN</option>
        </NativeSelect>
      </SettingField>
      <SettingField id="cv-setting-theme" label="Thème">
        <NativeSelect
          id="cv-setting-theme"
          value={cv.theme}
          onChange={(e) => {
            const theme = e.target.value as ThemeId;
            onChange((c) => ({ ...c, theme }));
          }}
        >
          {(Object.keys(themes) as ThemeId[]).map((id) => (
            <option key={id} value={id}>
              {THEME_LABELS[id]}
            </option>
          ))}
        </NativeSelect>
      </SettingField>
      <SettingField id="cv-setting-template" label="Gabarit">
        <NativeSelect
          id="cv-setting-template"
          value={cv.template}
          onChange={(e) => {
            const template = e.target.value as TemplateId;
            onChange((c) => ({ ...c, template }));
          }}
        >
          {(Object.keys(TEMPLATE_LABELS) as TemplateId[]).map((id) => (
            <option key={id} value={id}>
              {TEMPLATE_LABELS[id]}
            </option>
          ))}
        </NativeSelect>
      </SettingField>
      <SettingField id="cv-setting-headline" label="Accroche">
        <div className="flex items-center gap-1">
          <NativeSelect
            id="cv-setting-headline"
            value={cv.headlineVariantId}
            onChange={(e) => {
              const headlineVariantId = e.target.value;
              onChange((c) => ({ ...c, headlineVariantId }));
            }}
          >
            {library.profile.headlines.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </NativeSelect>
          <ImproveButton target="l'accroche" />
        </div>
      </SettingField>
      <div className="col-span-2">
        <SettingField id={OFFER_SELECT_ID} label="Offre liée">
          <NativeSelect id={OFFER_SELECT_ID} value={cv.offerId ?? NO_OFFER} onChange={(e) => setOffer(e.target.value)}>
            <option value={NO_OFFER}>Aucune</option>
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </NativeSelect>
        </SettingField>
      </div>
      <div className="col-span-2 flex items-center gap-2">
        <Checkbox
          id="cv-setting-photo"
          checked={cv.showPhoto}
          onCheckedChange={(checked) => {
            const showPhoto = checked === true;
            onChange((c) => ({ ...c, showPhoto }));
          }}
        />
        <Label htmlFor="cv-setting-photo">Photo</Label>
      </div>
    </div>
  );
}
