# Publove

Working repository name for a UK pub discovery app, starting in London. Find a beer garden that still has sun when you arrive, a cosy pub with a fire, or a Sunday roast worth travelling for.

## Development branches

- `feature/sun` — Build the outdoor seating finder with garden and terrace zones, date and time filters, and estimated sun-to-shade timelines with clear confidence labels.
- `feature/snug` — Build the cosy pub finder with verified fireplaces, indoor seating and atmosphere filters.
- `feature/naming` — Develop the app name, tagline and brand direction around sunny gardens and cosy pubs.
- `feature/roasts` — Build Sunday roast rankings by area, with scoring criteria, review counts and national browsing.
- `feature/map` — Build the shared map with pub labels, a live sun bearing and a time slider. Preserve a usable list when map tiles are unavailable.
- `feature/venue-data` — Define the shared venue schema and start with London. Track source URLs, verification dates and unknown values for pub amenities.
- `feature/design` — Build the shared mobile-first homepage, navigation and visual system for both seasonal modes.

Shared venue records should serve Sun, Snug, the map and roast rankings. Keep estimated outdoor sunlight distinct from current cloud cover and show when venue details were last verified. Open pull requests into `main` for integration.

## London pub map

The [map entry point](map/index.html) is available at `/map/` when this repository is served from its root. Serve the repository using a local static HTTP server for development.

The map and searchable list share the six starter records in `data/venues.js`. Venue IDs match the Snug records so future venue and amenity data can join on ID. Coordinates include a source and check date. The list and solar controls work independently of Leaflet and OpenStreetMap tiles.

Solar readings use London local time, including the spring and autumn clock changes. The reference starts at central London and switches to a pub when selected. The calculation uses the [NOAA solar position approximation](https://gml.noaa.gov/grad/solcalc/solareqns.PDF). Pub-level shade and cloud cover are unmodelled.
