/**
 * Primitivas de pixel-art isométrico 2:1 (rombo de 32×16). Todo se dibuja con `fillRect` a
 * coordenadas enteras para que las diagonales salgan escalonadas y nítidas, sin antialiasing.
 */
export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const HW = 16;
export const HH = 8;

/** Casilla (x, y) (fraccionaria) → píxel lógico de pantalla. */
export function project(x: number, y: number): { x: number; y: number } {
  return { x: Math.round((x - y) * HW), y: Math.round((x + y) * HH) };
}

/** Píxel lógico → coordenadas de casilla (fraccionarias) sobre el plano del suelo. */
export function unproject(sx: number, sy: number): { x: number; y: number } {
  return { x: sy / 16 + sx / 32, y: sy / 16 - sx / 32 };
}

export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  const r = c((n >> 16) & 255);
  const g = c((n >> 8) & 255);
  const b = c(n & 255);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

export interface Mat {
  top: string;
  left: string;
  right: string;
  line: string;
}

/** Material de tres caras (luz desde arriba a la izquierda) a partir de un color base. */
export function mat(base: string, line?: string): Mat {
  return {
    top: shade(base, 1.18),
    left: base,
    right: shade(base, 0.76),
    line: line ?? shade(base, 0.36),
  };
}

export function rect(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  col: string,
) {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}

/** Cara superior (rombo) con la esquina de arriba en (tx, ty); wp y dp en píxeles (pares). */
export function topFace(
  c: Ctx,
  tx: number,
  ty: number,
  wp: number,
  dp: number,
  col: string,
) {
  c.fillStyle = col;
  for (let dx = -dp; dx < wp; dx++) {
    const up = dx < 0 ? -dx >> 1 : dx >> 1;
    const lo =
      dx < wp - dp
        ? (dp >> 1) + ((dx + dp) >> 1)
        : ((wp + dp) >> 1) - ((dx - (wp - dp)) >> 1);
    if (lo > up) c.fillRect(tx + dx, ty + up, 1, lo - up);
  }
}

/**
 * Columnas de una cara vertical. 'L' mira abajo-izquierda (su base baja hacia la derecha);
 * 'R' mira abajo-derecha (su base sube hacia la derecha). (ox, oy) es el extremo izquierdo de la base.
 * v0..v1 es el tramo vertical en píxeles sobre la base; i0..i1 el tramo horizontal.
 */
export function face(
  c: Ctx,
  side: "L" | "R",
  ox: number,
  oy: number,
  v0: number,
  v1: number,
  col: string,
  i0: number,
  i1: number,
) {
  c.fillStyle = col;
  for (let i = i0; i < i1; i++) {
    const yb = side === "L" ? oy + (i >> 1) : oy - (i >> 1);
    c.fillRect(ox + i, yb - v1, 1, v1 - v0);
  }
}

/** Línea 2:1 hacia abajo-derecha (dir 1) o arriba-derecha (dir -1). */
export function line(
  c: Ctx,
  x: number,
  y: number,
  n: number,
  dir: 1 | -1,
  col: string,
) {
  c.fillStyle = col;
  for (let i = 0; i < n; i++) c.fillRect(x + i, y + dir * (i >> 1), 1, 1);
}

/** Línea 2:1 hacia abajo-izquierda. */
export function lineL(c: Ctx, x: number, y: number, n: number, col: string) {
  c.fillStyle = col;
  for (let i = 1; i <= n; i++) c.fillRect(x - i, y + (i >> 1), 1, 1);
}

/** Esquinas de un prisma de w×d casillas con la esquina superior del suelo en (ox, oy). */
export function corners(ox: number, oy: number, w: number, d: number) {
  return {
    L: { x: ox - d * HW, y: oy + d * HH },
    B: { x: ox + (w - d) * HW, y: oy + (w + d) * HH },
    R: { x: ox + w * HW, y: oy + w * HH },
  };
}

/** Prisma isométrico con contorno. Devuelve las esquinas del suelo. */
export function block(
  c: Ctx,
  ox: number,
  oy: number,
  w: number,
  d: number,
  h: number,
  m: Mat,
) {
  const k = corners(ox, oy, w, d);
  face(c, "L", k.L.x, k.L.y, 0, h, m.left, 0, w * HW);
  face(c, "R", k.B.x, k.B.y, 0, h, m.right, 0, d * HW);
  topFace(c, ox, oy - h, w * HW, d * HW, m.top);
  // contorno
  line(c, ox, oy - h, w * HW, 1, m.line);
  lineL(c, ox, oy - h, d * HW, m.line);
  line(c, k.L.x, k.L.y - h, w * HW, 1, m.line);
  line(c, k.B.x, k.B.y - h, d * HW, -1, m.line);
  rect(c, k.L.x, k.L.y - h, 1, h + 1, m.line);
  rect(c, k.B.x, k.B.y - h, 1, h + 1, m.line);
  rect(c, k.R.x - 1, k.R.y - h, 1, h + 1, m.line);
  line(c, k.L.x, k.L.y, w * HW, 1, m.line);
  line(c, k.B.x, k.B.y, d * HW, -1, m.line);
  return k;
}

/** Rombo hueco (perímetro de una huella en el suelo), para resaltar selección. */
export function outlineDiamond(
  c: Ctx,
  ox: number,
  oy: number,
  w: number,
  d: number,
  col: string,
) {
  const k = corners(ox, oy, w, d);
  line(c, ox, oy, w * HW, 1, col);
  lineL(c, ox, oy, d * HW, col);
  line(c, k.L.x, k.L.y, w * HW, 1, col);
  line(c, k.B.x, k.B.y, d * HW, -1, col);
}

/** Rombo relleno con alfa (fantasma de colocación). */
export function fillDiamond(
  c: Ctx,
  ox: number,
  oy: number,
  w: number,
  d: number,
  col: string,
) {
  topFace(c, ox, oy, w * HW, d * HW, col);
}

export interface Sprite {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  /** Posición, dentro del lienzo, del punto de anclaje (esquina superior del suelo / pies). */
  ax: number;
  ay: number;
}

export function makeCanvas(
  w: number,
  h: number,
): HTMLCanvasElement | OffscreenCanvas | null {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

/** Crea un sprite; `paint` dibuja con el ancla en (ax, ay). Null si no hay DOM (pruebas). */
export function makeSprite(
  w: number,
  h: number,
  ax: number,
  ay: number,
  paint: (c: Ctx, ax: number, ay: number) => void,
): Sprite | null {
  const canvas = makeCanvas(w, h);
  const c = canvas?.getContext("2d") as Ctx | null | undefined;
  if (!canvas || !c) return null;
  c.imageSmoothingEnabled = false;
  paint(c, ax, ay);
  return { canvas, ax, ay };
}
