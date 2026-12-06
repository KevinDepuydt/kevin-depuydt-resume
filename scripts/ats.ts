import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { parse } from 'core/exchange';
import { parsePatch, validatePatch, variantHash } from 'core/patch';
import type { Variant } from 'core/model';
import { cvPlainText, cvReport, listSummary, withPatch } from 'core/ats/cli';
import type { CliState } from 'core/ats/cli';

const USAGE = `Usage:
  npm run ats -- list <export>
  npm run ats -- text <export> --cv <id> [--patch <file>]
  npm run ats -- score <export> --cv <id> --offer <id> [--patch <file>]
  npm run ats -- hash <export> --entry <entryId|headline> --variant <id>`;

const need = (value: string | undefined, flag: string): string => {
  if (!value) throw new Error(`Option manquante : --${flag}\n${USAGE}`);
  return value;
};

const parseCli = () =>
  parseArgs({
    allowPositionals: true,
    options: {
      cv: { type: 'string' },
      offer: { type: 'string' },
      patch: { type: 'string' },
      entry: { type: 'string' },
      variant: { type: 'string' },
    },
  });

async function loadState(file: string | undefined, patchFile: string | undefined): Promise<CliState> {
  const state = await parse(readFileSync(need(file, 'export'), 'utf8'));
  if (!patchFile) return state;
  const patch = parsePatch(readFileSync(patchFile, 'utf8'));
  for (const id of validatePatch(patch, state).staleVariants) {
    console.error(`Avertissement : la variante ${id} a changé depuis la base du patch`);
  }
  return withPatch(state, patch);
}

const print = (data: unknown) => console.log(JSON.stringify(data, null, 2));

async function main(): Promise<void> {
  const { positionals, values } = parseCli();
  const [command, file] = positionals;
  const load = () => loadState(file, values.patch);
  switch (command) {
    case 'list':
      return print(listSummary(await load()));
    case 'text':
      return console.log(cvPlainText(await load(), need(values.cv, 'cv')));
    case 'score':
      return print(cvReport(await load(), need(values.cv, 'cv'), need(values.offer, 'offer'), new Date()));
    case 'hash': {
      const state = await load();
      const entryId = need(values.entry, 'entry');
      const variantId = need(values.variant, 'variant');
      const variants: Variant[] | undefined =
        entryId === 'headline'
          ? state.library.profile.headlines
          : state.library.entries.find((e) => e.id === entryId)?.variants;
      if (!variants) throw new Error(`Entrée introuvable : ${entryId}`);
      const variant = variants.find((v) => v.id === variantId);
      if (!variant) throw new Error(`Variante introuvable : ${variantId} (entrée ${entryId})`);
      return console.log(variantHash(variant));
    }
    default:
      throw new Error(USAGE);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
