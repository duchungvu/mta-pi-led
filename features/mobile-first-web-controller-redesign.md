# Mobile-first Web Controller Redesign

## Status

DONE

## Goal

Replace the controller dashboard with a focused, mobile-first interface for the
three supported configuration tasks:

1. Add or remove stations from the board.
2. Change station rotation and arrival refresh timing.
3. Drag stations to change their display order.

The same interface must expand cleanly for desktop browsers and preserve the
existing board config/API contract.

## Design decisions

- Autosave every valid change; do not add a separate save action.
- Keep connection recovery available only when the board is unreachable.
- Use the route icon files in `icons/` so station line identities match the LED
  board assets.
- Keep at least one station selected because the board config validator requires
  one valid station.
- Retain optimistic config version handling to avoid overwriting newer edits.

## Implementation checklist

- [x] Replace the old arrivals/status/preview dashboard markup.
- [x] Add responsive polished controller styling.
- [x] Add station search, route icons, removal, and autosaving timing controls.
- [x] Add full-row pointer-based mobile dragging and keyboard reordering support,
  including document-level tracking when mobile pointer capture is lost.
- [x] Show a lifted station-card preview, animated sibling movement, and a clear
  drop placeholder while reordering.
- [x] Serve existing route icons through the Flask controller.
- [x] Add controller route/template regression tests.
- [x] Verify unit tests and mobile/desktop browser layouts.

## Progress

- Approved the Clean Stack mock as the implementation direction.
- Confirmed station lines and route colors/assets against `data/mta_stations.json`
  and the existing files under `icons/`.
- Implemented the responsive controller in `src/templates/web_control.html`,
  `src/static/web_control.css`, and `src/static/web_control.js`.
- Added `/route-icons/<filename>` and runtime PWA caching for shared route logos.
- Verified add/remove, timing autosave, icon loading, and drag ordering in an
  isolated Chrome session backed by a temporary board config.
- All 13 unit tests pass.
