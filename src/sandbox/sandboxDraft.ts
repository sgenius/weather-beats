// Pure model for the multi-hour sandbox (step 9b): the 13-hour draft the
// 9c editor will author, a "fill trend" helper, and its WeatherTimeline.
import type {
  PrecipitationType,
  WeatherSample,
  WeatherTimeline,
} from '../contracts';
import { lerp } from '../sonification/mathHelpers';
import { isValidTimeOfDay, type SandboxNowValues } from './sandboxTimeline';

/** Now + the next 12 hours, like a live hourly forecast (PLAN.md §4.1). */
export const SANDBOX_DRAFT_HOURS = 13;

const HOUR_MS = 3_600_000;

export interface SandboxHourValues {
  temperatureC: number;
  humidityPercent: number;
  cloudCoverPercent: number;
  precipitationType: PrecipitationType;
  precipitationAmountMm: number;
}

export interface SandboxDraft {
  /** "HH:MM" wall-clock time of hours[0]; each later hour is +1h. */
  startTimeOfDay: string;
  /** Always SANDBOX_DRAFT_HOURS long. */
  hours: SandboxHourValues[];
}

/** The values "fill trend" can ramp: the continuous ones. */
export type TrendField = Exclude<keyof SandboxHourValues, 'precipitationType'>;

/** A flat draft: every hour holds the one-hour sandbox's values. */
export function createSandboxDraft(values: SandboxNowValues): SandboxDraft {
  const { timeOfDay, ...hour } = values;
  return {
    startTimeOfDay: timeOfDay,
    hours: Array.from({ length: SANDBOX_DRAFT_HOURS }, () => ({ ...hour })),
  };
}

/** Returns a copy of the draft with one hour's values patched. */
export function updateSandboxHour(
  draft: SandboxDraft,
  index: number,
  patch: Partial<SandboxHourValues>,
): SandboxDraft {
  assertHourIndex(index);
  return {
    ...draft,
    hours: draft.hours.map((hour, i) =>
      i === index ? { ...hour, ...patch } : hour,
    ),
  };
}

/**
 * Ramps `field` linearly from its value at hour `from` to its value at hour
 * `to`, overwriting the hours strictly between them. The endpoints are the
 * user's own values and stay as they are; `from` and `to` may be given in
 * either order. Ramped values round to one decimal for tidy display.
 */
export function fillSandboxTrend(
  draft: SandboxDraft,
  field: TrendField,
  from: number,
  to: number,
): SandboxDraft {
  assertHourIndex(from);
  assertHourIndex(to);
  const [start, end] = from <= to ? [from, to] : [to, from];
  const startValue = effectiveValue(draft.hours[start], field);
  const endValue = effectiveValue(draft.hours[end], field);
  return {
    ...draft,
    hours: draft.hours.map((hour, i) => {
      if (i <= start || i >= end) return hour;
      const t = (i - start) / (end - start);
      return { ...hour, [field]: roundToTenth(lerp(startValue, endValue, t)) };
    }),
  };
}

/**
 * Builds the 13-sample WeatherTimeline the draft describes: "today" at
 * startTimeOfDay in the browser's zone, then exactly one elapsed hour per
 * sample (epoch arithmetic, not wall-clock hours, so a DST change can't
 * repeat or skip a sample). Like the one-hour sandbox, no timeZone is set.
 * Throws on an invalid start time or a draft that isn't 13 hours long:
 * callers gate on isValidTimeOfDay first, as App does for the one-hour form.
 */
export function sandboxDraftToTimeline(draft: SandboxDraft): WeatherTimeline {
  if (!isValidTimeOfDay(draft.startTimeOfDay)) {
    throw new RangeError(`Invalid time of day: "${draft.startTimeOfDay}"`);
  }
  if (draft.hours.length !== SANDBOX_DRAFT_HOURS) {
    throw new RangeError(
      `Sandbox draft needs ${SANDBOX_DRAFT_HOURS} hours, got ${draft.hours.length}`,
    );
  }
  const [hours, minutes] = draft.startTimeOfDay.split(':').map(Number);
  const now = new Date();
  const startMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
  ).getTime();
  return {
    samples: draft.hours.map((hour, i): WeatherSample => {
      return {
        epochMs: startMs + i * HOUR_MS,
        temperatureC: hour.temperatureC,
        humidityPercent: hour.humidityPercent,
        cloudCoverPercent: hour.cloudCoverPercent,
        precipitation: {
          type: hour.precipitationType,
          amountMm:
            hour.precipitationType === 'none' ? 0 : hour.precipitationAmountMm,
        },
      };
    }),
  };
}

/** A dry hour's leftover amount is ignored here, as in the timeline. */
function effectiveValue(hour: SandboxHourValues, field: TrendField): number {
  return field === 'precipitationAmountMm' && hour.precipitationType === 'none'
    ? 0
    : hour[field];
}

function assertHourIndex(index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= SANDBOX_DRAFT_HOURS) {
    throw new RangeError(`Sandbox hour out of range: ${index}`);
  }
}

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}
