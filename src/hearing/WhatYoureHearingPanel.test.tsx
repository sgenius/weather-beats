import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { describe, expect, it } from 'vitest';
import type { PlaybackMode, WeatherTimeline } from '../contracts';
import { buildScorePlan } from '../sonification/buildScorePlan';
import { DEFAULT_MAPPING } from '../sonification/defaultMapping';
import { WhatYoureHearingPanel } from './WhatYoureHearingPanel';

const timeline: WeatherTimeline = {
  timeZone: 'UTC',
  samples: Array.from({ length: 13 }, (_, i) => ({
    epochMs: Date.parse('2026-09-24T12:00:00Z') + i * 3_600_000,
    temperatureC: 10 + i,
    humidityPercent: 50,
    cloudCoverPercent: 20,
    precipitation:
      i >= 6
        ? { amountMm: 2, type: 'rain' as const }
        : { amountMm: 0, type: 'none' as const },
  })),
};

function renderPanel(mode: PlaybackMode, positionSeconds: number) {
  const plan = buildScorePlan(timeline, DEFAULT_MAPPING, mode);
  return render(
    <WhatYoureHearingPanel
      nowPlaying={{ plan, timeline }}
      unit="celsius"
      positionSeconds={positionSeconds}
    />,
  );
}

describe('WhatYoureHearingPanel', () => {
  it('shows the forecast hour playing at the current position', () => {
    renderPanel('next12h', 7.4);
    expect(screen.getByText(/^\+7h/)).toHaveTextContent(
      /17°C.*precipitation rain, 2\.0 mm/,
    );
    expect(screen.getByText('7.4s of 13s')).toBeInTheDocument();
  });

  it('describes every track at that position', () => {
    renderPanel('next12h', 0);
    for (const track of ['Percussion', 'Background', 'Foreground']) {
      expect(screen.getByText(track)).toBeInTheDocument();
    }
    expect(screen.getByText(/major chord/)).toBeInTheDocument();
  });

  it('stays on "Now" across the whole "now" piece and flags the fade', () => {
    renderPanel('now', 6.5);
    expect(screen.getByText(/^Now/)).toHaveTextContent('10°C');
    expect(screen.getByText(/fading out/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('max', '7');
  });

  it('marks each forecast hour on the progress bar in Next 12h mode only', () => {
    const { container, unmount } = renderPanel('next12h', 0);
    const ticks = container.querySelectorAll('.hearing-ticks span');
    expect(ticks).toHaveLength(12);
    expect(ticks[0]).toHaveStyle({ left: `${(1 / 13) * 100}%` });
    unmount();

    expect(
      renderPanel('now', 0).container.querySelector('.hearing-ticks'),
    ).toBeNull();
  });

  it('mounts the weather live region empty before the first Play, then fills that same node', () => {
    const plan = buildScorePlan(timeline, DEFAULT_MAPPING, 'now');
    const { container, rerender } = render(
      <WhatYoureHearingPanel unit="celsius" positionSeconds={0} />,
    );
    expect(screen.getByText(/^Press Play/)).toBeInTheDocument();
    const live = container.querySelector('[aria-live]');
    expect(live).toBeEmptyDOMElement();

    rerender(
      <WhatYoureHearingPanel
        nowPlaying={{ plan, timeline }}
        unit="celsius"
        positionSeconds={0}
      />,
    );
    expect(container.querySelector('[aria-live]')).toBe(live);
    expect(live).toHaveTextContent(/^Now .*10°C/);
  });

  it('announces only the weather line', () => {
    renderPanel('next12h', 3);
    expect(screen.getByText(/^\+3h/)).toHaveAttribute('aria-live', 'polite');
  });

  it('has no axe violations', async () => {
    const { container } = renderPanel('next12h', 3);
    expect(await axe(container)).toHaveNoViolations();
  });
});
