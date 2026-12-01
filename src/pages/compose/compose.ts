import type { Cv, CvSection, EntryKind } from 'core/model';

const clamp = (value: number, max: number): number => Math.min(Math.max(value, 0), max);

/** Moves list[from] to `to` (clamped); returns undefined when `from` is out of range. */
function move<T>(list: T[], from: number, to: number): T[] | undefined {
  if (from < 0 || from >= list.length) return undefined;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(clamp(to, next.length), 0, moved);
  return next;
}

/** Adds the entry at the end of its kind's section, or removes it when already selected. */
export function toggleItem(cv: Cv, kind: EntryKind, entryId: string, defaultVariantId: string): Cv {
  const index = cv.sections.findIndex((s) => s.kind === kind);
  if (index === -1) {
    return { ...cv, sections: [...cv.sections, { kind, items: [{ entryId, variantId: defaultVariantId }] }] };
  }
  const section = cv.sections[index];
  const selected = section.items.some((i) => i.entryId === entryId);
  const items = selected
    ? section.items.filter((i) => i.entryId !== entryId)
    : [...section.items, { entryId, variantId: defaultVariantId }];
  return { ...cv, sections: cv.sections.map((s, i) => (i === index ? { ...s, items } : s)) };
}

/** Reorders an item inside the section of `kind`. */
export function moveItem(cv: Cv, kind: EntryKind, from: number, to: number): Cv {
  const index = cv.sections.findIndex((s) => s.kind === kind);
  if (index === -1) return cv;
  const items = move(cv.sections[index].items, from, to);
  if (!items) return cv;
  return { ...cv, sections: cv.sections.map((s, i): CvSection => (i === index ? { ...s, items } : s)) };
}

/** Reorders the CV sections. */
export function moveSection(cv: Cv, from: number, to: number): Cv {
  const sections = move(cv.sections, from, to);
  return sections ? { ...cv, sections } : cv;
}

/** Selects another variant for the item showing `entryId`. */
export function setVariant(cv: Cv, entryId: string, variantId: string): Cv {
  return {
    ...cv,
    sections: cv.sections.map((s) => ({
      ...s,
      items: s.items.map((i) => (i.entryId === entryId ? { ...i, variantId } : i)),
    })),
  };
}
