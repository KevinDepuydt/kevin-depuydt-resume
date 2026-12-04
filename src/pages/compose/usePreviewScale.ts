import { RefObject, useLayoutEffect, useState } from 'react';

const INITIAL_SCALE = 0.75;

/** Scale (at most 1) that fits a page of `pageWidthPx` in the element's width; 0.75 until first measured. */
export default function usePreviewScale(ref: RefObject<HTMLElement | null>, pageWidthPx: number): number {
  const [scale, setScale] = useState(INITIAL_SCALE);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const width = element.clientWidth;
      if (width > 0) setScale(Math.min(1, width / pageWidthPx));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, pageWidthPx]);

  return scale;
}
