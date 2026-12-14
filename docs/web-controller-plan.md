# Web Controller Plan

## Goal

The web app is the controller for what appears on the LED board.
The board and web app must use the same source of truth (`config/board.json`) and the same schedule derivation logic.

## Core Functionality

1. Configure board content:
   - Station list (ordered)
   - Rotation interval (`rotation_seconds`)
   - Refresh interval (`refresh_seconds`)
2. Preview exact board sequence:
   - Derived `(station_id, route_id)` schedule in display order
3. Validate and apply config safely:
   - Reject invalid station ids
   - Use config `version` to avoid overwriting stale edits
4. Show board runtime health:
   - Current view and last render timestamp (heartbeat file)
5. Show arrivals for configured stations:
   - Debug/info panel tied to configured stations

## Current Controller UI Scope

The user-facing controller is intentionally limited to station membership,
station order, rotation timing, and refresh timing. Changes autosave through the
versioned config API. Schedule, status, and arrivals endpoints remain available
for debugging and future surfaces but are not rendered in the focused UI.

## API Baseline (Implemented)

- `GET /api/stations`
  - Query: optional `q` search string
  - Returns station id, name, and lines
- `GET /api/board/config`
  - Returns normalized config + warnings + schedule preview
- `PUT /api/board/config`
  - Validates and writes config
  - Uses `version` optimistic locking (`409` on mismatch)
- `GET /api/board/schedule`
  - Returns derived schedule preview from current config
- `GET /api/board/status`
  - Returns heartbeat payload if available, else `status=unknown`
- `GET /api/board/arrivals`
  - Returns real-time arrivals for all configured stations
  - Used by the Live Arrivals panel in the web controller

## Config Contract

```json
{
  "version": 1,
  "stations": ["B10", "127", "A28"],
  "rotation_seconds": 5,
  "refresh_seconds": 30,
  "citibike_station_id": "66dbc551-0aca-11e7-82f6-3863bb44ef7c"
}
```

## Incremental Build Steps

1. API baseline (done)
   - Keep this stable for frontend iteration.
2. Controller UI (done)
   - Mobile-first station picker and ordered list with shared MTA route logos
   - Touch/pointer drag ordering and keyboard arrow reordering
   - Autosaving rotation and refresh interval controls wired to
     `PUT /api/board/config`
3. Runtime status integration
   - `led_board.py` writes heartbeat JSON periodically
   - Web status panel reads `/api/board/status`
4. Arrivals debug API (done)
   - Keep station arrivals available at `/api/board/arrivals`
   - Do not add arrival actions to the focused controller surface
5. Mobile-ready extension
   - Reuse the same control API for mobile app later

## Non-Goals (for now)

- User auth/accounts
- Remote multi-user conflict resolution beyond simple version locking
- Full board-render simulation in browser
