import type { Lang, Localized, TextFields } from 'core/model';
import DraftField from 'pages/library/DraftField';
import { LANGS, type TextFieldDef } from 'pages/library/fields';
import { Column, Columns } from 'pages/library/library.styled';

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

/** FR and EN columns for a set of text fields. */
export default function LocalizedFields({ fields, content, onChange }: LocalizedFieldsProps) {
  const update = (lang: Lang, field: TextFieldDef, text: string) => {
    const value = fromDisplay(field, text);
    onChange((current) => ({ ...current, [lang]: { ...current[lang], [field.key]: value } }));
  };

  return (
    <Columns>
      {LANGS.map((lang) => (
        <Column key={lang}>
          <legend>{lang === 'fr' ? 'Français' : 'English'}</legend>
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
        </Column>
      ))}
    </Columns>
  );
}
