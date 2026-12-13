export type PlaybackSource = 'live' | 'sandbox';

interface PlaybackSourceToggleProps {
  source: PlaybackSource;
  /** Live weather failed to load: offer only the sandbox. */
  liveUnavailable?: boolean;
  onChange: (source: PlaybackSource) => void;
}

/** Picks which weather Play sonifies and the page is themed by: the live
 * forecast or the sandbox's authored timeline. */
export function PlaybackSourceToggle({
  source,
  liveUnavailable = false,
  onChange,
}: PlaybackSourceToggleProps) {
  return (
    <fieldset>
      <legend>Weather to play</legend>
      <label>
        <input
          type="radio"
          name="playback-source"
          value="live"
          checked={source === 'live'}
          disabled={liveUnavailable}
          onChange={() => onChange('live')}
        />
        Live weather{liveUnavailable && ' (unavailable)'}
      </label>
      <label>
        <input
          type="radio"
          name="playback-source"
          value="sandbox"
          checked={source === 'sandbox'}
          onChange={() => onChange('sandbox')}
        />
        Sandbox
      </label>
    </fieldset>
  );
}
