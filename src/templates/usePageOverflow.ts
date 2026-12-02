import { useEffect, useState, type RefObject } from 'react';

/** Height of one A4 page (297mm) in CSS pixels. */
export const A4_PAGE_HEIGHT_PX = (297 * 96) / 25.4;

/**
 * True when the content of the referenced element is taller than one A4 page.
 * `contentKey` must change whenever the rendered content (or the element itself) changes.
 */
export default function usePageOverflow(ref: RefObject<HTMLElement | null>, contentKey: unknown): boolean {
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    let active = true;
    const measure = () => {
      if (active) setOverflows(element.scrollHeight > A4_PAGE_HEIGHT_PX);
    };
    measure();
    // Web fonts change line heights once loaded.
    document.fonts?.ready.then(measure).catch(() => undefined);

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(element);
      // The two-column page has a fixed height: watch its inner content so growth is detected.
      for (const child of Array.from(element.children)) observer.observe(child);
    }
    return () => {
      active = false;
      observer?.disconnect();
    };
  }, [ref, contentKey]);

  return overflows;
}
