import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { describe, expect, it, vi } from 'vitest';
import { formatLocalTime } from '../display/formatWeather';
import { SandboxTimelineEditor } from './SandboxTimelineEditor';
import { createSandboxDraft, updateSandboxHour } from './sandboxDraft';
import { DEFAULT_SANDBOX_VALUES } from './sandboxTimeline';

const draft = createSandboxDraft(DEFAULT_SANDBOX_VALUES);

/** The row label for a wall-clock time today, as the editor formats it. */
function at(hours: number, minutes = 0): string {
  const now = new Date();
  return formatLocalTime(
    new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hours,
      minutes,
    ).getTime(),
  );
}

function renderEditor(value = draft) {
  const onChange = vi.fn();
  const view = render(
    <SandboxTimelineEditor draft={value} onChange={onChange} />,
  );
  return { onChange, ...view };
}

describe('SandboxTimelineEditor', () => {
  it('shows one row per hour, labelled by wall-clock time past midnight', () => {
    renderEditor({ ...draft, startTimeOfDay: '20:30' });
    const rowHeaders = screen.getAllByRole('rowheader');
    expect(rowHeaders).toHaveLength(13);
    expect(rowHeaders[0]).toHaveTextContent(at(20, 30));
    expect(rowHeaders[12]).toHaveTextContent(at(32, 30));
  });

  it('labels rows by offset while the start time is cleared', () => {
    renderEditor({ ...draft, startTimeOfDay: '' });
    const rowHeaders = screen.getAllByRole('rowheader');
    expect(rowHeaders[0]).toHaveTextContent('Start');
    expect(rowHeaders[3]).toHaveTextContent('+3h');
  });

  it('updates only the edited hour', () => {
    const { onChange } = renderEditor();
    fireEvent.change(screen.getByLabelText(`Temperature (°C) at ${at(10)}`), {
      target: { value: '25' },
    });
    expect(onChange).toHaveBeenCalledWith(
      updateSandboxHour(draft, 2, { temperatureC: 25 }),
    );
  });

  it('keeps a cleared field empty without committing 0, until blur', () => {
    const { onChange } = renderEditor();
    const input = screen.getByLabelText(`Temperature (°C) at ${at(8)}`);
    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue(null);
    fireEvent.blur(input);
    expect(input).toHaveValue(18);
  });

  it('clamps out-of-range percentages and negative amounts', () => {
    const rainy = updateSandboxHour(draft, 0, { precipitationType: 'rain' });
    const { onChange } = renderEditor(rainy);
    fireEvent.change(screen.getByLabelText(`Humidity (%) at ${at(8)}`), {
      target: { value: '150' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      updateSandboxHour(rainy, 0, { humidityPercent: 100 }),
    );
    fireEvent.change(
      screen.getByLabelText(`Precipitation amount (mm) at ${at(8)}`),
      { target: { value: '-2' } },
    );
    expect(onChange).toHaveBeenLastCalledWith(
      updateSandboxHour(rainy, 0, { precipitationAmountMm: 0 }),
    );
  });

  it('changes the start time', () => {
    const { onChange } = renderEditor();
    fireEvent.change(screen.getByLabelText('Start time'), {
      target: { value: '14:00' },
    });
    expect(onChange).toHaveBeenCalledWith({
      ...draft,
      startTimeOfDay: '14:00',
    });
  });

  it('enables an hour’s amount only once it has precipitation', () => {
    renderEditor(updateSandboxHour(draft, 1, { precipitationType: 'rain' }));
    expect(
      screen.getByLabelText(`Precipitation amount (mm) at ${at(8)}`),
    ).toBeDisabled();
    expect(
      screen.getByLabelText(`Precipitation amount (mm) at ${at(9)}`),
    ).toBeEnabled();
  });

  it('starts new rain at 1 mm rather than a silent 0 mm', () => {
    const { onChange } = renderEditor();
    fireEvent.change(screen.getByLabelText(`Precipitation at ${at(8)}`), {
      target: { value: 'rain' },
    });
    expect(onChange).toHaveBeenCalledWith(
      updateSandboxHour(draft, 0, {
        precipitationType: 'rain',
        precipitationAmountMm: 1,
      }),
    );
  });

  it('accepts fractional values like 0.5 mm as valid input', () => {
    renderEditor(updateSandboxHour(draft, 0, { precipitationType: 'rain' }));
    const amount = screen.getByLabelText(
      `Precipitation amount (mm) at ${at(8)}`,
    );
    fireEvent.change(amount, { target: { value: '0.5' } });
    expect(amount).toBeValid();
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = renderEditor();
    expect(await axe(container)).toHaveNoViolations();
  });
});
