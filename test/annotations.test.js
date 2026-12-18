import test from 'node:test';
import assert from 'node:assert/strict';

test('circles and rectangles require finite positive dimensions', async () => {
  const AnnotationEngine = await loadEngine();
  const engine = new AnnotationEngine();
  assert.equal(engine.addCircle({ lat: 0, lon: 0 }, 1200).radius, 1200);
  assert.equal(engine.addRectangle({ lat: 0, lon: 0 }, 500).size, 500);
  for (const invalid of [0, -1, NaN, Infinity, '100']) {
    assert.throws(() => engine.addCircle({ lat: 0, lon: 0 }, invalid), /dimension/i);
    assert.throws(() => engine.addRectangle({ lat: 0, lon: 0 }, invalid), /dimension/i);
  }
  assert.equal(engine.getAll().length, 2);
});

test('route and polygon drafts finish only with enough points and cancel on mode changes', async () => {
  const AnnotationEngine = await loadEngine();
  const engine = new AnnotationEngine();
  engine.setMode('route');
  engine.addRoutePoint({ lat: 0, lon: 0 });
  assert.equal(engine.finishCurrent(), null);
  engine.addRoutePoint({ lat: 1, lon: 1 });
  const route = engine.finishCurrent();
  assert.equal(route.type, 'route');
  assert.equal(route.points.length, 2);
  assert.equal(engine.finishCurrent(), null);
  engine.setMode('polygon');
  engine.addPolygonVertex({ lat: 0, lon: 0 });
  engine.addPolygonVertex({ lat: 0, lon: 1 });
  assert.equal(engine.finishCurrent(), null);
  engine.addPolygonVertex({ lat: 1, lon: 1 });
  assert.equal(engine.finishCurrent().points.length, 3);
  engine.addPolygonVertex({ lat: 5, lon: 5 });
  engine.setMode('pin');
  assert.equal(engine.finishCurrent(), null);
  assert.throws(() => engine.setMode('invalid'), /mode/i);
  assert.throws(() => engine.addRoutePoint({ lat: 0, lon: 0 }), /mode/i);
  engine.setMode('route');
  engine.addRoutePoint({ lat: 0, lon: 0 });
  engine.addRoutePoint({ lat: 1, lon: 1 });
  engine.clear();
  assert.equal(engine.finishCurrent(), null);
  assert.deepEqual(engine.getAll(), []);
});

test('GeoJSON round trips every supported shape with closed polygon rings', async () => {
  const AnnotationEngine = await loadEngine();
  const engine = new AnnotationEngine();
  engine.addPin({ lat: 35, lon: -80 });
  engine.addCircle({ lat: 36, lon: -81 }, 1000);
  engine.addRectangle({ lat: 37, lon: -82 }, 2000);
  engine.setMode('route');
  engine.addRoutePoint({ lat: 0, lon: 1 });
  engine.addRoutePoint({ lat: 2, lon: 3 });
  engine.finishCurrent();
  engine.setMode('polygon');
  for (const point of [{ lat: 0, lon: 0 }, { lat: 0, lon: 1 }, { lat: 1, lon: 1 }]) engine.addPolygonVertex(point);
  engine.finishCurrent();
  const geojson = engine.toGeoJSON();
  assert.equal(geojson.type, 'FeatureCollection');
  assert.deepEqual(geojson.features[0].geometry.coordinates, [-80, 35]);
  const ring = geojson.features[4].geometry.coordinates[0];
  assert.equal(ring.length, 4);
  assert.deepEqual(ring[0], ring.at(-1));
  const restored = new AnnotationEngine();
  restored.fromGeoJSON(JSON.parse(JSON.stringify(geojson)));
  assert.deepEqual(restored.getAll(), engine.getAll());
});

test('GeoJSON imports retain safe label metadata and reject invalid input atomically', async () => {
  const AnnotationEngine = await loadEngine();
  const engine = new AnnotationEngine();
  const feature = { type: 'Feature', id: 'named-pin', properties: { label: '<b>Storm</b>' }, geometry: { type: 'Point', coordinates: [-80, 35] } };
  engine.fromGeoJSON({ type: 'FeatureCollection', features: [feature] });
  assert.equal(engine.getAll()[0].label, '<b>Storm</b>');
  assert.equal(engine.toGeoJSON().features[0].properties.label, '<b>Storm</b>');
  const before = engine.getAll();
  const malformed = [
    null,
    { type: 'FeatureCollection', features: [feature, feature] },
    { type: 'FeatureCollection', features: [feature, { ...feature, id: 'bad', geometry: { type: 'Point', coordinates: [0, 91] } }] },
    { type: 'FeatureCollection', features: [{ ...feature, geometry: { type: 'Polygon', coordinates: [[[0,0],[1,0],[1,1],[2,2]]] } }] },
    { type: 'FeatureCollection', features: [{ ...feature, geometry: { type: 'MultiPoint', coordinates: [[0,0]] } }] },
  ];
  for (const input of malformed) {
    assert.throws(() => engine.fromGeoJSON(input));
    assert.deepEqual(engine.getAll(), before);
  }
});

test('GeoJSON rejects non-finite numeric IDs without changing existing annotations', async () => {
  const AnnotationEngine = await loadEngine();
  const engine = new AnnotationEngine();
  engine.addPin({ lat: 35, lon: -80 });
  const before = engine.getAll();
  for (const id of [NaN, Infinity, -Infinity]) {
    assert.throws(() => engine.fromGeoJSON({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', id, geometry: { type: 'Point', coordinates: [0, 0] } }],
    }), /annotation ID/i);
    assert.deepEqual(engine.getAll(), before);
  }
});

const loadEngine = async () => (await import('../src/annotations/annotationEngine.js')).AnnotationEngine;

test('pins retain validated coordinates and stable unique IDs without exposing mutable state', async () => {
  const AnnotationEngine = await loadEngine();
  const engine = new AnnotationEngine();
  const coords = { lat: 35, lon: -80 };
  const pin = engine.addPin(coords);
  const second = engine.addPin(coords);
  assert.equal(pin.type, 'pin');
  assert.notEqual(pin.id, second.id);
  coords.lat = 0;
  pin.coordinates.lat = 1;
  const snapshot = engine.getAll();
  assert.equal(snapshot[0].coordinates.lat, 35);
  snapshot.length = 0;
  assert.equal(engine.getAll().length, 2);
  assert.throws(() => engine.addPin({ lat: 91, lon: 0 }), /coordinates/i);
  assert.throws(() => engine.addPin({ lat: 0, lon: NaN }), /coordinates/i);
  engine.delete(second.id);
  assert.equal(engine.getAll().length, 1);
  engine.clear();
  assert.deepEqual(engine.getAll(), []);
});
