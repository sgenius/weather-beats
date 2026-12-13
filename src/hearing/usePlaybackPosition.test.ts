import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TransportState } from '../audio/TransportControls';
import { usePlaybackPosition } from './usePlaybackPosition';

describe('usePlaybackPosition', () => {
  let clock: number;
  const renderer = { getPositionSeconds: () => clock };

  beforeEach(() => {
    vi.useFakeTimers();
    clock = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function renderPosition(state: TransportState) {
    return renderHook(({ state }) => usePlaybackPosition(renderer, state), {
      initialProps: { state },
    });
  }

  it('follows the renderer clock while playing', () => {
    const { result } = renderPosition('playing');
    clock = 2.5;
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current).toBe(2.5);
  });

  it('holds the exact pause position and stops polling', () => {
    const { result, rerender } = renderPosition('playing');
    clock = 3.27;
    rerender({ state: 'paused' });
    expect(result.current).toBe(3.27);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reads 0 once stopped, whatever the renderer clock says', () => {
    clock = 4;
    const { result } = renderPosition('stopped');
    expect(result.current).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
