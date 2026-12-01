import { useEffect, useState, type RefObject } from 'react';

/** Height of one A4 page (297mm) in CSS pixels. */
export const A4_PAGE_HEIGHT_PX = (297 * 96) / 25.4;

/** True when the content of the referenced element is taller than one A4 page. */
export default function usePageOverflow(ref: RefObject<HTMLElement | null>): boolean {
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    const measure = () => setOverflows(element.scrollHeight > A4_PAGE_HEIGHT_PX);
    measure();

    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  });

  return overflows;
}
