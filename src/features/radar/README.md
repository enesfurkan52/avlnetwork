# AVL Network Radar data adapters

The radar UI and MapLibre layers consume typed adapters rather than transport-specific payloads.

## Aircraft realtime integration

Implement the future SignalR or WebSocket adapter behind `IRadarDataSource`, then switch the factory in `services/create-radar-data-source.ts`. Map components, interpolation, filtering, search, panels, and stores do not change. The intended production path is AVLpilot to the AVL Realtime Server to AVL Network Radar.

## Controller integration

Active controller data is isolated behind `IControllerDataSource` and is supplied by the public VATSIM adapter. A future AVL controller feed only needs another adapter plus an explicit factory change.

The browser retains only callsign, frequency, facility, visual range, and timestamps. Controller names and CIDs are neither mapped nor stored.

## Independently deployed sector data

`NEXT_PUBLIC_RADAR_SECTOR_DATA_BASE_URL` points to a static deployment containing the v2 `manifest.json`, its hashed index/navigation files, and source-specific hashed GeoJSON chunks. Production may move that directory to a CDN without rebuilding the frontend. The repository fetches the manifest network-first, caches the last valid version in Cache Storage, loads the compact FIR/airport overlay once, and lazily loads only sector chunks required by active controllers.

The dataset is generated from VATSpy (global airports and FIR/ARTCC), SimAware TRACON (APP/DEP/TWR), and VATGlasses (position ownership, vertical volumes, and detailed sectors). Source precedence is VATGlasses, then SimAware, then VATSpy. Every generated feature keeps its source and revision provenance; MapLibre shows the combined attribution.

Run `npm run generate:sectors` to refresh `public/radar/sectors`. Generation requires the build-only `VATGLASSES_COMMERCIAL_PERMISSION_REFERENCE` environment variable. Its value is validated but never written to the manifest, client bundle, logs, or generated data. `RADAR_SECTOR_SOURCE_ROOT` may point to local `vatspy`, `simaware`, and `vatglasses` clones for offline generator development; normal CI clones pinned upstream revisions itself.

`.github/workflows/update-radar-sector-data.yml` runs every six hours and on demand, validates all adapters, and uploads an independently deployable static artifact. Promote the whole artifact directory atomically to the URL configured by `NEXT_PUBLIC_RADAR_SECTOR_DATA_BASE_URL`; never publish a partial manifest/chunk set. A failed source or missing commercial permission leaves the previously deployed dataset untouched.
