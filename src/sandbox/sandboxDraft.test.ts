import { describe, expect, it } from 'vitest';
import {
  SANDBOX_DRAFT_HOURS,
  createSandboxDraft,
  fillSandboxTrend,
  sandboxDraftToTimeline,
  updateSandboxHour,
} from './sandboxDraft';
import { DEFAULT_MAPPING } from '../sonification/defaultMapping';
import { buildScorePlan } from '../sonification/buildScorePlan';
import { DEFAULT_SANDBOX_VALUES } from './sandboxTimeline';

const flat = () => createSandboxDraft(DEFAULT_SANDBOX_VALUES);

describe('createSandboxDraft', () => {
  it('repeats the one-hour values across 13 independent hours', () => {
    const draft = flat();
    expect(draft.startTimeOfDay).toBe('08:00');
    expect(draft.hours).toHaveLength(SANDBOX_DRAFT_HOURS);
    expect(draft.hours[12]).toEqual({
      temperatureC: 18,
      humidityPercent: 55,
      cloudCoverPercent: 20,
      precipitationType: 'none',
      precipitationAmountMm: 0,
    });
    expect(draft.hours[0]).not.toBe(draft.hours[1]);
  });
});

describe('updateSandboxHour', () => {
  it('patches one hour without mutating the original draft', () => {
    const draft = flat();
    const next = updateSandboxHour(draft, 3, { temperatureC: 30 });
    expect(next.hours[3].temperatureC).toBe(30);
    expect(next.hours[3].humidityPercent).toBe(55);
    expect(next.hours[2].temperatureC).toBe(18);
    expect(draft.hours[3].temperatureC).toBe(18);
  });

  it('rejects an hour outside the draft', () => {
    expect(() => updateSandboxHour(flat(), 13, {})).toThrow(RangeError);
  });
});

describe('fillSandboxTrend', () => {
  const ends = updateSandboxHour(
    updateSandboxHour(flat(), 0, { temperatureC: 10 }),
    12,
    { temperatureC: 22 },
  );

  it('ramps linearly between two hours, keeping the endpoints', () => {
    const filled = fillSandboxTrend(ends, 'temperatureC', 0, 12);
    expect(filled.hours.map((h) => h.temperatureC)).toEqual([
      10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22,
    ]);
  });

  it('accepts the hours in either order and leaves the outside alone', () => {
    const draft = updateSandboxHour(flat(), 4, { cloudCoverPercent: 80 });
    const filled = fillSandboxTrend(draft, 'cloudCoverPercent', 4, 1);
    expect(filled.hours.map((h) => h.cloudCoverPercent)).toEqual([
      20, 20, 40, 60, 80, 20, 20, 20, 20, 20, 20, 20, 20,
    ]);
  });

  it('rounds ramped values to one decimal and touches only that field', () => {
    const draft = updateSandboxHour(flat(), 3, { temperatureC: 19 });
    const filled = fillSandboxTrend(draft, 'temperatureC', 0, 3);
    expect(filled.hours[1].temperatureC).toBe(18.3);
    expect(filled.hours[2].temperatureC).toBe(18.7);
    expect(filled.hours[1].humidityPercent).toBe(55);
  });
});
describe('fillSandboxTrend - precipitation amount', () => {
  it('ramps from 0 at a dry endpoint, ignoring its leftover amount', () => {
    let draft = updateSandboxHour(flat(), 0, { precipitationAmountMm: 8 });
    draft = updateSandboxHour(draft, 1, { precipitationType: 'rain' });
    draft = updateSandboxHour(draft, 2, {
      precipitationType: 'rain',
      precipitationAmountMm: 2,
    });
    const filled = fillSandboxTrend(draft, 'precipitationAmountMm', 0, 2);
    expect(filled.hours[1].precipitationAmountMm).toBe(1);
  });
});

describe('sandboxDraftToTimeline', () => {
  it('builds one hourly sample per draft hour from the start time', () => {
    const timeline = sandboxDraftToTimeline({
      ...flat(),
      startTimeOfDay: '14:30',
    });
    expect(timeline.samples).toHaveLength(13);
    expect(timeline.timeZone).toBeUndefined();
    const first = new Date(timeline.samples[0].epochMs);
    expect([first.getHours(), first.getMinutes()]).toEqual([14, 30]);
    expect(timeline.samples[12].epochMs - timeline.samples[0].epochMs).toBe(
      12 * 3_600_000,
    );
  });

  it('spaces samples exactly one hour apart and zeroes amount without a type', () => {
    let draft = updateSandboxHour(flat(), 0, { precipitationAmountMm: 5 });
    draft = updateSandboxHour(draft, 1, {
      precipitationType: 'rain',
      precipitationAmountMm: 2.5,
    });
    const { samples } = sandboxDraftToTimeline(draft);
    expect(samples[0].precipitation).toEqual({ type: 'none', amountMm: 0 });
    expect(samples[1].precipitation).toEqual({ type: 'rain', amountMm: 2.5 });
    samples.slice(1).forEach((sample, i) => {
      expect(sample.epochMs - samples[i].epochMs).toBe(3_600_000);
    });
  });

  it('throws on an invalid start time or a draft not 13 hours long', () => {
    expect(() =>
      sandboxDraftToTimeline({ ...flat(), startTimeOfDay: '08:00x' }),
    ).toThrow(RangeError);
    expect(() => sandboxDraftToTimeline({ ...flat(), hours: [] })).toThrow(
      RangeError,
    );
  });
});

describe('an authored trend, end to end', () => {
  it('plays as a 13-note Next 12h piece whose pitch follows the ramp', () => {
    let draft = updateSandboxHour(flat(), 0, { temperatureC: 0 });
    draft = updateSandboxHour(draft, 12, { temperatureC: 35 });
    draft = fillSandboxTrend(draft, 'temperatureC', 0, 12);
    const plan = buildScorePlan(
      sandboxDraftToTimeline(draft),
      DEFAULT_MAPPING,
      'next12h',
    );
    const foreground = plan.tracks.find((t) => t.trackId === 'foreground');
    const pitches = foreground?.notes.map((n) => n.midiNotes[0]) ?? [];
    expect(pitches).toHaveLength(13);
    expect(pitches[12]).toBeGreaterThan(pitches[0]);
  });
});
