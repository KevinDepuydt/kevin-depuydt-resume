import type { Lang, Localized, TextFields } from 'core/model';
import DraftField from 'pages/library/DraftField';
import { LANGS, type TextFieldDef } from 'pages/library/fields';

interface LocalizedFieldsProps {
  fields: TextFieldDef[];
  content: Localized<TextFields>;
  /** Receives a mutator applied to the latest stored content. */
  onChange: (fn: (content: Localized<TextFields>) => Localized<TextFields>) => void;
}

function toDisplay(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join('\n') : (value ?? '');
}

function fromDisplay(field: TextFieldDef, text: string): string | string[] {
  if (!field.list) return text;
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** FR and EN fields; side by side only when the container is wide enough (it also lives in the narrow compose column). */
export default function LocalizedFields({ fields, content, onChange }: LocalizedFieldsProps) {
  const update = (lang: Lang, field: TextFieldDef, text: string) => {
    const value = fromDisplay(field, text);
    onChange((current) => ({ ...current, [lang]: { ...current[lang], [field.key]: value } }));
  };

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-4 @min-[640px]:grid-cols-2">
        {LANGS.map((lang) => (
          <div key={lang} role="group" aria-label={lang === 'fr' ? 'Français' : 'English'} className="flex flex-col gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {lang === 'fr' ? 'Français' : 'English'}
            </h3>
            {fields.map((field) => (
              <DraftField
                key={field.key}
                label={field.label}
                ariaLabel={`${field.label} ${lang.toUpperCase()}`}
                multiline={field.multiline || field.list}
                value={toDisplay(content[lang][field.key])}
                onCommit={(text) => update(lang, field, text)}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
