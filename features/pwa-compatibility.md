# Web Controller PWA Compatibility

## Status

DONE

## Goal

Make the mobile-first board controller installable and reliable as a Progressive
Web App across current mobile and desktop browsers.

## Implementation checklist

- [x] Serve the service worker from the origin root with full-app scope.
- [x] Serve a root web manifest with explicit app identity and scope.
- [x] Add standard, Apple touch, and Android maskable icons.
- [x] Cache the app shell and route icons without caching board API data.
- [x] Provide cached navigation fallback when the Pi is temporarily unreachable.
- [x] Respect iOS top and bottom safe-area insets in standalone mode.
- [x] Allow the Flask runtime to use a configured TLS certificate and key.
- [x] Add regression tests for manifest metadata and service-worker headers.

## Deployment note

Service workers require HTTPS on normal LAN hostnames. Plain HTTP remains useful
for development, but `http://hung-rpi.local:8080` cannot provide full PWA
installation or offline behavior in standards-compliant browsers. Configure a
certificate trusted by the target phone/computer with `WEB_SSL_CERT` and
`WEB_SSL_KEY`, or expose the controller through a trusted HTTPS reverse proxy or
tunnel.

## Verification

- All 15 repository tests pass.
- Browser loaded the root manifest, root-scoped worker, standard icon, maskable
  icon, and Apple touch icon without console warnings.
- After the local server was stopped, a reload still opened the cached app shell
  and showed the connection setup state.
