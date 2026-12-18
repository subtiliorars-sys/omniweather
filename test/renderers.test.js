import test from 'node:test';
import assert from 'node:assert/strict';
import * as Cesium from 'cesium';
import { AnnotationEngine } from '../src/annotations/annotationEngine.js';

class Element {
  constructor() { this.style = {}; this.children = []; this.textContent = ''; }
  appendChild(child) { this.children.push(child); return child; }
  replaceChildren(...children) { this.children = children; }
  remove() { this.removed = true; }
}

test('screen labels use text, track projected positions, and dispose their listener', async () => {
  const { ScreenAnnotationRenderer } = await import('../src/annotations/screenAnnotationRenderer.js');
  const container = new Element();
  container.ownerDocument = { createElement: () => new Element() };
  let tick;
  let disposed = false;
  let projected = { x: 40, y: 60 };
  const viewer = { container, scene: {
    cartesianToCanvasCoordinates: () => projected,
    postRender: { addEventListener(fn) { tick = fn; return () => { disposed = true; }; } },
  } };
  const renderer = new ScreenAnnotationRenderer(viewer);
  renderer.render([{ id: 'label', type: 'pin', coordinates: { lat: 0, lon: 0 }, label: '<img src=x onerror=alert(1)>' }]);
  const overlay = container.children[0];
  assert.equal(overlay.style.pointerEvents, 'none');
  const label = overlay.children[0];
  assert.equal(label.textContent, '<img src=x onerror=alert(1)>');
  assert.match(label.style.transform, /40px.*60px/);
  projected = undefined;
  tick();
  assert.equal(label.style.display, 'none');
  renderer.render([]);
  assert.equal(overlay.children.length, 0);
  renderer.destroy();
  assert.equal(disposed, true);
  assert.equal(overlay.removed, true);
});

test('world renderer creates real Cesium geometry and never removes unrelated entities', async () => {
  const { WorldAnnotationRenderer } = await import('../src/annotations/worldAnnotationRenderer.js');
  const entities = new Cesium.EntityCollection();
  const unrelated = entities.add({ id: 'weather-layer' });
  const renderer = new WorldAnnotationRenderer({ entities });
  const engine = new AnnotationEngine();
  engine.addPin({ lat: 0, lon: 179.99 });
  engine.addCircle({ lat: 35, lon: -80 }, 1000);
  engine.addRectangle({ lat: 89.99, lon: 179.99 }, 5000);
  engine.setMode('route');
  engine.addRoutePoint({ lat: 0, lon: 0 });
  engine.addRoutePoint({ lat: 1, lon: 1 });
  engine.finishCurrent();
  engine.setMode('polygon');
  for (const p of [{ lat: 0, lon: 0 }, { lat: 0, lon: 1 }, { lat: 1, lon: 1 }]) engine.addPolygonVertex(p);
  engine.finishCurrent();
  renderer.render(engine.getAll());
  assert.equal(entities.values.length, 6);
  const shapes = entities.values.filter(e => e !== unrelated);
  assert.equal(shapes.filter(e => e.point).length, 1);
  assert.equal(shapes.filter(e => e.ellipse).length, 1);
  assert.equal(shapes.filter(e => e.polygon).length, 2);
  assert.equal(shapes.filter(e => e.polyline).length, 1);
  const time = Cesium.JulianDate.now();
  for (const entity of shapes.filter(e => e.polygon)) {
    for (const p of entity.polygon.hierarchy.getValue(time).positions) {
      assert.ok([p.x, p.y, p.z].every(Number.isFinite));
    }
  }
  renderer.render(engine.getAll());
  assert.equal(entities.values.length, 6);
  renderer.render([]);
  assert.deepEqual(entities.values, [unrelated]);
  renderer.destroy();
});
