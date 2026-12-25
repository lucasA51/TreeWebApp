# Arbor Dashboard

An interactive map of urban tree coverage and heat, starting with São Luís, Maranhão. It is a static site: a Python pipeline prepares the data offline, and the browser streams it from plain files.

**Status: Phase 2 of 5.** The map has layers for street arborization, canopy cover, heat, canopy and heat together, planting priority, and individual mapped trees. Climate charts, correlation and comparison come in later phases.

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

Each script accepts `--city <id>`. Step 1 takes a few minutes the first time, mostly for satellite images, and reuses those composites after that.

| Data | Source | If unreachable |
| --- | --- | --- |
| Street trees per block face | IBGE Censo 2022, by census tract | Sample data calibrated to the city mean |
| Population | IBGE Censo 2022, by census tract | Empty |
| NDVI and canopy | Sentinel-2, dry-season median | Empty |
| Ground temperature | Landsat 8/9, dry-season mornings | Empty |
| Built-up area and water | ESA WorldCover 2021 | Empty, and so is all satellite data |
| Individual trees | OpenStreetMap by Overpass | OpenStreetMap by Overture Maps |
| Municipal boundary | IBGE | Overture Maps, then the bounding box |
| Neighborhood names | IBGE, else the nearest Overture place | "Unnamed area" |
| Basemap | Overture Maps (OpenStreetMap, ODbL) | Boundary only |

Street trees are the only metric with sample data. When it is used, `is_fixture` is `true` in `<city>_metrics.json` and the app shows a warning. Step 1 refuses to replace real published data with sample or empty data unless you pass `--offline`.

### How the metrics are made

- **Canopy cover** is the share of land with NDVI of 0.6 or more. It counts any dense green vegetation, so some tall grass is included.
- **Heat** (`uhi_anomaly_delta_t`) is a cell's ground temperature minus the mean of all land in the municipality, forest and mangrove included. Ground temperature is not air temperature: on a sunny morning roofs and asphalt are far hotter than the air.
- **Impervious surface** is the share of land that WorldCover classifies as built-up.
- **Planting priority** is heat above the city mean × population density × the share of land without canopy, scaled so the highest cell of each hexagon size is 100. Cells cooler than the mean score 0.
- **Mapped trees** are only those volunteers have added to OpenStreetMap. The count says more about mapping than about trees.

## Add a city

Add a block to `etl/config/cities.yaml`, with the city's dry season under `imagery`, and run the three scripts. Nothing else names a city.

## Checks

```bash
cd web && npm run typecheck && npm run lint && npm test && npm run build
python -m pytest etl/tests     # from the repository root, after an export
```

The field list in `web/src/types/spatial.ts` is the data contract, and a test fails if the pipeline drifts from it.
