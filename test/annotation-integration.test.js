import test from 'node:test';
import assert from 'node:assert/strict';
import * as Cesium from 'cesium';

const makeViewer = () => {
  const element = () => ({ style: {}, appendChild() {}, replaceChildren() {}, remove() {} });
  const container = element();
  container.ownerDocument = { createElement: element };
  return {
    container, entities: new Cesium.EntityCollection(),
    camera: { pickEllipsoid: () => Cesium.Cartesian3.fromDegrees(-80, 35) },
    scene: { globe: { ellipsoid: Cesium.Ellipsoid.WGS84 }, postRender: new Cesium.Event(), cartesianToCanvasCoordinates: () => undefined },
  };
};

test('annotation facade imports without Cesium globals and renders click mutations immediately', async () => {
  const { OmniAnnotations } = await import('../src/annotations/index.js');
  const viewer = makeViewer();
  const annotations = new OmniAnnotations(viewer);
  annotations.setMode('pin');
  const pin = await annotations.onGlobeClick({ x: 10, y: 10 });
  assert.equal(pin.type, 'pin');
  assert.equal(viewer.entities.values.length, 1);
  assert.ok(Math.abs(pin.coordinates.lat - 35) < 1e-8);
  annotations.deleteAnnotation(pin.id);
  assert.equal(viewer.entities.values.length, 0);
  viewer.camera.pickEllipsoid = () => undefined;
  assert.equal(await annotations.onGlobeClick({}), null);
  annotations.clearAll();
  annotations.destroy();
  assert.equal(viewer.scene.postRender.numberOfListeners, 0);
});
