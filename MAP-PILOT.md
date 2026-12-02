# Publove map pilot

Serve the repository over HTTP to browse `pubs/london.json`. The OpenStreetMap snapshot is licensed under ODbL 1.0. Run `node scripts/import-london-pubs.mjs` to refresh it. Use the matching `osm-node-…`, `osm-way-…` or `osm-relation-…` ID in the private pilot configuration to connect updates to an existing map entry.

## Connect a venue

1. Create `venues.local.json` next to the server using the format below. Verify the pub’s location, amenities and usual beer styles before adding it. Generate a unique random staff code for each pub, at least 24 characters long.
2. Run `node server.mjs` on Node 20+ from the repo root. Open `http://127.0.0.1:8080/`. For a shared pilot, host a single instance behind HTTPS and mount persistent storage. Set `PUBLOVE_VENUES` and `PUBLOVE_STATE` to the private configuration and writable state paths.
3. Send the deployed URL ending in `/#staff` and the individual staff code to authorised staff. Staff select the pub and seating area, then post an update. The public view polls every 30 seconds. Updates expire after one hour.

```json
[
  {
    "id": "sample-pub",
    "name": "Example Pub",
    "area": "London",
    "lat": 51.49,
    "lng": -0.23,
    "garden": true,
    "beer": ["Lager", "Cask ale"],
    "staffCode": "replace-with-a-unique-random-code"
  }
]
```

The app shows the estimated direction of the sun over central London. That direction alone cannot determine whether a specific garden is shaded. Beer labels describe the usual selection.
