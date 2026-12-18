import * as Cesium from 'cesium';

/** Optional DOM labels projected onto the viewer. Never interprets label HTML. */
export class ScreenAnnotationRenderer {
  constructor(viewer) {
    this.viewer = viewer;
    this.document = viewer.container.ownerDocument;
    this.overlay = this.document.createElement('div');
    Object.assign(this.overlay.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden' });
    viewer.container.appendChild(this.overlay);
    this.labels = [];
    this.unsubscribe = viewer.scene.postRender.addEventListener(() => this.update());
  }

  render(annotations) {
    this.overlay.replaceChildren();
    this.labels = [];
    for (const annotation of annotations) {
      if (!annotation.label) continue;
      const point = annotation.coordinates ?? annotation.points?.[0];
      if (!point) continue;
      const element = this.document.createElement('span');
      element.textContent = String(annotation.label);
      Object.assign(element.style, { position: 'absolute', top: '0', left: '0', color: '#e6edf3', background: 'rgba(16,20,28,0.88)', padding: '2px 5px' });
      this.overlay.appendChild(element);
      this.labels.push({ element, position: Cesium.Cartesian3.fromDegrees(point.lon, point.lat) });
    }
    this.update();
  }

  update() {
    for (const { element, position } of this.labels) {
      const screen = this.viewer.scene.cartesianToCanvasCoordinates(position);
      element.style.display = screen && Number.isFinite(screen.x) && Number.isFinite(screen.y) ? '' : 'none';
      if (element.style.display !== 'none') {
        element.style.transform = `translate(${screen.x}px, ${screen.y}px)`;
      }
    }
  }

  destroy() {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.overlay.remove();
    this.labels = [];
  }
}
