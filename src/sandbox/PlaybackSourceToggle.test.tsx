import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { describe, expect, it, vi } from 'vitest';
import { PlaybackSourceToggle } from './PlaybackSourceToggle';

describe('PlaybackSourceToggle', () => {
  it('calls onChange with the selected source', () => {
    const onChange = vi.fn();
    render(<PlaybackSourceToggle source="live" onChange={onChange} />);

    fireEvent.click(screen.getByLabelText('Sandbox'));

    expect(onChange).toHaveBeenCalledWith('sandbox');
  });

  it('reflects the current source as the checked option', () => {
    render(<PlaybackSourceToggle source="sandbox" onChange={vi.fn()} />);
    expect(screen.getByLabelText('Sandbox')).toBeChecked();
    expect(screen.getByLabelText('Live weather')).not.toBeChecked();
  });

  it('disables live weather when it is unavailable', () => {
    render(
      <PlaybackSourceToggle
        source="sandbox"
        liveUnavailable
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByLabelText('Live weather (unavailable)')).toBeDisabled();
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = render(
      <PlaybackSourceToggle source="live" onChange={vi.fn()} />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
