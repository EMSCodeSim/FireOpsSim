# District Mapping Academy

The academy uses one street map based on OpenStreetMap road geometry, with a U.S. Census TIGERweb fallback. No predefined district, Street View, satellite imagery, or paid maps key is used.

## Start studying
- Use device GPS (a one-time, permission-based location fix), or search for a station address or city.
- The academy loads roads for that location. Adjust the default 5 km width under advanced options as needed.
- The recommended study plan reviews a street batch, tests recognition and map selection, offers dispatch-location practice when available, and finishes with a timed knowledge check. An 80% score advances the student.
- On a phone, the map comes first; the next lesson and optional tools follow immediately below it. During a drill, the compact question, map, controls, and answers are prioritized.

## Instructor and manual tools
Custom boundaries, verified stations/landmarks, local district packages, manual practice/test, and response route exercises remain available. Saved data and study progress stay on the device. Results can be exported or copied for instructor review; nothing is automatically certified by Responder Roadmap.

Public map data may be incomplete, outdated, or inaccurate. Response route scoring checks a simplified road graph, not apparatus clearance, turn restrictions, traffic or official response procedures. This is a training aid, not operational navigation software.

## Development
The dated Census road snapshot under `tools/fixtures/` is for offline regression tests only. Runtime data is loaded solely for the user's selected location. The retired built-in demo is not restored or suggested; independently selected locations remain valid.
