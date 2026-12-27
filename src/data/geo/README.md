# The zooming map's base layers

`components/GeoMap` draws these, read by `lib/geo.ts`. They are Natural Earth's (public domain, naturalearthdata.com,
from github.com/nvkelso/natural-earth-vector), simplified and packed:

| File | Natural Earth layer | What |
| --- | --- | --- |
| `land-50.geo`, `land-10.geo` | `ne_50m_land`, `ne_10m_land` | the land, as rings |
| `lakes-50.geo`, `lakes-10.geo` | `ne_50m_lakes`, `ne_10m_lakes` | the lakes, as rings |
| `borders-50.geo`, `borders-10.geo` | `ne_50m_admin_0_boundary_lines_land`, `ne_10m_admin_0_boundary_lines_land` | country borders on land |
| `states-50.geo`, `states-10.geo` | `ne_50m_admin_1_states_provinces_lines`, `ne_10m_admin_1_states_provinces_lines` | state and province lines |
| `places.geo` | `ne_10m_populated_places_simple` | 7,342 places: a name, a rank, a population |

The map reads the 1:50m files out at the whole Earth and the 1:10m ones close in, each fetched once from the app's own
files. No county lines.
