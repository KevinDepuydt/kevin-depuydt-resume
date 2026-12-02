import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedCv } from 'core/resolve';
import CvDocument from 'templates/CvDocument';
import { A4_PAGE_HEIGHT_PX } from 'templates/usePageOverflow';

const cv = (title: string): ResolvedCv => ({
  lang: 'fr',
  theme: 'default',
  template: 'one-column',
  showPhoto: false,
  name: 'N',
  contact: { email: '', phone: '', linkedin: '', github: '' },
  headline: { title, introduction: '' },
  sections: [],
  warnings: [],
});

let height = 0;
const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');

afterEach(() => {
  if (original) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', original);
});

describe('usePageOverflow', () => {
  it('re-measures when the content changes', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => height });
    const onOverflowChange = vi.fn();
    height = 100;
    const { rerender } = render(<CvDocument cv={cv('a')} onOverflowChange={onOverflowChange} />);
    expect(onOverflowChange).toHaveBeenLastCalledWith(false);

    height = A4_PAGE_HEIGHT_PX + 50;
    rerender(<CvDocument cv={cv('b')} onOverflowChange={onOverflowChange} />);
    await waitFor(() => expect(onOverflowChange).toHaveBeenLastCalledWith(true));
  });
});
