import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { describe, expect, it, vi } from 'vitest';
import { SandboxTimelineEditor } from './SandboxTimelineEditor';
import { createSandboxDraft, updateSandboxHour } from './sandboxDraft';
import { DEFAULT_SANDBOX_VALUES } from './sandboxTimeline';

const draft = createSandboxDraft(DEFAULT_SANDBOX_VALUES);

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
    expect(rowHeaders[0]).toHaveTextContent('20:30');
    expect(rowHeaders[12]).toHaveTextContent('08:30');
  });

  it('labels rows by offset while the start time is cleared', () => {
    renderEditor({ ...draft, startTimeOfDay: '' });
    const rowHeaders = screen.getAllByRole('rowheader');
    expect(rowHeaders[0]).toHaveTextContent('Start');
    expect(rowHeaders[3]).toHaveTextContent('+3h');
  });

  it('updates only the edited hour', () => {
    const { onChange } = renderEditor();
    fireEvent.change(screen.getByLabelText('Temperature (°C) at 10:00'), {
      target: { value: '25' },
    });
    expect(onChange).toHaveBeenCalledWith(
      updateSandboxHour(draft, 2, { temperatureC: 25 }),
    );
  });

  it('keeps a cleared field empty without committing 0, until blur', () => {
    const { onChange } = renderEditor();
    const input = screen.getByLabelText('Temperature (°C) at 08:00');
    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue(null);
    fireEvent.blur(input);
    expect(input).toHaveValue(18);
  });

  it('clamps out-of-range percentages and negative amounts', () => {
    const rainy = updateSandboxHour(draft, 0, { precipitationType: 'rain' });
    const { onChange } = renderEditor(rainy);
    fireEvent.change(screen.getByLabelText('Humidity (%) at 08:00'), {
      target: { value: '150' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      updateSandboxHour(rainy, 0, { humidityPercent: 100 }),
    );
    fireEvent.change(
      screen.getByLabelText('Precipitation amount (mm) at 08:00'),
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
      screen.getByLabelText('Precipitation amount (mm) at 08:00'),
    ).toBeDisabled();
    expect(
      screen.getByLabelText('Precipitation amount (mm) at 09:00'),
    ).toBeEnabled();
  });

  it('starts new rain at 1 mm rather than a silent 0 mm', () => {
    const { onChange } = renderEditor();
    fireEvent.change(screen.getByLabelText('Precipitation at 08:00'), {
      target: { value: 'rain' },
    });
    expect(onChange).toHaveBeenCalledWith(
      updateSandboxHour(draft, 0, {
        precipitationType: 'rain',
        precipitationAmountMm: 1,
      }),
    );
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = renderEditor();
    expect(await axe(container)).toHaveNoViolations();
  });
});
