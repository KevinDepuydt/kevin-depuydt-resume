import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import usePreviewScale from 'pages/compose/usePreviewScale';

let trigger: () => void = () => undefined;
let width = 0;

class FakeResizeObserver {
  constructor(callback: () => void) {
    trigger = callback;
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

function Probe() {
  const ref = useRef<HTMLDivElement>(null);
  const scale = usePreviewScale(ref, 800);
  return (
    <div ref={ref}>
      <output>{scale}</output>
    </div>
  );
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('usePreviewScale', () => {
  it('returns container width / page width, capped at 1', () => {
    width = 400;
    const { unmount } = render(<Probe />);
    expect(screen.getByRole('status')).toHaveTextContent('0.5');
    unmount();

    width = 1600;
    render(<Probe />);
    expect(screen.getByRole('status')).toHaveTextContent('1');
  });

  it('updates on resize', () => {
    width = 400;
    render(<Probe />);
    width = 200;
    act(() => trigger());
    expect(screen.getByRole('status')).toHaveTextContent('0.25');
  });

  it('starts at 0.75 when the container has no width yet', () => {
    width = 0;
    render(<Probe />);
    expect(screen.getByRole('status')).toHaveTextContent('0.75');
  });
});
