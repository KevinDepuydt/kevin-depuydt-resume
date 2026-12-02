import type { EntryKind, TextFields } from 'core/model';

const isEmpty = (value: string | string[] | undefined): boolean =>
  value === undefined || (Array.isArray(value) ? value.every((v) => v.trim() === '') : value.trim() === '');

/**
 * Text fields of an entry that the templates actually print. An experience shows its `description`
 * when it has one, otherwise its `context` and `details`. Rendering and ATS scoring both go through here.
 */
export function visibleTextFields(kind: EntryKind, text: TextFields): TextFields {
  if (kind !== 'experience') return text;
  const { description, context, details, ...rest } = text;
  if (!isEmpty(description)) return { ...rest, description: description! };
  const visible: TextFields = { ...rest };
  if (context !== undefined) visible.context = context;
  if (details !== undefined) visible.details = details;
  return visible;
}
