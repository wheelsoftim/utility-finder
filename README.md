# Alaska Utility Finder

Mobile-first Cloudflare Worker that lets Alaska tenants and residents enter a street address and see who provides **electric, natural gas, water, sewer, trash, and internet** service there, with official phone numbers and start-service links.

Built to be easy for **landlords** to fork and host for their own tenants with no API keys, no ads, no sign-in, and no address logging.

## Deploy your own (for landlords & forks)

You can run your own copy on Cloudflare Workers free tier in a few minutes:

1. **Fork this repository** on GitHub and clone it (or download the files).
2. **Install dependencies / Wrangler** (Node.js 18+ required):
   ```bash
   npx wrangler login
   npx wrangler deploy
   ```
   By default `wrangler.toml` deploys to your `*.workers.dev` subdomain with no route changes needed.
3. **Customize branding & links** in `src/config.js` (see the table below), then run `npx wrangler deploy` again.
4. *(Optional)* **Enable weekly source validation in KV**:
   ```bash
   npx wrangler kv namespace create UTILITIES_KV
   ```
   Copy the returned `id` into the commented `[[kv_namespaces]]` block in `wrangler.toml`. A weekly cron (`0 12 * * SUN`, Sundays 12:00 UTC) will verify GIS endpoints and official provider URLs and update the page's "Last validated" date.

### What to change in `src/config.js`

| Setting | What it controls | Example for a landlord fork |
|---|---|---|
| `appName` / `shortName` | Page title, manifest name, PWA title | `"49th State Rentals Utility Guide"` |
| `basePath` | URL path prefix (`""` serves at `/`) | `"/utilities"` or `""` |
| `brand.name` / `brand.link` | Top-left header bar brand and link | `"Your Rentals"` / `"https://yourrentals.com"` |
| `brand.show` | Set `false` to hide the `<wot-bar>` header | `false` |
| `brand.hideOnHosts` | Hostnames where `<wot-bar>` stays hidden | `["example-rentals.com"]` |
| `apps` | Links in the `<wot-bar>` app switcher | Your own links or `[]` |
| `trashAppUrl` | Target for the "Check pickup days" button | `"/trash"` or `"https://wheelsoftim.com/trash"` |
| `examples` | Quick example address buttons under search | Your property addresses or nearby landmarks |
| `disclaimer` | Footer notice for tenants | Add landlord-paid utility notes if helpful |
| `telemetry` | Optional weekly anonymous hello ping (coming soon; sends only app name, version, and hostname — **never** addresses, searches, or visitor data) | `false` to disable |

To serve on your own custom domain instead of `*.workers.dev`, uncomment and edit `routes` in `wrangler.toml`.

## Public GIS & data sources

No API keys are required. All lookups happen on demand and no queries are stored.

### Address geocoding & boundaries
- **Municipality of Anchorage Address Points**: `https://services2.arcgis.com/Ce3DhLRthdwbHlfF/arcgis/rest/services/Addresses_Hosted/FeatureServer/0`
- **MOA Boundary**: `https://services2.arcgis.com/Ce3DhLRthdwbHlfF/arcgis/rest/services/MOA_Boundary/FeatureServer/0`
- **Mat-Su Borough Address Points**: `https://maps.matsugov.us/map/rest/services/OpenData/PublicSafety_Addresses/MapServer/0`
- **Mat-Su City Boundaries (Palmer, Wasilla, Houston)**: `https://maps.matsugov.us/map/rest/services/OpenData/Administrative_CityBoundaries/FeatureServer/0`
- **Rest of Alaska Fallback**: U.S. Census Geocoder (`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress`)

### Utility service-area GIS layers (point-in-polygon)
- **RCA Electric Service Areas** (Chugach Electric, MEA, GVEA, HEA, AEL&P, etc.):
  `https://maps.commerce.alaska.gov/server/rest/services/Services/CDO_Utilities/MapServer/90`
- **RCA Water Service Areas**:
  `https://maps.commerce.alaska.gov/server/rest/services/Services/CDO_Utilities/MapServer/91`
- **RCA Sewer Service Areas**:
  `https://maps.commerce.alaska.gov/server/rest/services/Services/CDO_Utilities/MapServer/92`
- **RCA Natural Gas Service Areas** (ENSTAR, Interior Gas Utility):
  `https://maps.commerce.alaska.gov/server/rest/services/Services/CDO_Utilities/MapServer/93`
- **AWWU Certified Boundaries** (Water layer `1`, Sewer layer `0`):
  `https://services9.arcgis.com/9bTu0Bx1uBAJ9l8T/arcgis/rest/services/AWWU_Certified_Boundaries/FeatureServer`
- **MOA Solid Waste Services (SWS) Area & Curbside Days**:
  - `https://services2.arcgis.com/Ce3DhLRthdwbHlfF/arcgis/rest/services/SWS_Service_Areas_Hosted/FeatureServer/0`
  - `https://services2.arcgis.com/Ce3DhLRthdwbHlfF/arcgis/rest/services/SWS_Residential_Curbside_Trash_Days_Hosted/FeatureServer/0`
- **Alaska Waste Curbside Check**: ReCollect API (`https://api.recollect.net/api`, areas `WC-2411` and `WC-2420`)
- **Internet**: Displayed strictly as "Check availability" links (GCI, Alaska Communications, MTA, T-Mobile Home Internet, Starlink) without claiming address-level availability.

## Files

- `src/config.js` — Single config file for forks and branding
- `src/providers.js` — Official utility contact info, start-service links, and source URLs
- `src/lookup.js` — Address suggest, spatial utility lookup, catalog validation, and weekly health checks
- `src/router.js` — HTTP route handler (`/utilities`, `/utilities/api/*`, `/utilities/manifest.json`, `/utilities/icon.svg`, `/utilities/shared/bar.js`, `/utilities/config.js`)
- `src/page.js` — Mobile-first HTML/CSS/JS UI with Leaflet + OpenStreetMap
- `src/shared/bar.js` — `<wot-bar>` Shadow DOM Web Component header
- `src/worker.js` — Cloudflare Worker `fetch` + `scheduled` entrypoint
- `test/utility.test.mjs` — Unit and router tests (run with `npm test`)

## Local development & tests

```bash
npm test
npx wrangler dev
```

Open `http://localhost:8787/utilities` (or `http://localhost:8787/`, which redirects to `/utilities`). Health JSON is at `http://localhost:8787/utilities/api/health`.

## Privacy & Disclaimer

- No API keys required. No addresses or searches are stored or logged on the server.
- Informational only — tenants should always confirm utility responsibility, hookups, and move-in requirements with their landlord and the provider.
- Licensed under the [MIT License](LICENSE).
