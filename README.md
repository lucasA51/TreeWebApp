# Arbor Dashboard

An interactive map of urban tree coverage and heat, starting with São Luís, Maranhão. It is a static site: a Python pipeline prepares the data offline, and the browser streams it from plain files.

**Status: Phase 1 of 5.** The map shows street arborization on H3 hexagons. Heat, canopy, climate charts and comparison come in later phases.

Street arborization is the share of block faces with at least one tree, from IBGE's Censo 2022. If the pipeline has to fall back to generated values, `is_fixture` is `true` in `web/public/data/<city>/<city>_metrics.json` and the app shows a "Sample data" warning.

## Run the web app

Needs Node 20.9 or later. The exported data is committed, so the pipeline is not required.

```bash
cd web
npm install
npm run dev        # http://localhost:3000
```

`npm run build` writes the static site to `web/out`, and `npm run preview` serves it. The host must support HTTP Range requests. To keep the data on another origin, such as an R2 bucket, build with `NEXT_PUBLIC_DATA_BASE_URL=https://…`; that origin must allow CORS and the `Range` header.

## Rebuild the data

Needs Python 3.11 or later and [tippecanoe](https://github.com/felt/tippecanoe#installation) (`brew install tippecanoe`, or build it from source on Linux).

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r etl/requirements.txt
python etl/scripts/01_fetch_sources.py    # add --offline to skip every download
python etl/scripts/02_build_h3_grid.py
python etl/scripts/03_export_tiles.py
```

Each script accepts `--city <id>`. If IBGE cannot be reached, step 1 generates sample data, unless the published data is already real.

| Data | Source | If unreachable |
| --- | --- | --- |
| Street trees per block face | IBGE Censo 2022, by census tract | Sample data calibrated to the city mean |
| Municipal boundary | IBGE | Overture Maps, then the bounding box |
| Neighborhood names | IBGE, else the nearest Overture place | "Unnamed area" |
| Basemap | Overture Maps (OpenStreetMap, ODbL) | Boundary only |

## Add a city

Add a block to `etl/config/cities.yaml` and run the three scripts. Nothing else names a city.

## Checks

```bash
cd web && npm run typecheck && npm run lint && npm test && npm run build
python -m pytest etl/tests     # from the repository root, after an export
```

The field list in `web/src/types/spatial.ts` is the data contract, and a test fails if the pipeline drifts from it.
