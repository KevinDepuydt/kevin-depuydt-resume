import type { Cv, JobOffer, Lang, Library, TemplateId, ThemeId } from 'core/model';
import DraftField from 'pages/library/DraftField';
import { CheckboxField, SettingField, SettingsGrid } from 'pages/compose/compose.styled';
import { themes } from 'styling/theme';

const THEME_LABELS: Record<ThemeId, string> = { default: 'Défaut', axiome: 'Axiome' };
const TEMPLATE_LABELS: Record<TemplateId, string> = { 'two-columns': 'Deux colonnes', 'one-column': 'Une colonne' };
const NO_OFFER = '';

interface CvSettingsBarProps {
  cv: Cv;
  library: Library;
  offers: JobOffer[];
  /** Receives a mutator applied to the latest stored CV. */
  onChange: (fn: (cv: Cv) => Cv) => void;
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
    <SettingsGrid>
      <DraftField label="Nom" value={cv.name} onCommit={(name) => onChange((c) => ({ ...c, name }))} />
      <SettingField>
        Langue
        <select value={cv.lang} onChange={(e) => {
          const lang = e.target.value as Lang;
          onChange((c) => ({ ...c, lang }));
        }}>
          <option value="fr">FR</option>
          <option value="en">EN</option>
        </select>
      </SettingField>
      <SettingField>
        Thème
        <select value={cv.theme} onChange={(e) => {
          const theme = e.target.value as ThemeId;
          onChange((c) => ({ ...c, theme }));
        }}>
          {(Object.keys(themes) as ThemeId[]).map((id) => (
            <option key={id} value={id}>
              {THEME_LABELS[id]}
            </option>
          ))}
        </select>
      </SettingField>
      <SettingField>
        Gabarit
        <select value={cv.template} onChange={(e) => {
          const template = e.target.value as TemplateId;
          onChange((c) => ({ ...c, template }));
        }}>
          {(Object.keys(TEMPLATE_LABELS) as TemplateId[]).map((id) => (
            <option key={id} value={id}>
              {TEMPLATE_LABELS[id]}
            </option>
          ))}
        </select>
      </SettingField>
      <SettingField>
        Accroche
        <select value={cv.headlineVariantId} onChange={(e) => {
          const headlineVariantId = e.target.value;
          onChange((c) => ({ ...c, headlineVariantId }));
        }}>
          {library.profile.headlines.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </SettingField>
      <SettingField>
        Offre liée
        <select value={cv.offerId ?? NO_OFFER} onChange={(e) => setOffer(e.target.value)}>
          <option value={NO_OFFER}>Aucune</option>
          {offers.map((o) => (
            <option key={o.id} value={o.id}>
              {o.title}
            </option>
          ))}
        </select>
      </SettingField>
      <CheckboxField>
        <input
          type="checkbox"
          checked={cv.showPhoto}
          onChange={(e) => {
            const showPhoto = e.target.checked;
            onChange((c) => ({ ...c, showPhoto }));
          }}
        />
        Photo
      </CheckboxField>
    </SettingsGrid>
  );
}
