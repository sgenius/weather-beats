import type { ScorePlan, WeatherTimeline } from '../contracts';
import {
  formatLocalTime,
  formatPercent,
  formatPrecipitation,
  formatTemperature,
} from '../display/formatWeather';
import { capitalize } from '../helpers/text';
import type { TemperatureUnit } from '../units/temperatureUnit';
import { describePlanAt, sampleIndexAt } from './describePlanAt';
import { describeTrack } from './describeTrack';

/** The plan actually playing - not one rebuilt from current inputs - and
 * the timeline it was built from. */
export interface NowPlaying {
  plan: ScorePlan;
  timeline: WeatherTimeline;
}

interface WhatYoureHearingPanelProps {
  /** Absent until the first Play. */
  nowPlaying?: NowPlaying;
  unit: TemperatureUnit;
  positionSeconds: number;
}

/**
 * The audio's visual equivalent (PLAN.md §6): the weather sample being
 * played and every track's notes/levers, at the current playback position.
 * Only the weather line is a live region - it changes at most once per
 * forecast hour, while the track details update too often to announce.
 * Screen readers announce changes to a live region, not the text it mounts
 * with, so that same <p> is mounted (empty) before the first Play.
 */
export function WhatYoureHearingPanel({
  nowPlaying,
  unit,
  positionSeconds,
}: WhatYoureHearingPanelProps) {
  const at = nowPlaying && describeAt(nowPlaying, unit, positionSeconds);
  return (
    <section aria-label="What you're hearing">
      <h2>What you&apos;re hearing</h2>
      {at && <ProgressBar {...at} />}
      <p>
        {at
          ? `${at.moment.seconds.toFixed(1)}s of ${at.totalSeconds}s` +
            (at.moment.isFadingOut ? ' (fading out)' : '')
          : 'Press Play: this panel follows along with the sound.'}
      </p>
      <p aria-live="polite">{at?.weather}</p>
      {at && (
        <dl>
          {at.moment.tracks.map((track) => (
            <div key={track.trackId}>
              <dt>{capitalize(track.trackId)}</dt>
              <dd>{describeTrack(track)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function describeAt(
  { plan, timeline }: NowPlaying,
  unit: TemperatureUnit,
  positionSeconds: number,
) {
  const moment = describePlanAt(plan, positionSeconds);
  const index = sampleIndexAt(plan, moment.seconds, timeline.samples.length);
  const sample = timeline.samples[index];
  const when = index === 0 ? 'Now' : `+${index}h`;
  return {
    moment,
    weather:
      `${when} (${formatLocalTime(sample.epochMs, timeline.timeZone)}): ` +
      `${formatTemperature(sample.temperatureC, unit)}, ` +
      `${formatPercent(sample.humidityPercent)} humidity, ` +
      `${formatPercent(sample.cloudCoverPercent)} cloud, precipitation ` +
      formatPrecipitation(sample.precipitation).toLowerCase(),
    totalSeconds: plan.durationSeconds + plan.fadeOutSeconds,
    // Hour n starts at second n in Next 12h mode (PLAN.md §4.1).
    hourTicks:
      plan.mode === 'next12h'
        ? Math.min(timeline.samples.length - 1, plan.durationSeconds)
        : 0,
  };
}

function ProgressBar({
  moment,
  totalSeconds,
  hourTicks,
}: ReturnType<typeof describeAt>) {
  return (
    <div className="hearing-progress">
      <progress
        aria-label="Playback progress"
        max={totalSeconds}
        value={moment.seconds}
      />
      {hourTicks > 0 && (
        <div className="hearing-ticks" aria-hidden="true">
          {Array.from({ length: hourTicks }, (_, i) => (
            <span
              key={i}
              style={{ left: `${((i + 1) / totalSeconds) * 100}%` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
