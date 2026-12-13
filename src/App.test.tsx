import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { axe } from 'jest-axe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { ToneAudioRenderer } from './audio/toneAudioRenderer';
import {
  DEFAULT_SANDBOX_VALUES,
  sandboxValuesToTimeline,
} from './sandbox/sandboxTimeline';
import { buildScorePlan } from './sonification/buildScorePlan';
import { DEFAULT_MAPPING } from './sonification/defaultMapping';
import * as geocoding from './location/geocoding';
import * as openMeteo from './weather/openMeteo';
import { clearWeatherCache } from './weather/weatherCache';

const fakeForecast: openMeteo.OpenMeteoResponse = {
  timezone: 'UTC',
  timezone_abbreviation: 'UTC',
  utc_offset_seconds: 0,
  current: { time: '2026-09-24T09:00' },
  hourly: {
    time: ['2026-09-24T09:00'],
    temperature_2m: [3],
    relative_humidity_2m: [61],
    cloud_cover: [45],
    precipitation: [0],
    snowfall: [0],
  },
  daily: { temperature_2m_max: [5], temperature_2m_min: [1] },
};

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    clearWeatherCache();
    vi.spyOn(openMeteo, 'fetchForecast').mockResolvedValue(fakeForecast);
  });

  it('renders the app heading', () => {
    render(<App />);
    expect(
      screen.getByRole('heading', { name: 'Weather Beats' }),
    ).toBeInTheDocument();
  });

  it('updates the display panel when the sandbox input changes', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Temperature (°C)'), {
      target: { value: '30' },
    });
    // Sandbox input is always Celsius; the panel shows the default unit (°F).
    expect(screen.getByText('86°F')).toBeInTheDocument();
  });

  it('converts the displayed temperature when the unit toggle changes', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Temperature (°C)'), {
      target: { value: '30' },
    });
    expect(screen.getByText('86°F')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('°C'));

    expect(screen.getByText('30°C')).toBeInTheDocument();
  });

  it('re-themes the page to match the classified weather state as sandbox input changes', () => {
    render(<App />);
    fireEvent.click(screen.getByLabelText('Sandbox'));
    expect(document.documentElement.dataset.state).toBe('fair');

    fireEvent.change(screen.getByLabelText('Precipitation'), {
      target: { value: 'rain' },
    });
    expect(document.documentElement.dataset.state).toBe('rainy');

    fireEvent.change(screen.getByLabelText('Precipitation'), {
      target: { value: 'none' },
    });
    fireEvent.change(screen.getByLabelText('Temperature (°C)'), {
      target: { value: '5' },
    });
    expect(document.documentElement.dataset.state).toBe('too-cold');
  });

  it('falls back to Oakland when geolocation is unavailable, as in this test environment', () => {
    render(<App />);
    expect(
      screen.getByText(/Oakland, California \(fallback\)/),
    ).toBeInTheDocument();
  });

  it('updates the active location when a search resolves', async () => {
    vi.spyOn(geocoding, 'searchPlaces').mockResolvedValue([
      { name: 'Paris', latitude: 48.85, longitude: 2.35, country: 'France' },
    ]);
    render(<App />);

    fireEvent.change(screen.getByLabelText('Search for a place'), {
      target: { value: 'Paris' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText(/Paris, France/)).toBeInTheDocument();
  });

  it('shows live weather for the active location once it loads', async () => {
    render(<App />);
    expect(screen.getByText('Loading weather…')).toBeInTheDocument();

    expect(
      await screen.findByRole('heading', { name: 'Live weather' }),
    ).toBeInTheDocument();
    expect(screen.getByText('37°F')).toBeInTheDocument(); // 3°C -> 37.4°F
  });

  it('disables Play while live weather is loading, so an eager click cannot play stale sandbox data', async () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled();

    expect(await screen.findByRole('button', { name: '▶ Play' })).toBeEnabled();
  });

  it('shows what is playing, from the live weather, once Play is pressed', async () => {
    vi.spyOn(ToneAudioRenderer.prototype, 'play').mockResolvedValue();
    vi.spyOn(ToneAudioRenderer.prototype, 'getPositionSeconds').mockReturnValue(
      2,
    );
    render(<App />);
    const panel = within(
      screen.getByRole('region', { name: "What you're hearing" }),
    );
    expect(panel.getByText(/^Press Play/)).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: '▶ Play' }));

    expect(await panel.findByText('2.0s of 7s')).toBeInTheDocument();
    expect(panel.getByText(/^Now/)).toHaveTextContent('37°F');
  });

  it('switches the panel to a new piece only once play() has stopped the old one', async () => {
    let started!: () => void;
    vi.spyOn(ToneAudioRenderer.prototype, 'play').mockReturnValue(
      new Promise<void>((resolve) => (started = resolve)),
    );
    vi.spyOn(ToneAudioRenderer.prototype, 'getPositionSeconds').mockReturnValue(
      0,
    );
    render(<App />);
    const panel = within(
      screen.getByRole('region', { name: "What you're hearing" }),
    );

    fireEvent.click(await screen.findByRole('button', { name: '▶ Play' }));
    expect(panel.getByText(/^Press Play/)).toBeInTheDocument();

    await act(async () => started());
    expect(panel.getByText('0.0s of 7s')).toBeInTheDocument();
  });

  it('returns the panel to idle, its live region cleared, once the piece ends', async () => {
    let ended!: () => void;
    vi.spyOn(ToneAudioRenderer.prototype, 'play').mockImplementation(
      async (_plan, onEnded) => {
        ended = onEnded!;
      },
    );
    vi.spyOn(ToneAudioRenderer.prototype, 'getPositionSeconds').mockReturnValue(
      2,
    );
    render(<App />);
    const region = screen.getByRole('region', { name: "What you're hearing" });
    fireEvent.click(await screen.findByRole('button', { name: '▶ Play' }));
    const live = region.querySelector('[aria-live]');
    await waitFor(() => expect(live).toHaveTextContent(/^Now/));

    act(() => ended());

    expect(within(region).getByText(/^Press Play/)).toBeInTheDocument();
    expect(live).toBeEmptyDOMElement();
  });

  it('themes the page by the live weather until Sandbox is chosen to play', async () => {
    render(<App />);
    await screen.findByRole('heading', { name: 'Live weather' });
    await waitFor(() =>
      expect(document.documentElement.dataset.state).toBe('too-cold'),
    ); // 3°C

    fireEvent.click(screen.getByLabelText('Sandbox'));
    expect(document.documentElement.dataset.state).toBe('fair'); // 18°C
  });

  it('plays the sandbox timeline once Sandbox is chosen', async () => {
    const play = vi
      .spyOn(ToneAudioRenderer.prototype, 'play')
      .mockResolvedValue();
    render(<App />);
    fireEvent.click(screen.getByLabelText('Sandbox'));
    fireEvent.change(screen.getByLabelText('Temperature (°C)'), {
      target: { value: '30' },
    });

    fireEvent.click(await screen.findByRole('button', { name: '▶ Play' }));

    const [plan] = play.mock.calls[0];
    const expected = buildScorePlan(
      sandboxValuesToTimeline({ ...DEFAULT_SANDBOX_VALUES, temperatureC: 30 }),
      DEFAULT_MAPPING,
      'now',
    );
    expect(plan.tracks).toEqual(expected.tracks);
  });

  it('offers only Now mode for the one-hour sandbox, keeping Next 12h for live weather', async () => {
    const forecast = structuredClone(fakeForecast);
    const hours = Array.from({ length: 13 }, (_, i) => i);
    forecast.hourly = {
      time: hours.map((i) => `2026-09-24T${String(9 + i).padStart(2, '0')}:00`),
      temperature_2m: hours.map(() => 3),
      relative_humidity_2m: hours.map(() => 61),
      cloud_cover: hours.map(() => 45),
      precipitation: hours.map(() => 0),
      snowfall: hours.map(() => 0),
    };
    vi.spyOn(openMeteo, 'fetchForecast').mockResolvedValue(forecast);
    render(<App />);
    fireEvent.click(await screen.findByLabelText('Next 12h (12s)'));
    await screen.findByRole('heading', { name: 'Live weather' });

    fireEvent.click(screen.getByLabelText('Sandbox'));
    expect(
      screen.getByLabelText('Next 12h (12s) (unavailable)'),
    ).toBeDisabled();
    expect(screen.getByLabelText('Now (6s)')).toBeChecked();

    fireEvent.click(screen.getByRole('radio', { name: 'Live weather' }));
    expect(screen.getByLabelText('Next 12h (12s)')).toBeChecked();
  });

  it('disables Play while the sandbox has no time of day, instead of throwing', () => {
    render(<App />);
    fireEvent.click(screen.getByLabelText('Sandbox'));
    fireEvent.change(screen.getByLabelText('Time of day'), {
      target: { value: '' },
    });
    expect(
      screen.getByRole('button', { name: '▶ Play (set a time of day)' }),
    ).toBeDisabled();
  });

  it('shows an error and offers only the sandbox when the live weather request fails', async () => {
    vi.spyOn(openMeteo, 'fetchForecast').mockRejectedValue(
      new Error('Weather request failed: 500'),
    );
    render(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Weather request failed: 500',
    );
    expect(screen.getByLabelText('Live weather (unavailable)')).toBeDisabled();
    expect(screen.getByLabelText('Sandbox')).toBeChecked();
    expect(screen.getByRole('button', { name: '▶ Play' })).toBeEnabled();
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = render(<App />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
