# Free district imagery

The District Mapping Academy works with no Google key: its Satellite View and Street View links use the official keyless Maps URLs. The configured area is available before road import, and in Learn mode selecting a named street centers the imagery links on a point on that street. The links open in a separate tab or the Google Maps app.

Optional inline views use only the Google Maps Embed API, not Maps JavaScript API, Street View Static API, Places, or routing APIs. To enable inline imagery:

1. In Google Cloud, create or choose a project, link a billing account, and enable **Maps Embed API only** for this key. Google lists Embed API requests at no charge.
2. Create a dedicated website-restricted browser API key. Set API restrictions to **Maps Embed API** only. Restrict HTTP referrers to the FireOpsSim custom domain and, if desired, the exact authorized deploy-preview host.
3. In Netlify site settings, configure the build-scoped variable `DISTRICT_MAPS_EMBED_PUBLIC_KEY` for the appropriate deploy context. This is intentionally a public browser key and must not be a server/secret or unrestricted key. Never commit it. The build generates the public config; without it the existing links work.
4. Trigger a deploy preview and check satellite, panorama availability, street selection, app switching, and Learn → Practice/Test transitions. External links remain available if a panorama is unavailable.

References: https://developers.google.com/maps/documentation/embed/usage-and-billing and https://developers.google.com/maps/documentation/urls/get-started

No paid API is requested. Imagery is not used for scored questions, downloaded, copied, cached, or used to derive the street dataset. Image availability varies; it is not an approved response map.
