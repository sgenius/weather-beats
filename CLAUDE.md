# Project memory for Claude Code sessions

Read this first, then `PLAN.md` (product/architecture) and
`coding-standards.md` (process/style rules). The tracking issue,
[#14](https://github.com/sgenius/weather-beats/issues/14), is the
authoritative PR-by-PR checklist for Stage 1 - check it for current status
before starting new work; it's kept current after every merge.

## Where things stand

Stage 1 (MVP) steps 1-8 of 10 are merged: data display panel, location +
units, live Open-Meteo weather, the sonification core (`buildScorePlan`, both
"now" and "next12h" modes), the Tone.js audio renderer, full transport
controls (mode toggle, restart/pause/stop/volume), and the "what you're
hearing" panel synced to playback. The app is audible end-to-end: press Play
in the running app to hear it.

Next up: step 9, the full sandbox, split into 9a-9f on the tracking issue
(source toggle, multi-hour timeline model + editor, presets, per-track
volume, mapping tweaks). After that: step 10 (polish + exit criteria).

## Workflow conventions this project has used throughout

- **One PR per tracking-issue step**, branched directly off `main`
  (`claude/stage1-<short-name>`), never stacked on another feature branch.
  A step that would exceed the ~250-line soft cap (400 hard cap, enforced by
  the `pr-size` CI check) splits into `5a`/`5b`-style sub-steps - each still
  its own PR, reviewed and merged before the next starts.
- After opening a PR: update the tracking issue's checklist (add the PR
  link) and subscribe to the PR's activity, so automated reviews (Proofline)
  and CI results arrive in the working conversation and get handled as they
  land. Don't start the next PR until the reviewer says in the working
  conversation that the current one has been reviewed (coding-standards.md
  §4).
- After a PR merges: sync local `main`, update the tracking issue again if
  it wasn't already current.
- Full verification before every push: `npm run typecheck && npm run lint
  && npm run format:check && npm run test && npm run build`. For audio/UI
  changes, also drive the real app with a headless-Chromium Playwright
  script (dev server or `npm run build && npm run preview`) and check for
  console errors - unit tests alone have repeatedly missed real bugs here
  (see "Known resolved issues" below).
- Reply to each review comment inline (`pulls/{n}/comments/{id}/replies`).
  This has sometimes failed ("only one pending review per PR") because the
  review account and the posting account are the same identity in this
  setup; the fallback is a top-level PR comment summarizing the fixes. Never
  mark a review thread resolved - that's the reviewer's call
  (coding-standards.md §1).

## Audio engine gotchas (learned the hard way)

- **Tone.js effects backed by `AudioWorkletNode`** (`Tone.Freeverb`,
  `Tone.JCReverb`, `Tone.BitCrusher`) leave their input disconnected from
  their output until the worklet module finishes loading asynchronously.
  Chains built lazily on first use can have their first-ever note scheduled
  through a not-yet-connected effect - audible as a glitch/dropout on the
  very first play only. Prefer `Tone.Reverb` (convolution, native
  `ConvolverNode`) and explicitly `await` its `.ready` promise before
  scheduling notes or starting the transport.
- **Tone.Param automation needs an absolute audio-context time**, not a
  Transport-relative position. Schedule it via `transport.schedule(cb, pos)`
  and use the real time the callback receives - a bare Transport-relative
  number passed directly to `setValueAtTime` is only correct the instant the
  context's own clock happens to read near that value.
- **No gain staging = clipping.** Three simultaneous tracks (one a chord)
  summed at full velocity clip hard past 0dBFS. A `Tone.Limiter` alone isn't
  enough (a compressor's attack reacts to signal level over time, not an
  instantaneous sample peak) - fixed headroom ahead of the limiter is the
  actual fix.
- **Transport commands and `Transport.seconds` both run at `now()`**, a
  scheduling lookahead (~0.1s) ahead of what's audible (`Tone.immediate()`).
  `ToneAudioRenderer.getPositionSeconds()` reads at the audible moment but
  never before its latest start/pause/stop lands - otherwise a pause reads
  short of where it froze and a restart briefly reads the previous piece.
- `Transport.stop()` resets position to 0 natively; `Transport.pause()` does
  not (by design - that's what makes resume possible).

## Known resolved issues (don't re-introduce)

Three real audio bugs were found and fixed post-step-7, all in PR #28 (see
its description for the full investigation): master-bus clipping, a data
race where an eager first click could play stale sandbox-fallback data
before live weather resolved (fixed by disabling Play while
`liveWeather.status === 'loading'`), and the `Tone.Freeverb` worklet-startup
glitch above.

PR #32's review (step 8c) added two more: the transport lookahead above,
and screen readers not announcing an `aria-live` region's initial text -
the "what you're hearing" panel's weather live region is therefore always
mounted, empty while idle (stopping clears it, silently), and filled in
place when playback starts.
