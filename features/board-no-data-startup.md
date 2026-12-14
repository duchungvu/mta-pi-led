# Board stays visible without arrival data

## Status

DONE (implemented and tested locally; physical Pi verification pending)

## Problem

The normal runtime clears the panel before fetching feeds. If every scheduled
station/route has no arrivals (or feeds fail), the loop skips every view and never
renders the existing empty-arrival placeholders. A working panel can remain black
after a restart. Unavailable views are also checked every UI tick despite their
refresh cooldown.

## Intended behavior

- Draw station, route, direction labels, and empty-arrival placeholders before the
  first network request.
- Continue skipping unavailable routes when another scheduled view may have data.
- If all views are unavailable, keep a normal board view visible with `---`
  arrival placeholders rather than leaving the screen black or showing old times.
- Respect the unavailable-view cooldown and recover on the next feed refresh.
- Keep the existing panel hardware settings and train-data contracts.

## Checklist

- [x] Trace startup and unavailable-route rendering paths.
- [x] Reproduce with local regression tests, without Pi hardware or live feeds.
- [x] Render startup placeholders before fetching feeds.
- [x] Render empty arrivals when all views are unavailable and honor cooldowns.
- [x] Verify empty, missing, and errored feeds, mixed routes, and recovery.
- [x] Update README and FEATURES with behavior and Pi verification steps.

## Results

- The regression tests failed before the runtime fix, including the check that
  the screen has been rendered before the first feed request.
- All 23 project tests pass using an isolated temporary Python environment with
  the project's requirements installed.
- Rendering tests verify all six empty arrival slots draw `---` and present the
  frame through `SwapOnVSync`.
- Runtime tests cover one empty route, all routes empty, a missing/error snapshot
  replacing previously displayed arrivals, cooldown, recovery on feed refresh,
  and another route with arrivals in only one direction.

## Verify on the Pi

1. Sync from the development machine with `./scripts/sync/pi-sync.sh`.
2. On the Pi, run `./scripts/board/restart.sh` from the project root.
3. Confirm the station/route and `---` placeholders appear immediately, even if
   the configured station has no live arrivals.
4. Confirm live times replace placeholders when feed data becomes available.
5. If the display is still dark, inspect the application output with
   `tmux capture-pane -p -t mta-display -S -100`; this fix addresses the reproduced
   no-data path, but does not establish what happened on the Pi without its logs.

## Validation limits

The user confirmed the diagnostic test pattern works on the physical Pi/panel.
Runtime fixes are developed locally; sync and restart on the Pi are still needed
to confirm the cause of that particular outage.
