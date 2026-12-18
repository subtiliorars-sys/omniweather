# OmniWeather

Global weather globe prototype using CesiumJS, Vite, and a Tauri shell.

## Development

Use a current Node.js version compatible with Vite 8 (Node 22.12+ or a newer supported release). This workspace was verified with Node 26.7.0 and npm 11.19.0; changing Hermes's bundled runtime is not necessary.

```sh
npm ci
npm test
npm run dev
npm run build
```

`npm test` uses Node's built-in test runner, exercises the production build, and tests startup plus the annotation API. No extra test dependencies are required. `vite-plugin-cesium` supplies the Cesium widget stylesheet and static assets.

## Annotation API

`src/annotations/index.js` exports `OmniAnnotations(viewer)`. Modes: `none`, `pin`, `circle`, `rectangle`, `route`, and `polygon`. Call `onGlobeClick(screenPosition)` for each point and `finishDraw()` to finish routes/polygons. Single-point shapes render immediately. Insufficient route/polygon drafts return `null` without discarding their points; changing mode cancels an unfinished draft.

`exportGeoJSON()` returns a FeatureCollection. `importGeoJSON(collection)` replaces annotations atomically after validating every feature. Supported geometries are Point, LineString, and single-ring Polygon. Circles and rectangles use Point geometry with `properties.annotationType` plus `radius` or `size` in meters; GeoJSON has no circle primitive. Labels use `properties.label` and are rendered as text, never HTML. Polygon holes and Multi geometries are rejected rather than silently discarded.

Call `destroy()` when disposing the annotation tool to remove its entities, overlay and render listener. Other Cesium entities are left intact.

## Prototype boundaries

The main page currently initializes the base globe only. Weather data modules, annotation controls, voice, archives, and subscriptions are not wired into the user interface yet (hub issue #66). The annotation module can be integrated independently; this is not a claim that the whole weather product or native Tauri package is complete.
