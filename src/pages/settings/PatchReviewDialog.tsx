import { useMemo, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Lang, Library, Variant } from 'core/model';
import type { CvPatch } from 'core/patch';
import { entryLabel } from 'pages/compose/SectionPanel';

interface Props {
  patch: CvPatch;
  library: Library;
  staleVariants: string[];
  applying: boolean;
  onApply: () => void;
  onCancel: () => void;
  /** Shown as an alert above the footer (validation or apply failure). */
  error?: string;
  /** Disables « Appliquer » (e.g. the patch no longer validates). */
  applyDisabled?: boolean;
  /** Extra footer buttons, before « Annuler ». */
  actions?: ReactNode;
}

/** Text of a variant in `lang`, with string[] fields flattened to lines. */
function variantLines(variant: Variant, lang: Lang): string[] {
  return Object.values(variant.content[lang] ?? {}).flatMap((value) => (Array.isArray(value) ? value : [value]));
}

function VariantBlock({ variant, lang }: { variant: Variant; lang: Lang }) {
  return (
    <li className="rounded-md border p-2 text-sm">
      <p className="font-medium">{variant.name}</p>
      {variantLines(variant, lang)
        .filter(Boolean)
        .map((line, i) => (
          <p key={i} className="text-muted-foreground">
            {line}
          </p>
        ))}
    </li>
  );
}

/** Lets the user review what a patch adds before merging it. */
export default function PatchReviewDialog({ patch, library, staleVariants, applying, onApply, onCancel, error, applyDisabled, actions }: Props) {
  const lang: Lang = patch.cvs[0]?.lang ?? 'fr';
  const groups = useMemo(() => {
    const byEntry = new Map<string, Variant[]>();
    for (const { entryId, variant } of patch.entryVariants) {
      byEntry.set(entryId, [...(byEntry.get(entryId) ?? []), variant]);
    }
    return [...byEntry].map(([entryId, variants]) => {
      const entry = library.entries.find((e) => e.id === entryId);
      const label = entry ? entryLabel(entry, undefined, lang) || entry.facts.company || entry.id : entryId;
      return { entryId, label, variants };
    });
  }, [patch, library, lang]);

  const staleLabels = staleVariants.map((key) => {
    const [ownerId, variantId] = key.split('/');
    if (ownerId === 'headline') {
      const v = library.profile.headlines.find((h) => h.id === variantId);
      return `Accroche ${v?.name ?? variantId}`;
    }
    const entry = library.entries.find((e) => e.id === ownerId);
    const variant = entry?.variants.find((v) => v.id === variantId);
    const entryName = entry ? entryLabel(entry, variantId, lang) || ownerId : ownerId;
    return `${entryName} (${variant?.name ?? variantId})`;
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Revue du patch</DialogTitle>
          <DialogDescription>{patch.note}</DialogDescription>
        </DialogHeader>
        {staleLabels.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm text-amber-700">
            {staleLabels.map((label) => (
              <li key={label} className="flex items-start gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                {label} : modifiée depuis l'export, le score de l'agent ne la reflète plus
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-4">
          {patch.headlineVariants.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Accroches</h3>
              <ul className="flex flex-col gap-2">
                {patch.headlineVariants.map((v) => (
                  <VariantBlock key={v.id} variant={v} lang={lang} />
                ))}
              </ul>
            </section>
          )}
          {groups.map((group) => (
            <section key={group.entryId} className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{group.label}</h3>
              <ul className="flex flex-col gap-2">
                {group.variants.map((v) => (
                  <VariantBlock key={v.id} variant={v} lang={lang} />
                ))}
              </ul>
            </section>
          ))}
          {patch.cvs.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">CV</h3>
              <ul className="text-sm">
                {patch.cvs.map((cv) => (
                  <li key={cv.id}>{cv.name}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          {actions}
          <Button type="button" variant="outline" onClick={onCancel}>
            Annuler
          </Button>
          <Button type="button" disabled={applying || applyDisabled} onClick={onApply}>
            Appliquer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
