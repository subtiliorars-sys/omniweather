/**
 * OmniWeather — Annotations Module (GEV-derived)
 *
 * Voice-driven whiteboard on the globe:
 * - Draw boundary polygons
 * - Place marks (pin, circle, rectangle)
 * - Draw routes (multi-point lines)
 * - Save/load GeoJSON
 * - Screen-space and world-space rendering
 */

import * as Cesium from 'cesium';
import { AnnotationEngine } from '../annotations/annotationEngine.js';
import { ScreenAnnotationRenderer } from '../annotations/screenAnnotationRenderer.js';
import { WorldAnnotationRenderer } from '../annotations/worldAnnotationRenderer.js';

export class OmniAnnotations {
  constructor(viewer) {
    this.viewer = viewer;
    this.engine = new AnnotationEngine();
    this.screenRenderer = new ScreenAnnotationRenderer(viewer);
    this.worldRenderer = new WorldAnnotationRenderer(viewer);
    this.mode = 'none';
    this.currentDraw = null;
  }

  setMode(mode) {
    this.engine.setMode(mode);
    this.mode = mode;
  }

  async onGlobeClick(position) {
    const cartesian = this.viewer.camera.pickEllipsoid(
      position,
      this.viewer.scene.globe.ellipsoid
    );
    if (!cartesian) return null;

    const cartographic = Cesium.Cartographic.fromCartesian(cartesian);
    const coords = {
      lat: Cesium.Math.toDegrees(cartographic.latitude),
      lon: Cesium.Math.toDegrees(cartographic.longitude),
    };

    let result;
    switch (this.mode) {
      case 'pin':
        result = this.engine.addPin(coords); break;
      case 'circle':
        result = this.engine.addCircle(coords, this._currentCircleRadius ?? 1000); break;
      case 'rectangle':
        result = this.engine.addRectangle(coords, this._currentRectSize ?? 5000); break;
      case 'route':
        return this.engine.addRoutePoint(coords);
      case 'polygon':
        return this.engine.addPolygonVertex(coords);
      default:
        return null;
    }
    this.render();
    return result;
  }

  setCircleRadius(meters) {
    this._currentCircleRadius = meters;
  }

  setRectangleSize(meters) {
    this._currentRectSize = meters;
  }

  finishDraw() {
    const result = this.engine.finishCurrent();
    this.render();
    return result;
  }

  deleteAnnotation(id) {
    this.engine.delete(id);
    this.render();
  }

  clearAll() {
    this.engine.clear();
    this.render();
  }

  exportGeoJSON() {
    return this.engine.toGeoJSON();
  }

  importGeoJSON(geojson) {
    this.engine.fromGeoJSON(geojson);
    this.render();
  }

  render() {
    const annotations = this.engine.getAll();
    this.worldRenderer.render(annotations);
    this.screenRenderer.render(annotations);
  }

  destroy() {
    this.worldRenderer.destroy();
    this.screenRenderer.destroy();
  }

  getAll() {
    return this.engine.getAll();
  }
}

export default OmniAnnotations;
