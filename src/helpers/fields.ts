import type { ResolvedItem } from 'core/resolve';

/** Reads a text field of a resolved item as a single string. */
export function textField(item: ResolvedItem, field: string): string {
  const value = item.text[field];
  return Array.isArray(value) ? value.join('\n') : (value ?? '');
}

/** Reads a text field of a resolved item as a list of strings. */
export function listField(item: ResolvedItem, field: string): string[] {
  const value = item.text[field];
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}
