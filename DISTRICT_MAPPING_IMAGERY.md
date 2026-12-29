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

## Phase 2 — local district builder

- Start with the Franktown preset or enter a U.S. city/town or complete station address. Explicitly submitted searches use the public U.S. Census TIGERweb place service (incorporated and census-designated places) or Census address geocoder. No key is needed. A search result is only a map center, not an official station or district boundary. Coordinates remain available if a search fails or for non-U.S. areas.
- Load the surrounding 1–10 km square of road geometry. Draw a simple polygon within that square, in corner order, then save. Roads are geometrically clipped to the saved polygon; resetting it restores the full square. Use the map center button or tap after panning/zooming.
- Add individually verified station, hydrant, cistern, water supply, school, gate, dead-end or other landmark locations. No gate codes, private access details or sensitive records. Only add locations appropriate to share.
- The browser stores up to 20 area profiles (up to 100 corners and 100 landmarks per profile). District setup JSON includes the user-selected area, polygon and landmark coordinates; share only with authorized training personnel. Import requires the matching center and map width, and confirmation before replacing existing setup. Road geometry is loaded separately. Clearing the cached map does not delete saved profiles.
- Practice and Test offer street identification, intersection pairs, and landmark questions, or a mixture. Each category requires four different answer choices. Intersections are inferred from coincident road vertices, not graphic crossings, and may still reflect incomplete or inaccurate provider data (including bridges). Dead ends are manually marked and included in landmark questions; no automated access or route inference. Co-located landmark locations are skipped in tests because they would be ambiguous.
- A rate-limited same-origin Netlify function forwards only submitted place/address searches to the Census APIs without storing them. This uses the existing hosting allowance; no paid mapping API or key is required. No account or server-side profile storage is introduced. This is a **training aid**, not an official district map, routing tool, or qualification assessment. Review all road geometry, boundaries and locations with local department records.

## Phase 3 — Virtual Response drill

Select Virtual Response after loading a district. Use a saved Fire station landmark or the explicitly fictional demo station. In Learn mode, add a **Dispatch address** landmark at a department-verified public training address (enter the address as its name and place the map marker). Addresses are stored and shared with the existing local district profile; do not enter actual patient information or private incident details. Saved addresses are prioritized, and simulated intersection dispatches fill the remaining drill questions. No house numbers are invented.

The local drill generates up to ten multiple-choice road sequences, displays the start and dispatch markers, provides immediate feedback and highlights the reference path, then gives a score, elapsed time, and review. Routes are calculated over the named segments inside the loaded district boundary, using shared vertices and distance weights; stations and address markers must be within approximately 150 m of a named segment. Unreachable or ambiguous destinations are skipped. Shortest here means shortest in this limited **undirected training graph**, not the fastest, safest, or legally usable real-world route. The graph does not validate grade separation, one-way or turn restrictions, traffic, road closures, apparatus clearance, gates, or official response procedures. It is never operational navigation. No routing API or additional provider fee is required.

## Current device location

The **Use my GPS location & load map** button requests one browser location fix, rounds the center to four decimal places, and loads road geometry around it using the selected map width (default 5 km). It does not create a fire-station marker or reverse-geocode the user. There is no continuous tracking or routing service; the existing public map requests receive the selected bounds, and the locally cached map includes the center. GPS may be unavailable, denied, timed out, or too approximate; city/station search, coordinates and the Franktown preset remain available. On supported phones the browser uses the device's location services, and HTTPS and permission are required.

## Wider rural street-identification view

Street identification in Practice and Test now starts at a wider zoom, permits pan and zoom, shows surrounding road geometry and saved landmarks, and hides all street names throughout the quiz (Practice still reveals the correct answer in the feedback text). The background shows all loaded roads even outside a custom training polygon, and requests a visual-only map at twice the selected map width from the same road-data source once per loaded district. The original area and polygon still determine the questions and scored answers. Intersection and landmark questions keep their previous hidden-label behavior; Virtual Response routing stays limited to the selected district. If the broader road request fails or is too large, the existing road map remains usable. Landmark labels are user-supplied, not automatic points of interest.

## Student and instructor training upgrade

The active quiz uses a compact map-first view with sticky progress/timer, a distance scale, stronger target highlighting and separate focus/wider-view controls. Street labels remain hidden throughout Test and ordinary Practice; a learner may explicitly reveal them only after an incorrect Practice street answer. Retry missed questions and expert typed-street recall are available. Difficulty filters target streets rather than reducing the distractor pool, and the requested 10/20/25/50 questions are capped by verified available questions. Time and passing targets are configurable. Rural map widths may be selected up to 25 km, but public providers may reject dense or wide requests.

The deployed site's permissions policy permits geolocation for its own origin, not third-party frames; the browser still requires user permission and the app requests a single fix only. Camera and microphone remain disabled.

Version 2 instructor JSON packages include the raw road snapshot, area, boundary, landmarks and exam settings. Students can import them from setup on a fresh device without first loading a matching map. Version 1 files still work after loading the matching area. Packages are limited to 4 MB; share only with intended learners, not as a public location database.

Virtual Response supports ordered street selection and checks the connected road graph rather than requiring a particular reference sequence. Alternative connected routes are accepted, but are not verified for traffic, turn restrictions, access or apparatus safety. A traditional multiple-choice route option remains available. Results may be downloaded or copied for instructor review in Roadmap; up to 20 results are saved locally on this device and can be cleared. No result is automatically submitted or certified by Responder Roadmap. Authenticated cross-product submission and hosted district links/QRs are future integration work.
