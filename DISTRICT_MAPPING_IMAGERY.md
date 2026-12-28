# Free district imagery

The District Mapping Academy works with no Google key: its Satellite View and Street View links use the official keyless Maps URLs. The configured area is available before road import, and in Learn mode selecting a named street centers the imagery links on a point on that street. The links open in a separate tab or the Google Maps app.

Optional inline views use only the Google Maps Embed API, not Maps JavaScript API, Street View Static API, Places, or routing APIs. To enable inline imagery:

1. In Google Cloud, create or choose a project, link a billing account, and enable **Maps Embed API only** for this key. Google lists Embed API requests at no charge.
2. Create a dedicated website-restricted browser API key. Set API restrictions to **Maps Embed API** only. Restrict HTTP referrers to the FireOpsSim custom domain and, if desired, the exact authorized deploy-preview host.
3. In Netlify site settings, configure the build-scoped variable `DISTRICT_MAPS_EMBED_PUBLIC_KEY` for the appropriate deploy context. This is intentionally a public browser key and must not be a server/secret or unrestricted key. Never commit it. The build generates the public config; without it the existing links work.
4. Trigger a deploy preview and check satellite, panorama availability, street selection, app switching, and Learn → Practice/Test transitions. External links remain available if a panorama is unavailable.

References: https://developers.google.com/maps/documentation/embed/usage-and-billing and https://developers.google.com/maps/documentation/urls/get-started

No paid API is requested. Imagery is not used for scored questions, downloaded, copied, cached, or used to derive the street dataset. Image availability varies; it is not an approved response map.

## Franktown road-data resilience
The initial 5 km Franktown preset includes a same-origin, dated road snapshot from **U.S. Census TIGERweb Transportation_LargeScale**, layers 0 (primary), 1 (secondary), and 2 (local). Source service:
https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation_LargeScale/MapServer

Source layer edition: January 1, 2026. Retrieved December 27, 2026. Bounds: west −104.781841, south 39.368898, east −104.723659, north 39.413862 (WGS84). Queries requested NAME, MTFCC and full geometry; coordinates rounded to six decimal places, and displayed geometries clipped to training bounds. The map contains 44 distinct named roads/routes within the training area. It is not the official Franktown Fire Protection District boundary.

Custom areas use OpenStreetMap first; if unavailable, request the same three U.S. Census road layers. Failed or incomplete provider responses do not replace a previously saved map. Source attribution is shown on each map. This is public training geography, not live response routing.
