import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SANDBOX_VALUES,
  isValidTimeOfDay,
  sandboxValuesToTimeline,
} from './sandboxTimeline';

describe('isValidTimeOfDay', () => {
  it('accepts HH:MM and rejects a cleared or half-typed time input', () => {
    expect(isValidTimeOfDay('08:30')).toBe(true);
    expect(isValidTimeOfDay('')).toBe(false);
    expect(isValidTimeOfDay('8:')).toBe(false);
  });

  it('rejects trailing junk and out-of-range hours or minutes', () => {
    expect(isValidTimeOfDay('23:59')).toBe(true);
    expect(isValidTimeOfDay('08:00x')).toBe(false);
    expect(isValidTimeOfDay('24:00')).toBe(false);
    expect(isValidTimeOfDay('12:60')).toBe(false);
  });
});

describe('sandboxValuesToTimeline', () => {
  it('builds a single-sample timeline, zeroing amount when there is no precipitation', () => {
    const timeline = sandboxValuesToTimeline({
      ...DEFAULT_SANDBOX_VALUES,
      precipitationAmountMm: 12,
    });
    expect(timeline.samples).toHaveLength(1);
    expect(timeline.samples[0].temperatureC).toBe(18);
    expect(timeline.samples[0].precipitation.amountMm).toBe(0);
  });

  it('places the sample at the requested time of day, today', () => {
    const timeline = sandboxValuesToTimeline({
      ...DEFAULT_SANDBOX_VALUES,
      timeOfDay: '14:30',
    });
    const sampleDate = new Date(timeline.samples[0].epochMs);
    expect([sampleDate.getHours(), sampleDate.getMinutes()]).toEqual([14, 30]);
  });
});
