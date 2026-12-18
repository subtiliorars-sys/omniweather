const copy = (value) => structuredClone(value);

function coordinates(value) {
  if (!value || !Number.isFinite(value.lat) || !Number.isFinite(value.lon)
      || Math.abs(value.lat) > 90 || Math.abs(value.lon) > 180) {
    throw new TypeError('Invalid annotation coordinates');
  }
  return { lat: value.lat, lon: value.lon };
}

/** Browser-independent annotation state. All public snapshots are detached. */
export class AnnotationEngine {
  constructor() {
    this.annotations = new Map();
    this.mode = 'none';
    this.draft = [];
  }

  setMode(mode) {
    if (!['none', 'pin', 'circle', 'rectangle', 'route', 'polygon'].includes(mode)) {
      throw new TypeError('Invalid annotation mode');
    }
    if (mode !== this.mode) this.draft = [];
    this.mode = mode;
  }

  _addPoint(type, point) {
    if (this.mode !== type) throw new Error(`Annotation mode must be ${type}`);
    this.draft.push(coordinates(point));
    return copy({ type, points: this.draft });
  }

  addRoutePoint(point) { return this._addPoint('route', point); }
  addPolygonVertex(point) { return this._addPoint('polygon', point); }

  finishCurrent() {
    const minimum = this.mode === 'route' ? 2 : this.mode === 'polygon' ? 3 : Infinity;
    if (this.draft.length < minimum) return null;
    const result = this._add(this.mode, { points: this.draft });
    this.draft = [];
    return result;
  }

  _add(type, fields) {
    const annotation = { id: crypto.randomUUID(), type, ...fields };
    this.annotations.set(annotation.id, annotation);
    return copy(annotation);
  }

  addPin(point) {
    return this._add('pin', { coordinates: coordinates(point) });
  }

  addCircle(point, radius) {
    if (!Number.isFinite(radius) || radius <= 0) throw new TypeError('Invalid annotation dimension');
    return this._add('circle', { coordinates: coordinates(point), radius });
  }

  addRectangle(point, size) {
    if (!Number.isFinite(size) || size <= 0) throw new TypeError('Invalid annotation dimension');
    return this._add('rectangle', { coordinates: coordinates(point), size });
  }

  toGeoJSON() {
    const position = ({ lat, lon }) => [lon, lat];
    return {
      type: 'FeatureCollection',
      features: this.getAll().map(({ id, type, coordinates: point, points, ...properties }) => {
        let geometry;
        if (type === 'route') geometry = { type: 'LineString', coordinates: points.map(position) };
        else if (type === 'polygon') {
          const ring = points.map(position);
          geometry = { type: 'Polygon', coordinates: [[...ring, [...ring[0]]]] };
        } else geometry = { type: 'Point', coordinates: position(point) };
        // GeoJSON has no circle primitive. Center-based shapes carry meter dimensions.
        return { type: 'Feature', id, properties: { annotationType: type, ...properties }, geometry };
      }),
    };
  }

  fromGeoJSON(collection) {
    if (collection?.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
      throw new TypeError('Expected a GeoJSON FeatureCollection');
    }
    const next = new AnnotationEngine();
    const point = (value) => {
      if (!Array.isArray(value) || value.length < 2) throw new TypeError('Invalid GeoJSON coordinates');
      return coordinates({ lon: value[0], lat: value[1] });
    };
    for (const feature of collection.features) {
      if (feature?.type !== 'Feature' || !feature.geometry) throw new TypeError('Invalid GeoJSON feature');
      const { geometry } = feature;
      const properties = feature.properties ?? {};
      const type = properties.annotationType ?? { Point: 'pin', LineString: 'route', Polygon: 'polygon' }[geometry.type];
      let annotation;
      if (geometry.type === 'Point') {
        const center = point(geometry.coordinates);
        if (type === 'pin') annotation = next.addPin(center);
        else if (type === 'circle') annotation = next.addCircle(center, properties.radius);
        else if (type === 'rectangle') annotation = next.addRectangle(center, properties.size);
      } else if (geometry.type === 'LineString' && type === 'route') {
        next.setMode('route');
        if (!Array.isArray(geometry.coordinates)) throw new TypeError('Invalid route coordinates');
        for (const value of geometry.coordinates) next.addRoutePoint(point(value));
        annotation = next.finishCurrent();
      } else if (geometry.type === 'Polygon' && type === 'polygon') {
        const rings = geometry.coordinates;
        if (!Array.isArray(rings) || rings.length !== 1 || !Array.isArray(rings[0]) || rings[0].length < 4) {
          throw new TypeError('Expected a single closed polygon ring');
        }
        const ring = rings[0].map(point);
        const first = ring[0], last = ring.at(-1);
        if (first.lat !== last.lat || first.lon !== last.lon) throw new TypeError('Polygon ring must be closed');
        next.setMode('polygon');
        for (const value of ring.slice(0, -1)) next.addPolygonVertex(value);
        annotation = next.finishCurrent();
      }
      if (!annotation) throw new TypeError('Unsupported or incomplete GeoJSON geometry');
      const id = feature.id ?? annotation.id;
      const validId = typeof id === 'string' ? id.length > 0 : typeof id === 'number' && Number.isFinite(id);
      if (!validId) {
        throw new TypeError('Invalid annotation ID');
      }
      next.annotations.delete(annotation.id);
      if (next.annotations.has(id)) throw new TypeError('Duplicate annotation ID');
      if (properties.label !== undefined) {
        if (typeof properties.label !== 'string') throw new TypeError('Invalid annotation label');
        annotation.label = properties.label;
      }
      next.annotations.set(id, { ...annotation, id });
    }
    // Replace atomically: malformed imports leave all existing work untouched.
    this.annotations = next.annotations;
    this.draft = [];
  }

  getAll() { return copy([...this.annotations.values()]); }
  delete(id) { return this.annotations.delete(id); }
  clear() { this.annotations.clear(); this.draft = []; }
}
