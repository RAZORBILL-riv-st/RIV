export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface Box3D {
  verts: Point3D[];
  faces: number[][];
  edges: [number, number][];
}

/** Rotates a 3D point around the Y axis, then the X axis. */
export function rotatePoint(p: Point3D, rx: number, ry: number): Point3D {
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const x1 = p.x * cosY - p.z * sinY;
  const z1 = p.x * sinY + p.z * cosY;

  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);
  const y2 = p.y * cosX - z1 * sinX;
  const z2 = p.y * sinX + z1 * cosX;

  return { x: x1, y: y2, z: z2 };
}

/** Projects a rotated 3D point into 2D canvas coordinates with perspective. */
export function project(
  p: Point3D,
  cx: number,
  cy: number,
  fov: number,
  zoom = 1
) {
  const scale = (fov / (fov + p.z + 320)) * zoom;
  return {
    x: cx + p.x * scale,
    y: cy + p.y * scale,
    scale,
    z: p.z,
  };
}

/** Constructs an axis-aligned 3D cuboid with 8 vertices, 6 faces, and 12 edges. */
export function createBox(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number
): Box3D {
  const verts: Point3D[] = [
    { x: x0, y: y0, z: z0 },
    { x: x1, y: y0, z: z0 },
    { x: x1, y: y1, z: z0 },
    { x: x0, y: y1, z: z0 },
    { x: x0, y: y0, z: z1 },
    { x: x1, y: y0, z: z1 },
    { x: x1, y: y1, z: z1 },
    { x: x0, y: y1, z: z1 },
  ];
  const faces = [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [0, 3, 7, 4],
    [1, 2, 6, 5],
  ];
  const edges: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 4],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  return { verts, faces, edges };
}

/** Draws a depth-sorted, monochrome-shaded 3D box with crisp edge strokes. */
export function drawShadedBox(
  ctx: CanvasRenderingContext2D,
  box: Box3D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  zoom: number,
  strokeAlpha: number,
  baseShade: number,
  fov = 460
) {
  const transformed = box.verts.map((v) => rotatePoint(v, rx, ry));
  const projected = transformed.map((v) => project(v, cx, cy, fov, zoom));

  const sortedFaces = box.faces
    .map((face) => ({
      face,
      avgZ: face.reduce((acc, idx) => acc + transformed[idx].z, 0) / 4,
    }))
    .sort((a, b) => b.avgZ - a.avgZ);

  sortedFaces.forEach(({ face, avgZ }) => {
    const shade = Math.max(
      10,
      Math.min(54, Math.round(baseShade - avgZ * 0.16))
    );
    ctx.beginPath();
    face.forEach((vIdx, i) => {
      const p = projected[vIdx];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade + 4}, 0.96)`;
    ctx.fill();
  });

  box.edges.forEach(([a, b]) => {
    const p1 = projected[a];
    const p2 = projected[b];
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.strokeStyle = `rgba(255, 255, 255, ${strokeAlpha})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  });
}

/** Projects and strokes a 3D polyline or closed loop onto the 2D canvas. */
export function drawPolyline3D(
  ctx: CanvasRenderingContext2D,
  points: Point3D[],
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  zoom: number,
  strokeStyle: string,
  lineWidth = 1.2,
  closed = false,
  fillStyle?: string,
  fov = 460
) {
  if (points.length === 0) return;
  const projected = points.map((pt) =>
    project(rotatePoint(pt, rx, ry), cx, cy, fov, zoom)
  );
  ctx.beginPath();
  projected.forEach((p, idx) =>
    idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)
  );
  if (closed) ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}
