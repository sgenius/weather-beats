import type { PlaybackMode } from '../contracts';

interface PlaybackModeToggleProps {
  mode: PlaybackMode;
  /** Only one sample to play - no forecast to spread over 12s (PLAN.md §2:
   * "if no forecast, only Now mode is offered"). */
  next12hUnavailable?: boolean;
  onChange: (mode: PlaybackMode) => void;
}

/** Picks which piece to play (PLAN.md §4.6): Now (6s) or Next 12h (12s). */
export function PlaybackModeToggle({
  mode,
  next12hUnavailable = false,
  onChange,
}: PlaybackModeToggleProps) {
  return (
    <fieldset>
      <legend>Playback mode</legend>
      <label>
        <input
          type="radio"
          name="playback-mode"
          value="now"
          checked={mode === 'now'}
          onChange={() => onChange('now')}
        />
        Now (6s)
      </label>
      <label>
        <input
          type="radio"
          name="playback-mode"
          value="next12h"
          checked={mode === 'next12h'}
          disabled={next12hUnavailable}
          onChange={() => onChange('next12h')}
        />
        Next 12h (12s){next12hUnavailable && ' (unavailable)'}
      </label>
    </fieldset>
  );
}
