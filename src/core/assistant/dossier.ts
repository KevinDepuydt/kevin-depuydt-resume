import type { DossierSection } from 'core/assistant/proposal';

const isSectionHeading = (line: string) => line.startsWith('## ');

/**
 * Appends `text` at the end of the `## <section>` part of a Markdown dossier, after its last
 * non-blank line. A missing section is added at the end, after a blank line. Never removes text.
 */
export function appendToDossier(dossier: string | undefined, section: DossierSection, text: string): string {
  const addition = text.replace(/\s+$/, '');
  const current = dossier ?? '';
  if (current.trim() === '') return `## ${section}\n${addition}\n`;

  const lines = current.split('\n');
  const heading = lines.findIndex((line) => isSectionHeading(line) && line.slice(3).trim() === section);
  if (heading === -1) return `${current.replace(/\s+$/, '')}\n\n## ${section}\n${addition}\n`;

  let end = lines.findIndex((line, i) => i > heading && isSectionHeading(line));
  if (end === -1) end = lines.length;
  let insertAt = heading + 1;
  for (let i = heading + 1; i < end; i++) {
    if (lines[i].trim() !== '') insertAt = i + 1;
  }
  lines.splice(insertAt, 0, addition);
  const result = lines.join('\n');
  return result.endsWith('\n') ? result : `${result}\n`;
}
