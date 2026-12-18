import * as Cesium from 'cesium';

const position = ({ lon, lat }) => Cesium.Cartesian3.fromDegrees(lon, lat);
const positions = (points) => points.map(position);
const color = Cesium.Color.fromCssColorString('#00d4aa');

/** Renders only its own entities; weather layers and other tools are untouched. */
export class WorldAnnotationRenderer {
  constructor(viewer) {
    this.viewer = viewer;
    this.entities = [];
  }

  render(annotations) {
    this.destroy();
    for (const annotation of annotations) {
      const options = { name: annotation.label ?? annotation.type };
      switch (annotation.type) {
        case 'pin':
          options.position = position(annotation.coordinates);
          options.point = { pixelSize: 10, color, outlineColor: Cesium.Color.WHITE, outlineWidth: 2 };
          break;
        case 'circle':
          options.position = position(annotation.coordinates);
          options.ellipse = { semiMajorAxis: annotation.radius, semiMinorAxis: annotation.radius, material: color.withAlpha(0.25), outline: true, outlineColor: color };
          break;
        case 'rectangle': {
          // Local east/north meter offsets stay finite at poles and the antimeridian.
          const center = position(annotation.coordinates);
          const transform = Cesium.Transforms.eastNorthUpToFixedFrame(center);
          const half = annotation.size / 2;
          const corners = [[-half, -half], [half, -half], [half, half], [-half, half]].map(([x, y]) => {
            const point = Cesium.Matrix4.multiplyByPoint(transform, new Cesium.Cartesian3(x, y, 0), new Cesium.Cartesian3());
            return Cesium.Ellipsoid.WGS84.scaleToGeodeticSurface(point);
          });
          options.polygon = { hierarchy: corners, material: color.withAlpha(0.25), outline: true, outlineColor: color };
          break;
        }
        case 'route':
          options.polyline = { positions: positions(annotation.points), width: 3, material: color, clampToGround: true };
          break;
        case 'polygon':
          options.polygon = { hierarchy: positions(annotation.points), material: color.withAlpha(0.25), outline: true, outlineColor: color };
          break;
        default:
          continue;
      }
      this.entities.push(this.viewer.entities.add(options));
    }
    this.viewer.scene?.requestRender?.();
  }

  destroy() {
    for (const entity of this.entities) this.viewer.entities.remove(entity);
    this.entities = [];
  }
}
