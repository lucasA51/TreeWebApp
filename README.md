# Arbor Dashboard

An interactive map of urban tree coverage and heat, for six Brazilian cities: São Luís, Teresina, Rio de Janeiro, Cuiabá, São Paulo and Belém. See it at [lucasa51.github.io/arbor](https://lucasa51.github.io/arbor/). It is a static site: a Python pipeline prepares the data offline, and the browser streams it from plain files.

## Run the web app

Needs Node 20.9 or later. The exported data is committed, so the pipeline is not required.

```bash
cd web
npm install
npm run dev        # http://localhost:3000
```

`npm run build` writes the static site to `web/out`, and `npm run preview` serves it. The build downloads the two fonts from Google Fonts, so it needs a connection; the site then serves them itself. The host must support HTTP Range requests. To keep the data on another origin, such as an R2 bucket, build with `NEXT_PUBLIC_DATA_BASE_URL=https://…`; that origin must allow CORS and the `Range` header, and expose `ETag` and `Content-Range`.

### Publishing

`.github/workflows/publish.yml` checks, builds and publishes the site to GitHub Pages each time a change to `web/` reaches `main`. It can also be started by hand, with **Run workflow** in the Actions tab. It needs **Settings > Pages > Source** set to **GitHub Actions** once.

GitHub Pages serves the site from a folder, `/arbor`, and the workflow passes that folder to the build as `NEXT_PUBLIC_BASE_PATH`. Without it, the site expects to be at the root of its domain, as in `npm run dev` and `npm run preview`. In the code, an address of a file in `web/public` must start with `BASE_PATH` from `web/src/lib/basePath.ts`.

### Offline use

The built site can be installed, and works without a connection after one visit. `npm run build` ends by writing a service worker, `web/out/sw.js`, from `web/src/service-worker/`. It is only active in a production build served over HTTPS or from `localhost`, not in `npm run dev`.

- The app itself is stored on the first visit. A new version takes over once every open tab of the old one is closed.
- City data comes from the network first. The last copy is used when there is no connection, or when an answer takes more than 5 seconds.
- Map tiles are stored as they are viewed, up to 500 byte ranges, so offline the map shows the places seen before.

### Find a street, and share a link

The search finds a street by any part of its name, with or without accents, and by its neighborhood. The map then marks it, and a card averages the hexagons that it crosses. The figures describe those hexagons, not the street alone.

- The search runs in the browser. Nothing that is typed leaves the device.
- Each city's streets are in `<city>_streets.json`, which loads when the search is first used: about 0.1 MB compressed for most cities, 0.5 MB for Rio de Janeiro and 1 MB for São Paulo.
- The page's address follows what the map shows: city, layers, position, neighborhood and street. The share button copies it, or opens the system's share menu on touch screens. All of it stands after the `#`, which browsers do not send to the server.

### Languages

The app is in English, Portuguese and Spanish. It opens in the language chosen last, or else in the browser's, or else in English. The menu beside the city changes it without reloading the page.

The text is in `web/src/i18n/locales/`, one file for each language. English is part of the first download, and the others load when they are needed. `en.ts` defines the keys, so `npm run typecheck` fails when another language lacks one. Notes that come from the data files are translated under `data` in the same files: after changing one in the pipeline, change it there too, or `npm test` fails.

To add a language, write its file and add it to `LOCALES` and `LOCALE_NAMES` in `config.ts`, `FORMAT_LOCALES` in `createI18n.ts` and `LOADERS` in `useI18n.ts`. The type checker points to each of these places.

## Rebuild the data

Needs Python 3.11 or later and [tippecanoe](https://github.com/felt/tippecanoe#installation) (`brew install tippecanoe`, or build it from source on Linux).

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r etl/requirements.txt
python etl/scripts/01_fetch_sources.py    # add --offline to skip every download
python etl/scripts/02_build_h3_grid.py
python etl/scripts/03_export_tiles.py
```

Each script accepts `--city <id>`. Step 1 takes a few minutes for each city the first time, mostly for satellite images, and reuses those composites after that.

| Data | Source | If unreachable |
| --- | --- | --- |
| Street trees per block face | IBGE Censo 2022, by census tract | Sample data calibrated to the city mean |
| Residents with 3 or more trees near home | IBGE Censo 2022, by census tract | No national goal shown |
| Income of household heads | IBGE Censo 2022, by census tract | No income and heat layer |
| Streets for the search | IBGE Censo 2022, address register (CNEFE) | No search results |
| Population | IBGE Censo 2022, by census tract | Empty |
| NDVI and canopy | Sentinel-2, dry-season median | Empty |
| Ground temperature | Landsat 8/9, dry-season mornings | Empty |
| Green and ground temperature since 2000 | Landsat 5/7 against 8/9, the same dry-season days | No change layer |
| Built-up area and water | ESA WorldCover 2021 | Empty, and so is all satellite data |
| Monthly climate | Open-Meteo archive (ECMWF reanalysis) | No climate chart |
| Individual trees | OpenStreetMap by Overpass | OpenStreetMap by Overture Maps |
| Municipal boundary | IBGE | Overture Maps, then the bounding box |
| Neighborhood names | IBGE neighborhoods, else its districts, else the nearest Overture place | "Unnamed area" |
| Basemap | Overture Maps (OpenStreetMap, ODbL) | Boundary only |

Street trees are the only metric with sample data. When it is used, `is_fixture` is `true` in `<city>_metrics.json` and the app shows a warning. Step 1 refuses to replace real published data with sample or empty data unless you pass `--offline`.

### How the metrics are made

- **Canopy cover** is the share of land with NDVI of 0.6 or more. It counts any dense green vegetation, so some tall grass is included.
- **Heat** (`uhi_anomaly_delta_t`) is a cell's ground temperature minus the mean of all land in the municipality, forest and mangrove included. Ground temperature is not air temperature: on a sunny morning roofs and asphalt are far hotter than the air. In a city with mountains, such as Rio de Janeiro or São Paulo, height and shade cool the ground too, so not all of the forest's coolness comes from its trees.
- **Impervious surface** is the share of land that WorldCover classifies as built-up.
- **Planting priority** is heat above the city mean × population density × the share of land without canopy, scaled so the highest cell of each hexagon size is 100. Cells cooler than the mean score 0.
- **Mapped trees** are only those volunteers have added to OpenStreetMap. The count says more about mapping than about trees.
- **Climate** values describe one point in the city, averaged over the years set under `climate` in `cities.yaml`. "Feels like" is the US National Weather Service heat index from hourly air temperature and humidity in the shade. Rainy months are those with more than a twelfth of the year's rain.

- **National tree goal** is target 7.1 of Brazil's National Urban Tree Plan ([Portaria GM/MMA 1.639/2026](https://sintse.tse.jus.br/documentos/2026/Mar/13/para-conhecimento-geral/portaria-no-1-639-de-12-de-marco-de-2026-estabelece-o-plano-nacional-de-arborizacao-urbana)): 65% of residents with 3 or more trees around their home by 2045, set under `tree_goal` in `cities.yaml`. Progress is the share of residents whose side of the block had that many trees in the 2022 census, out of everyone surveyed, as IBGE counts it. It is a stricter test than street arborization, which needs one tree and counts block faces. The goal is for the country, and cities have no target of their own.
- **Income group** ranks a city's hexagons by the average monthly income of household heads, from 1 for the lowest to 5 for the highest, so that each group has a fifth of the residents. Hexagons with fewer than `min_income_households` households have none. IBGE's average leaves out heads without an income. The groups compare places within one city, not people or cities. The income and heat layer joins groups 1 and 2 as low income and 4 and 5 as high, against the same thirds of ground temperature as the canopy and heat layer. "Trees and heat by income", under Compare, averages canopy and heat over the residents of each group, not over its land.
- **Streets** come from the addresses that the census listed. Each street is listed once in every neighborhood that its addresses name, and namesakes more than about 2 km apart are listed separately. The register has no accents, so the pipeline takes the spelling from OpenStreetMap. Streets without a name are left out.
- **What if we planted here?**, under Priorities, adds canopy to a neighborhood or to selected hexagons and estimates how much cooler the ground would be. The map shows the same estimate until the canopy is removed again. `canopy_cooling` in `<city>_metrics.json` holds the degrees for each 10 points of canopy, as two slopes over the small hexagons with at least `bivariate_min_density` residents per km², each compared with the mean of its own neighborhood. `low` holds the built-up share constant, for trees among the buildings that are there now. `high` does not, for trees in place of built-up ground. The two are not a confidence interval, and both describe a pattern in today's city, not a test of planting. The map uses their middle. The number of trees assumes crowns 8 m wide that do not overlap, and hexagons without water. Air cools less than the ground: a review found [about 0.3 °C for each 10% of canopy](https://wri.org/insights/urban-trees-cooling-potential).
- **Change since 2000** compares Landsat images of 1999 to 2003 with those of each city's `imagery` period. It has its own map layer, a section under Compare, and the fields of `H3CellChange`. `green_change_pct` is the change in the share of land with NDVI of 0.6 or more. A pixel only counts as changed if its NDVI also moved by 0.1. `heat_change_delta_t` is how much more the ground warmed than the municipality's land that stayed wooded, so it leaves out the warming of the climate. To compare like with like, each image has one in the other period from within 5 days of the same date in the year, and the NDVI of Landsat 5 and 7 is converted to that of Landsat 8 and 9 (`NDVI_TO_NEW` in `change.py`, measured where both flew in 2013 to 2017). After that, 9 in 10 hexagons seen by an old and a new satellite in the same years differ by less than about 10 points and 1.7 °C, so the map calls less than 10 points or 1.5 °C little change (`limits` in `cities.yaml`). A shift of 0.01 in NDVI moves a city's early green by about 1 point, so the app only names a trend for a whole city from 3 points on. A gain is not always planting. At the same dates, the municipality's land without buildings has the same median NDVI in both periods in São Luís, Teresina and Belém, but is now 0.03 greener in Rio de Janeiro, 0.04 in São Paulo and 0.06 in Cuiabá, where it has been greener in every year checked since 2014. Whatever causes that may also add green inside these three cities, and hide some of what they lost. The pixels are 30 m wide, against 10 m for canopy cover, so the two percentages differ.
- **Heat this week**, under Climate, compares how hot each of the next seven days feels in the sun and under street trees, in the hour that feels hottest. It is the only part of the app that needs a service at run time: the browser asks [Open-Meteo's forecast API](https://open-meteo.com/en/docs) directly, without a key, for the middle of the city, neighborhood or street, rounded to about 1 km. Nothing is stored, so it does not work offline. The sun figure is Open-Meteo's `apparent_temperature`. The shade figure takes out the part that the sun adds, by [the formula Open-Meteo uses](https://github.com/open-meteo/open-meteo/blob/main/Sources/App/Helper/Meteorology.swift), because [crowns measured in the state of São Paulo](https://revistapesquisa.fapesp.br/en/a-method-for-measuring-shade/) held back 76% to 89% of the sun. That formula counts only strong sun, so on cloudy days the two figures are the same. The difference is cautious: it leaves out heat from walls and pavement and the slight cooling of the air. The comparison pictures the 3 trees that the national goal counts, not a canopy figure, because in São Luís, Belém and São Paulo the neighborhoods that meet the goal have less canopy than the others.
- **Neighborhood figures** are averages over a neighborhood's small hexagons, except street arborization, which counts its block faces, and residents near trees, which counts its residents. Neighborhoods come from the census where it names them, and São Paulo's are its 96 official districts. São Luís has neither, so each hexagon belongs to the nearest named place and the limits are approximate. The same goes for rural hexagons in any city.

- **Comparing cities:** heat is relative to each city's own mean, priority to its own highest hexagon and income groups to its own residents, so none of them can be compared between cities. Canopy cover can only be compared roughly, because the images are from different months.

### How the correlation is made

`web/src/workers/stats.worker.ts` filters the hexagons and computes Pearson r, Spearman ρ, R² and the least-squares line in a Web Worker, so panning never waits for it. It uses the hexagon size on screen, so the numbers shift a little when zooming changes that size. For a single neighborhood it always uses the small hexagons. Neighboring hexagons resemble each other, so the app shows no p-values: they would look far more certain than they are.

## Add a city

Add a block to `etl/config/cities.yaml` and run the three scripts. Nothing else names a city, and the city menu lists it by itself.

Take care with the months under `imagery`. They should be dry, for cloud-free images, but trees should still have their leaves, or canopy cover comes out too low. In Teresina, land with dense green vegetation falls from 42% of the urban area in June to 17% in October, so only July and August are used. São Luís is wetter and loses less of its green, so it uses July to November. Rio de Janeiro and São Paulo use May to July, Cuiabá, where the savanna dries out fastest, only May and June, and Belém, which has almost no cloud-free images before July, only July and August.

A city that lies across two Landsat scenes, as Teresina does, needs no extra setting: scenes of the same pass are joined first.

## Checks

```bash
cd web && npm run typecheck && npm run lint && npm test && npm run build
python -m pytest etl/tests     # from the repository root, after an export
```

The field lists `H3CellMetrics` and `H3CellChange` in `web/src/types/spatial.ts` are the data contract, and a test fails if the pipeline drifts from it.

## License

Copyright © 2026 Lucas Santos. The code is free software under the [GNU Affero General Public License](LICENSE), version 3 only, and comes without any warranty. You can use, change and share it. If you distribute a changed version or put one online, you must offer its users the source code under the same license.

The app links to its source code at the end of **Methodology and data sources**. In a version of your own, point `SOURCE_URL` in `web/src/components/layout/Methodology.tsx` to your code.

The license does not cover the data in `web/public/data`, which keeps the terms of its sources:

| Source | Terms | Credit |
| --- | --- | --- |
| OpenStreetMap, by Overture Maps | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/): adapted databases must be shared under the same terms | © OpenStreetMap contributors, [Overture Maps Foundation](https://docs.overturemaps.org/attribution/) |
| IBGE | [Terms compatible with CC BY 4.0](https://biblioteca.ibge.gov.br/visualizacao/livros/liv102152.pdf), as stated for the municipal boundaries | IBGE |
| Sentinel-2 | [Copernicus Sentinel data terms](https://ads.atmosphere.copernicus.eu/licences/ec-sentinel) | Contains modified Copernicus Sentinel data 2024–2026 |
| ESA WorldCover 2021 | [CC BY 4.0](https://worldcover2021.esa.int/download) | © ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium |
| Open-Meteo | [CC BY 4.0](https://open-meteo.com/en/licence); its free API is for non-commercial use | Weather data by [Open-Meteo.com](https://open-meteo.com/) |
| Landsat 5/7/8/9 | [Public domain](https://usgs.gov/faqs/are-landsat-data-cloud-still-considered-be-within-public-domain) | USGS |
