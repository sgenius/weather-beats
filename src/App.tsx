import { useMemo, useState } from 'react';
import type { PlaybackMode } from './contracts';
import { PlaybackModeToggle } from './audio/PlaybackModeToggle';
import { ToneAudioRenderer } from './audio/toneAudioRenderer';
import {
  TransportControls,
  type TransportState,
} from './audio/TransportControls';
import { DataDisplayPanel } from './display/DataDisplayPanel';
import { usePlaybackPosition } from './hearing/usePlaybackPosition';
import {
  WhatYoureHearingPanel,
  type NowPlaying,
} from './hearing/WhatYoureHearingPanel';
import { LocationPicker } from './location/LocationPicker';
import { LocationStatus } from './location/LocationStatus';
import { useActiveLocation } from './location/useActiveLocation';
import {
  PlaybackSourceToggle,
  type PlaybackSource,
} from './sandbox/PlaybackSourceToggle';
import {
  createSandboxDraft,
  sandboxDraftToTimeline,
  type SandboxDraft,
} from './sandbox/sandboxDraft';
import { SandboxTimelineEditor } from './sandbox/SandboxTimelineEditor';
import {
  DEFAULT_SANDBOX_VALUES,
  isValidTimeOfDay,
} from './sandbox/sandboxTimeline';
import { buildScorePlan } from './sonification/buildScorePlan';
import { DEFAULT_MAPPING } from './sonification/defaultMapping';
import { classifyWeatherState } from './theme/classifyWeatherState';
import { ThemeProvider } from './theme/ThemeProvider';
import { useWeatherStateTheme } from './theme/useWeatherStateTheme';
import { UnitToggle } from './units/UnitToggle';
import { useTemperatureUnit } from './units/useTemperatureUnit';
import { useWeatherTimeline } from './weather/useWeatherTimeline';

function AppContent() {
  const [sandboxDraft, setSandboxDraft] = useState(() =>
    createSandboxDraft(DEFAULT_SANDBOX_VALUES),
  );
  // While the start time is cleared or half-typed, the preview and theme
  // keep the last complete one rather than vanishing mid-edit.
  const [sandboxStart, setSandboxStart] = useState(sandboxDraft.startTimeOfDay);
  const sandboxTimeline = sandboxDraftToTimeline({
    ...sandboxDraft,
    startTimeOfDay: sandboxStart,
  });
  const { location, setSearchedLocation } = useActiveLocation();
  const [unit, setUnit] = useTemperatureUnit();
  const liveWeather = useWeatherTimeline(location.coordinates);
  const [source, setSource] = useState<PlaybackSource>('live');
  const liveUnavailable = liveWeather.status === 'error';
  const activeSource = liveUnavailable ? 'sandbox' : source;
  // Undefined only while live weather is still loading - Play is disabled
  // then, and the theme keeps following the sandbox until it arrives.
  const activeTimeline =
    activeSource === 'sandbox' ? sandboxTimeline : liveWeather.timeline;
  const sandboxIncomplete =
    activeSource === 'sandbox' &&
    !isValidTimeOfDay(sandboxDraft.startTimeOfDay);
  useWeatherStateTheme(
    classifyWeatherState((activeTimeline ?? sandboxTimeline).samples[0]),
  );

  // Lazy: constructing this touches no audio hardware until play() runs,
  // which requires a user gesture (PLAN.md §4.6) - never auto-started.
  const renderer = useMemo(() => new ToneAudioRenderer(), []);
  const [mode, setMode] = useState<PlaybackMode>('now');
  // A single sample has no forecast to spread over Next 12h; the choice is
  // kept for when a multi-hour source is picked again.
  const next12hUnavailable = activeTimeline?.samples.length === 1;
  const activeMode = next12hUnavailable ? 'now' : mode;
  const [transportState, setTransportState] =
    useState<TransportState>('stopped');
  const [volume, setVolume] = useState(1);
  // What was last handed to the renderer - the panel must describe that,
  // not a plan rebuilt from inputs that may have changed since.
  const [nowPlaying, setNowPlaying] = useState<NowPlaying>();
  const positionSeconds = usePlaybackPosition(renderer, transportState);

  // Stopped (explicitly or at the end) puts the panel back to idle, clearing
  // its live region - silent, unlike rewinding its weather line to "Now".
  function markStopped() {
    setTransportState('stopped');
    setNowPlaying(undefined);
  }

  function handleSandboxChange(draft: SandboxDraft) {
    setSandboxDraft(draft);
    if (isValidTimeOfDay(draft.startTimeOfDay)) {
      setSandboxStart(draft.startTimeOfDay);
    }
  }

  async function handleRestart() {
    if (!activeTimeline || sandboxIncomplete) return;
    const plan = buildScorePlan(activeTimeline, DEFAULT_MAPPING, activeMode);
    setTransportState('playing');
    await renderer.play(plan, markStopped);
    // Only now has play() stopped the previous piece: set earlier, the new
    // plan would briefly show at the old piece's position.
    setNowPlaying({ plan, timeline: activeTimeline });
  }

  function handlePause() {
    renderer.pause();
    setTransportState('paused');
  }

  function handleResume() {
    renderer.resume();
    setTransportState('playing');
  }

  function handleStop() {
    renderer.stop();
    markStopped();
  }

  function handleVolumeChange(newVolume: number) {
    setVolume(newVolume);
    renderer.setVolume(newVolume);
  }

  return (
    <main>
      <h1>Weather Beats</h1>
      <p>
        Stage 1 in progress. The page theme reflects the classified weather
        state (PLAN.md §5.1) of the weather being played - switch to the sandbox
        and try adding rain or dropping the temperature below 10°C in its first
        hour.
      </p>
      <LocationStatus location={location} />
      <LocationPicker onLocate={setSearchedLocation} />
      <UnitToggle unit={unit} onChange={setUnit} />

      <PlaybackSourceToggle
        source={activeSource}
        liveUnavailable={liveUnavailable}
        onChange={setSource}
      />
      <PlaybackModeToggle
        mode={activeMode}
        next12hUnavailable={next12hUnavailable}
        onChange={setMode}
      />
      <TransportControls
        state={transportState}
        restartDisabled={!activeTimeline || sandboxIncomplete}
        restartDisabledLabel={
          sandboxIncomplete ? '▶ Play (set a start time)' : undefined
        }
        onRestart={handleRestart}
        onPause={handlePause}
        onResume={handleResume}
        onStop={handleStop}
        volume={volume}
        onVolumeChange={handleVolumeChange}
      />
      <WhatYoureHearingPanel
        nowPlaying={nowPlaying}
        unit={unit}
        positionSeconds={positionSeconds}
      />

      {liveWeather.status === 'loading' && <p>Loading weather…</p>}
      {liveWeather.status === 'error' && (
        <p role="alert">{liveWeather.error}</p>
      )}
      {liveWeather.status === 'ready' && liveWeather.timeline && (
        <DataDisplayPanel
          timeline={liveWeather.timeline}
          unit={unit}
          heading="Live weather"
        />
      )}

      <DataDisplayPanel
        timeline={sandboxTimeline}
        unit={unit}
        heading="Sandbox preview"
      />
      <SandboxTimelineEditor
        draft={sandboxDraft}
        onChange={handleSandboxChange}
      />
    </main>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

export default App;
