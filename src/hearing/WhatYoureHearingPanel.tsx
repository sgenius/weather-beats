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

interface WhatYoureHearingPanelProps {
  /** The plan actually playing - not one rebuilt from current inputs. */
  plan: ScorePlan;
  /** The timeline `plan` was built from. */
  timeline: WeatherTimeline;
  unit: TemperatureUnit;
  positionSeconds: number;
}

/**
 * The audio's visual equivalent (PLAN.md §6): the weather sample being
 * played and every track's notes/levers, at the current playback position.
 * Only the weather line is a live region - it changes at most once per
 * forecast hour, while the track details update too often to announce.
 */
export function WhatYoureHearingPanel({
  plan,
  timeline,
  unit,
  positionSeconds,
}: WhatYoureHearingPanelProps) {
  const moment = describePlanAt(plan, positionSeconds);
  const index = sampleIndexAt(plan, moment.seconds, timeline.samples.length);
  const sample = timeline.samples[index];
  const totalSeconds = plan.durationSeconds + plan.fadeOutSeconds;
  const when = index === 0 ? 'Now' : `+${index}h`;
  // Hour n starts at second n in Next 12h mode (PLAN.md §4.1).
  const hourTicks =
    plan.mode === 'next12h'
      ? Math.min(timeline.samples.length - 1, plan.durationSeconds)
      : 0;

  return (
    <section aria-label="What you're hearing">
      <h2>What you&apos;re hearing</h2>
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
      <p>
        {moment.seconds.toFixed(1)}s of {totalSeconds}s
        {moment.isFadingOut && ' (fading out)'}
      </p>
      <p aria-live="polite">
        {when} ({formatLocalTime(sample.epochMs, timeline.timeZone)}):{' '}
        {formatTemperature(sample.temperatureC, unit)},{' '}
        {formatPercent(sample.humidityPercent)} humidity,{' '}
        {formatPercent(sample.cloudCoverPercent)} cloud, precipitation{' '}
        {formatPrecipitation(sample.precipitation).toLowerCase()}
      </p>
      <dl>
        {moment.tracks.map((track) => (
          <div key={track.trackId}>
            <dt>{capitalize(track.trackId)}</dt>
            <dd>{describeTrack(track)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
