import { useId } from 'react';
import type { PrecipitationType } from '../contracts';
import {
  sandboxDraftToTimeline,
  updateSandboxHour,
  type SandboxDraft,
  type SandboxHourValues,
} from './sandboxDraft';
import { formatLocalTime } from '../display/formatWeather';
import { NumberCell } from './NumberCell';
import { isValidTimeOfDay } from './sandboxTimeline';

interface SandboxTimelineEditorProps {
  draft: SandboxDraft;
  onChange: (draft: SandboxDraft) => void;
}

const DEFAULT_AMOUNT_MM = 1;

type NumberField = Exclude<keyof SandboxHourValues, 'precipitationType'>;

const NUMBER_COLUMNS: { field: NumberField; label: string; max?: number }[] = [
  { field: 'temperatureC', label: 'Temperature (°C)' },
  { field: 'humidityPercent', label: 'Humidity (%)', max: 100 },
  { field: 'cloudCoverPercent', label: 'Cloud cover (%)', max: 100 },
];

/**
 * Hour-by-hour authoring for the sandbox (step 9c): a start time plus one
 * row per hour, now through +12h. Every input's accessible name carries
 * its row's hour ("Temperature (°C) at 9:00 AM"), since a screen reader
 * moving between table cells otherwise hears only the column.
 */
export function SandboxTimelineEditor({
  draft,
  onChange,
}: SandboxTimelineEditorProps) {
  const id = useId();

  const labels = hourLabels(draft);

  function setHour(index: number, patch: Partial<SandboxHourValues>) {
    onChange(updateSandboxHour(draft, index, patch));
  }

  return (
    <form aria-label="Sandbox timeline" className="sandbox-editor">
      <h2>Sandbox: describe the next 12 hours</h2>
      <label htmlFor={`${id}-start`}>Start time</label>
      <input
        id={`${id}-start`}
        type="time"
        value={draft.startTimeOfDay}
        onChange={(e) => onChange({ ...draft, startTimeOfDay: e.target.value })}
      />

      {/* Focusable so keyboard users can scroll it on narrow screens
          (WCAG 2.1.1; axe's scrollable-region-focusable), which the
          lint rule below doesn't account for. */}
      <div
        className="sandbox-editor-scroll"
        role="region"
        aria-label="Hourly weather"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
      >
        <table>
          <caption>Weather for each hour, in Celsius</caption>
          <thead>
            <tr>
              <th scope="col">Hour</th>
              {NUMBER_COLUMNS.map(({ label }) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
              <th scope="col">Precipitation</th>
              <th scope="col">Amount (mm)</th>
            </tr>
          </thead>
          <tbody>
            {draft.hours.map((hour, i) => {
              const at = labels[i];
              return (
                <tr key={i}>
                  <th scope="row">{at}</th>
                  {NUMBER_COLUMNS.map(({ field, label, max }) => (
                    <td key={field}>
                      <NumberCell
                        label={`${label} at ${at}`}
                        min={max === undefined ? undefined : 0}
                        max={max}
                        value={hour[field]}
                        onCommit={(value) => setHour(i, { [field]: value })}
                      />
                    </td>
                  ))}
                  <td>
                    <select
                      aria-label={`Precipitation at ${at}`}
                      value={hour.precipitationType}
                      onChange={(e) =>
                        setHour(
                          i,
                          precipitationPatch(
                            hour,
                            e.target.value as PrecipitationType,
                          ),
                        )
                      }
                    >
                      <option value="none">None</option>
                      <option value="rain">Rain</option>
                      <option value="snow">Snow</option>
                    </select>
                  </td>
                  <td>
                    <NumberCell
                      label={`Precipitation amount (mm) at ${at}`}
                      min={0}
                      disabled={hour.precipitationType === 'none'}
                      value={hour.precipitationAmountMm}
                      onCommit={(value) =>
                        setHour(i, { precipitationAmountMm: value })
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </form>
  );
}

/** Starting rain or snow at 0 mm would play as dry: give it a light
 * amount to start from. A dry hour's leftover amount is kept, unused. */
function precipitationPatch(
  hour: SandboxHourValues,
  type: PrecipitationType,
): Partial<SandboxHourValues> {
  const startsDry = type !== 'none' && hour.precipitationAmountMm <= 0;
  return {
    precipitationType: type,
    ...(startsDry && { precipitationAmountMm: DEFAULT_AMOUNT_MM }),
  };
}

/** Each row's local time, from the same epochMs playback uses, so a DST
 * change can't make a row disagree with the "what you're hearing" panel;
 * offsets ("Start", "+3h") while the start time is cleared or half-typed. */
function hourLabels(draft: SandboxDraft): string[] {
  if (!isValidTimeOfDay(draft.startTimeOfDay)) {
    return draft.hours.map((_, i) => (i === 0 ? 'Start' : `+${i}h`));
  }
  const seen = new Set<string>();
  return sandboxDraftToTimeline(draft).samples.map((sample, i) => {
    const time = formatLocalTime(sample.epochMs);
    // A fall-back DST change repeats a clock time; keep names unique.
    const label = seen.has(time) ? `${time} (+${i}h)` : time;
    seen.add(time);
    return label;
  });
}
