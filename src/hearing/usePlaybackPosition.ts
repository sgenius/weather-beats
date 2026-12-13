import { useEffect, useReducer } from 'react';
import type { AudioRenderer } from '../audio/AudioRenderer';
import type { TransportState } from '../audio/TransportControls';

// The panel shows tenths of a second, so 10Hz is all the precision it uses.
const POLL_INTERVAL_MS = 100;

/**
 * The renderer's own playback position, so the "what you're hearing" panel
 * follows the audio clock rather than a parallel UI timer that could drift
 * from it. Re-renders on a timer only while playing; a paused position is
 * frozen, so reading it on the render the pause itself causes is exact.
 */
export function usePlaybackPosition(
  renderer: Pick<AudioRenderer, 'getPositionSeconds'>,
  state: TransportState,
): number {
  const [, tick] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    if (state !== 'playing') return;
    const id = setInterval(tick, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [state]);

  return state === 'stopped' ? 0 : renderer.getPositionSeconds();
}
