/** Sprites isométricos de la tienda: muebles, personas, puerta, decoración y escenario. */
import {
  block,
  corners,
  face,
  line,
  lineL,
  makeCanvas,
  makeSprite,
  mat,
  project,
  rect,
  shade,
  topFace,
  type Ctx,
  type Sprite,
} from "./gfx";

export type Kind = "shelf" | "fridge" | "freezer" | "checkout";
export type Facing = "front" | "back";

const cache = new Map<string, Sprite | null>();
function memo(key: string, make: () => Sprite | null): Sprite | null {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) ?? null;
}
export function clearArtCache() {
  cache.clear();
}

// ---------- muebles ----------

export const HEIGHT: Record<Kind, number> = {
  shelf: 36,
  fridge: 42,
  freezer: 16,
  checkout: 15,
};
/** Margen superior del lienzo de cada mueble (monitores, carteles). */
const TOP = 14;

interface CatColors {
  body: string[];
  label: string;
}
const CATS: CatColors[] = [
  { body: ["#e9f1ff", "#4a86c8", "#e9f1ff"], label: "#4a86c8" }, // lácteos
  { body: ["#d6453d", "#f0b0a8", "#d6453d"], label: "#9a2b2b" }, // carne
  { body: ["#e8a94a", "#f5d04c", "#c98a3a"], label: "#c98a3a" }, // panadería
  { body: ["#6fae4a", "#d6453d", "#f5d04c"], label: "#3f7a36" }, // fruta y verdura
  { body: ["#f0922e", "#f5d04c", "#d6453d"], label: "#d6453d" }, // despensa
  { body: ["#4a86c8", "#6fae4a", "#2f5a91"], label: "#2f5a91" }, // bebidas
  { body: ["#9bd9ec", "#ffffff", "#4a86c8"], label: "#4a86c8" }, // congelados
  { body: ["#e88fa6", "#8a5fa8", "#e88fa6"], label: "#8a5fa8" }, // higiene
];

export function categoryIndex(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % CATS.length;
}

/** Cara larga visible del mueble: 'L' si es más ancho que fondo, 'R' en caso contrario. */
function longFace(ox: number, oy: number, w: number, d: number) {
  const k = corners(ox, oy, w, d);
  return w >= d
    ? { side: "L" as const, x: k.L.x, y: k.L.y, n: w * 16 }
    : { side: "R" as const, x: k.B.x, y: k.B.y, n: d * 16 };
}

function paintShelf(c: Ctx, ax: number, ay: number, w: number, d: number, id: string) {
  const h = HEIGHT.shelf;
  block(c, ax, ay, w, d, h, mat("#b9774a", "#3a2216"));
  const f = longFace(ax, ay, w, d);
  const cat = CATS[categoryIndex(id)];
  const F = (v0: number, v1: number, col: string, i0 = 2, i1 = f.n - 2) =>
    face(c, f.side, f.x, f.y, v0, v1, col, i0, i1);
  F(3, h - 3, "#3f2616");
  F(h - 3, h - 1, cat.label, 1, f.n - 1);
  for (let lvl = 0; lvl < 3; lvl++) {
    const v = 3 + lvl * 10;
    F(v, v + 2, "#e0a96a");
    let idx = 0;
    for (let i = 3; i + 5 <= f.n - 3; i += 6, idx++) {
      const col = cat.body[(idx + lvl) % cat.body.length];
      F(v + 2, v + 9, col, i, i + 5);
      F(v + 8, v + 9, shade(col, 1.3), i, i + 5);
      F(v + 4, v + 6, idx % 2 ? "#fff7e6" : cat.label, i, i + 5);
    }
  }
}

const BOTTLES = ["#f0f6f8", "#4a86c8", "#6fae4a", "#f0922e", "#e8a0b8"];

function paintFridge(c: Ctx, ax: number, ay: number, w: number, d: number) {
  const h = HEIGHT.fridge;
  block(c, ax, ay, w, d, h, mat("#a9b8c0", "#2b3338"));
  const f = longFace(ax, ay, w, d);
  const F = (v0: number, v1: number, col: string, i0: number, i1: number) =>
    face(c, f.side, f.x, f.y, v0, v1, col, i0, i1);
  F(h - 6, h - 2, "#38c8f0", 1, f.n - 1);
  F(h - 5, h - 4, "#bff3ff", 2, f.n - 2);
  for (let t = 0; t < f.n / 16; t++) {
    const i0 = t * 16 + 1;
    const i1 = t * 16 + 15;
    F(3, h - 7, "#4a5a63", i0, i1);
    F(4, h - 8, "#c6f0fa", i0 + 1, i1 - 1);
    for (const v of [14, 25]) F(v, v + 1, "#7fb7c9", i0 + 1, i1 - 1);
    for (const [row, base] of [5, 15, 26].entries())
      for (let i = i0 + 2, b = 0; i + 2 <= i1 - 2; i += 4, b++) {
        const col = BOTTLES[(b + row + t) % BOTTLES.length];
        F(base, base + 6, col, i, i + 3);
        F(base + 6, base + 8, shade(col, 0.8), i, i + 2);
      }
    F(15, 25, "#f3f7f9", i0, i0 + 1);
    F(6, h - 10, "rgba(255,255,255,0.22)", i0 + 8, i0 + 11);
  }
}

function paintFreezer(c: Ctx, ax: number, ay: number, w: number, d: number) {
  const h = HEIGHT.freezer;
  const k = block(c, ax, ay, w, d, h, mat("#d6e0e5", "#2b3338"));
  face(c, "L", k.L.x, k.L.y, 5, 8, "#4a86c8", 1, w * 16 - 1);
  face(c, "R", k.B.x, k.B.y, 5, 8, "#2f5a91", 1, d * 16 - 1);
  topFace(c, ax, ay - h + 3, w * 16 - 6, d * 16 - 6, "#5b7683");
  topFace(c, ax, ay - h + 5, w * 16 - 10, d * 16 - 10, "#b9ecf7");
  const sp = project(w * 0.5, d * 0.5);
  for (const [dx, dy] of [
    [-6, -1],
    [3, 1],
    [-1, 3],
    [8, -2],
    [-9, 2],
  ])
    rect(c, ax + sp.x + dx, ay + sp.y - h + dy - 4 + (d > w ? 0 : 0), 2, 1, "#ffffff");
}

function paintCheckout(c: Ctx, ax: number, ay: number, w: number, d: number) {
  const h = HEIGHT.checkout;
  const k = block(c, ax, ay, w, d, h, {
    top: "#efe9df",
    left: "#c24a3f",
    right: "#8f332c",
    line: "#3a1a16",
  });
  const long = w >= d;
  if (long) {
    face(c, "L", k.L.x, k.L.y, 8, 10, "#f5d04c", 1, w * 16 - 1);
    face(c, "R", k.B.x, k.B.y, 8, 10, "#c9a838", 1, d * 16 - 1);
  } else {
    face(c, "R", k.B.x, k.B.y, 8, 10, "#c9a838", 1, d * 16 - 1);
    face(c, "L", k.L.x, k.L.y, 8, 10, "#f5d04c", 1, w * 16 - 1);
  }
  topFace(c, ax, ay - h + 3, w * 16 - 6, d * 16 - 6, "#3b404c");
  // Monitor en la mitad delantera.
  const mp = long ? project(w * 0.78, d / 2) : project(w / 2, d * 0.78);
  const mx = ax + mp.x;
  const my = ay + mp.y - h;
  rect(c, mx - 5, my - 11, 10, 8, "#1c1f27");
  rect(c, mx - 4, my - 10, 8, 6, "#6fe0ff");
  rect(c, mx - 3, my - 9, 3, 1, "#d8fbff");
  rect(c, mx - 1, my - 3, 3, 2, "#1c1f27");
  rect(c, mx - 4, my - 1, 8, 1, "#1c1f27");
}

export function equipmentSprite(
  kind: Kind,
  w: number,
  d: number,
  id: string,
): Sprite | null {
  const cat = kind === "shelf" ? categoryIndex(id) : 0;
  return memo(`eq:${kind}:${w}x${d}:${cat}`, () => {
    const h = HEIGHT[kind];
    return makeSprite(
      (w + d) * 16 + 8,
      (w + d) * 8 + h + TOP + 6,
      d * 16 + 4,
      h + TOP,
      (c, ax, ay) => {
        if (kind === "shelf") paintShelf(c, ax, ay, w, d, id);
        else if (kind === "fridge") paintFridge(c, ax, ay, w, d);
        else if (kind === "freezer") paintFreezer(c, ax, ay, w, d);
        else paintCheckout(c, ax, ay, w, d);
      },
    );
  });
}

// ---------- personas ----------

export interface Look {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
}

const SKINS = ["#f2c9a0", "#d9a074", "#8d5a3a", "#f2c9a0", "#e6b48a"];
const HAIRS = ["#2a2019", "#5b3a24", "#d9b45a", "#8a3a22", "#2a2019", "#9a9088"];
const SHIRTS = ["#7a5ab8", "#f0c040", "#4a86c8", "#d6453d", "#3fae9a", "#f0922e", "#e88fa6"];
const PANTS = ["#2f4a7a", "#4a4a55", "#6b4a2e", "#2f5a4a"];

export const CUSTOMER_VARIANTS = 12;
export function customerLook(v: number): Look {
  return {
    skin: SKINS[v % SKINS.length],
    hair: HAIRS[(v * 5 + 2) % HAIRS.length],
    shirt: SHIRTS[v % SHIRTS.length],
    pants: PANTS[(v >> 1) % PANTS.length],
  };
}
export const CASHIER_LOOK: Look = {
  skin: "#f2c9a0",
  hair: "#5b3a24",
  shirt: "#4fb04a",
  pants: "#2f4a7a",
};
export const STOCKER_LOOK: Look = {
  skin: "#d9a074",
  hair: "#2a2019",
  shirt: "#f0922e",
  pants: "#4a4a55",
};

const OUTLINE = "#241a16";
const GW = 16;
const GH = 22;
const X0 = 2;

type Grid = (string | null)[][];

function personGrid(
  look: Look,
  facing: Facing,
  frame: number,
  extra: "none" | "basket" | "box",
): Grid {
  const g: Grid = Array.from({ length: GH }, () => Array(GW).fill(null));
  const set = (x: number, y: number, col: string) => {
    g[y][x + X0] = col;
  };
  const fill = (x0: number, y0: number, x1: number, y1: number, col: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, col);
  };
  const front = facing === "front";
  // cabeza
  fill(3, 1, 8, 6, look.skin);
  if (front) {
    fill(3, 1, 8, 2, look.hair);
    set(3, 3, look.hair);
    set(8, 3, look.hair);
    set(4, 4, OUTLINE);
    set(7, 4, OUTLINE);
    set(4, 6, shade(look.skin, 0.85));
    set(7, 6, shade(look.skin, 0.85));
  } else {
    fill(3, 1, 8, 5, look.hair);
    fill(4, 6, 7, 6, shade(look.skin, 0.9));
  }
  // torso y brazos
  const swing = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  fill(3, 7, 8, 13, look.shirt);
  fill(7, 7, 8, 13, shade(look.shirt, 0.8));
  if (front) fill(5, 7, 6, 7, shade(look.skin, 0.95));
  fill(2, 8 + swing, 2, 10 + swing, look.shirt);
  fill(2, 11 + swing, 2, 12 + swing, look.skin);
  fill(9, 8 - swing, 9, 10 - swing, shade(look.shirt, 0.8));
  fill(9, 11 - swing, 9, 12 - swing, shade(look.skin, 0.9));
  // piernas
  const lo = frame === 1 ? -1 : 0;
  const ro = frame === 2 ? -1 : 0;
  fill(4, 14, 5, 17 + lo, look.pants);
  fill(6, 14, 7, 17 + ro, shade(look.pants, 0.85));
  fill(3, 18 + lo, 5, 19 + lo, "#3a2a22");
  fill(6, 18 + ro, 8, 19 + ro, "#2c211b");
  if (extra === "basket") {
    fill(10, 12, 13, 14, "#d6453d");
    fill(10, 11, 10, 11, OUTLINE);
    fill(13, 11, 13, 11, OUTLINE);
    fill(10, 11, 13, 11, "#8a2a24");
    fill(10, 14, 13, 14, "#9a2b2b");
  } else if (extra === "box") {
    fill(3, 10, 8, 14, "#c98a3a");
    fill(3, 10, 8, 10, "#e2a85a");
    fill(5, 12, 6, 12, "#f5d04c");
  }
  return g;
}

function outlined(g: Grid): Grid {
  const out: Grid = Array.from({ length: GH + 2 }, () => Array(GW + 2).fill(null));
  for (let y = 0; y < GH; y++)
    for (let x = 0; x < GW; x++) {
      const v = g[y][x];
      if (!v) continue;
      out[y + 1][x + 1] = v;
    }
  for (let y = 0; y < GH + 2; y++)
    for (let x = 0; x < GW + 2; x++) {
      if (out[y][x]) continue;
      const near =
        (y > 0 && g[y - 1]?.[x - 1]) ||
        (y < GH + 1 && g[y]?.[x - 1]) ||
        (x > 0 && g[y - 1]?.[x - 2]) ||
        (x < GW + 1 && g[y - 1]?.[x]);
      if (near) out[y][x] = OUTLINE;
    }
  return out;
}

/** Persona con los pies en el ancla del sprite. `mirror` espeja en horizontal. */
export function personSprite(
  look: Look,
  facing: Facing,
  mirror: boolean,
  frame: number,
  extra: "none" | "basket" | "box" = "none",
  crop = 0,
): Sprite | null {
  const key = `p:${look.shirt}${look.hair}${look.skin}${look.pants}:${facing}:${mirror ? 1 : 0}:${frame}:${extra}:${crop}`;
  return memo(key, () => {
    const g = outlined(personGrid(look, facing, frame, extra));
    const H = crop > 0 ? crop : GH + 2;
    const canvas = makeCanvas(GW + 2, H);
    const c = canvas?.getContext("2d") as Ctx | null | undefined;
    if (!canvas || !c) return null;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < GW + 2; x++) {
        const col = g[y][mirror ? GW + 1 - x : x];
        if (col) rect(c, x, y, 1, 1, col);
      }
    return { canvas, ax: (GW + 2) >> 1, ay: GH + 1 };
  });
}

export function shadowSprite(): Sprite | null {
  return memo("shadow", () =>
    makeSprite(14, 6, 7, 3, (c) => {
      rect(c, 3, 0, 8, 1, "rgba(30,20,20,0.28)");
      rect(c, 1, 1, 12, 3, "rgba(30,20,20,0.28)");
      rect(c, 3, 4, 8, 1, "rgba(30,20,20,0.28)");
    }),
  );
}

// ---------- decoración suelta ----------

export function plantSprite(): Sprite | null {
  return memo("plant", () =>
    makeSprite(28, 34, 14, 30, (c, ax, ay) => {
      rect(c, ax - 5, ay - 9, 11, 2, "#c4743f");
      rect(c, ax - 4, ay - 7, 9, 7, "#a8582e");
      rect(c, ax - 4, ay - 7, 3, 7, "#c4743f");
      rect(c, ax - 3, ay, 7, 1, "#6a3a1e");
      rect(c, ax - 5, ay - 9, 11, 1, "#e0905a");
      rect(c, ax - 4, ay - 10, 9, 1, "#4a3020");
      rect(c, ax, ay - 20, 1, 11, "#4a7a2e");
      const leaf = (dx: number, dy: number, len: number, col: string) => {
        c.fillStyle = col;
        for (let i = 1; i <= len; i++)
          c.fillRect(ax + Math.round(dx * i * 0.5), ay - 20 + Math.round(dy * i * 0.5), 2, 2);
      };
      leaf(-2, -0.5, 8, "#4f9a3a");
      leaf(2, -0.5, 8, "#4f9a3a");
      leaf(-2, 1, 7, "#3f7a36");
      leaf(2, 1, 7, "#3f7a36");
      leaf(-1, -1.6, 7, "#6fae4a");
      leaf(1, -1.6, 7, "#6fae4a");
      leaf(0, -2, 5, "#7bc654");
    }),
  );
}

export function crateSprite(stack: number): Sprite | null {
  return memo(`crate:${stack}`, () =>
    makeSprite(40, 30 + stack * 10, 18, 30 + stack * 10 - 6, (c, ax, ay) => {
      for (let i = 0; i < stack; i++) {
        const oy = ay - i * 10;
        const k = block(c, ax, oy, 1, 1, 10, mat("#c98a4a", "#3a2216"));
        face(c, "L", k.L.x, k.L.y, 3, 4, "#8a5a2e", 1, 15);
        face(c, "R", k.B.x, k.B.y, 3, 4, "#6a4222", 1, 15);
        rect(c, k.B.x - 2, oy + 8 - 6, 4, 2, "#f0e6c8");
      }
    }),
  );
}

export function glassDoorSprite(open: boolean): Sprite | null {
  return memo(`door:${open ? 1 : 0}`, () => {
    const dh = 32;
    return makeSprite(46, dh + 28, 7, dh + 5, (c, ax, ay) => {
      const frame = "#8e9aa3";
      const edge = "#2b3338";
      const glass = "rgba(150,225,240,0.5)";
      if (open) {
        face(c, "L", ax, ay, 0, dh - 4, glass, 2, 9);
        face(c, "L", ax, ay, 0, dh - 4, glass, 23, 30);
      } else {
        face(c, "L", ax, ay, 0, dh - 4, glass, 2, 30);
        face(c, "L", ax, ay, 0, dh - 4, "#6a7a84", 15, 17);
        face(c, "L", ax, ay, 5, 20, "rgba(255,255,255,0.35)", 5, 8);
        face(c, "L", ax, ay, 5, 14, "rgba(255,255,255,0.3)", 20, 22);
        face(c, "L", ax, ay, 13, 17, "#cfd8dc", 13, 15);
        face(c, "L", ax, ay, 13, 17, "#cfd8dc", 17, 19);
      }
      face(c, "L", ax, ay, 0, dh, frame, 0, 2);
      face(c, "L", ax, ay, 0, dh, frame, 30, 32);
      face(c, "L", ax, ay, dh - 4, dh, frame, 0, 32);
      face(c, "L", ax, ay, dh - 3, dh - 2, "#cfd8dc", 2, 30);
      line(c, ax, ay - dh, 32, 1, edge);
      line(c, ax, ay - dh + 4, 32, 1, edge);
      line(c, ax, ay, 32, 1, edge);
      rect(c, ax, ay - dh, 1, dh + 1, edge);
      rect(c, ax + 31, ay + 15 - dh, 1, dh + 1, edge);
      rect(c, ax + 2, ay - 14 - dh + 4, 0, 0, edge);
    });
  });
}

/** Muro bajo de la fachada (borde delantero). 'L': a lo largo de x; 'R': a lo largo de y. */
export function lipSprite(side: "L" | "R", tiles: number): Sprite | null {
  return memo(`lip:${side}:${tiles}`, () => {
    const n = tiles * 16;
    const lh = 6;
    const hgt = n / 2 + lh + 8;
    const oy = side === "L" ? lh + 3 : n / 2 + lh + 3;
    return makeSprite(n + 4, hgt, 2, oy, (c, ax, ay) => {
      face(c, side, ax, ay, 0, lh, "#b9b8d0", 0, n);
      face(c, side, ax, ay, lh - 2, lh, "#f0f0f6", 0, n);
      face(c, side, ax, ay, 0, 2, "#8c8aa8", 0, n);
      const dir = side === "L" ? 1 : -1;
      line(c, ax, ay - lh, n, dir, "#34324a");
      line(c, ax, ay, n, dir, "#34324a");
      rect(c, ax, ay - lh, 1, lh + 1, "#34324a");
    });
  });
}

// ---------- escenario (suelo, muros, decoración de pared) ----------

export const WALL_H = 52;

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Rectángulo (en píxeles lógicos, origen en la casilla 0,0) que ocupa la escena. */
export function sceneBounds(w: number, h: number): Bounds {
  return {
    minX: -h * 16 - 6,
    minY: 16 - WALL_H - 8,
    maxX: w * 16 + 6,
    maxY: (w + h) * 8 + 8,
  };
}

const ART: Record<string, { rows: string[]; pal: Record<string, string> }> = {
  cart: {
    pal: { r: "#d6453d", y: "#f5d04c", w: "#fff7e6" },
    rows: [
      "rrrrrrrrrrrr",
      "rrrrrrrrrrrr",
      "rrwrrrrrrrrr",
      "rrwwrrrrrrrr",
      "rrrwyyyyyyrr",
      "rrrwywywywyr",
      "rrrwyyyyyyyr",
      "rrrrwyyyyyrr",
      "rrrrrwwwwwrr",
      "rrrrrwrrrwrr",
      "rrrrwwrrwwrr",
      "rrrrrrrrrrrr",
    ],
  },
  apple: {
    pal: { c: "#f6e9c8", r: "#d6453d", g: "#6fae4a", b: "#7a4a28", w: "#fff7e6", o: "#f0922e" },
    rows: [
      "cccccccccccc",
      "ccccccgccccc",
      "cccccbggcccc",
      "ccrrrbrrrocc",
      "crrrrrrrrooc",
      "crwrrrrrrooc",
      "crrrrrrrrooc",
      "ccrrrrrrrocc",
      "cccrrcccooco",
      "cccccccccccc",
      "cccccccccccc",
      "cccccccccccc",
    ],
  },
  percent: {
    pal: { r: "#d6453d", y: "#f5b82c", w: "#fff7e6" },
    rows: [
      "rrrrryyrrrrr",
      "rrryyyyyyrrr",
      "rryyyyyyyyrr",
      "rryywyyywyrr",
      "ryyywwywwyyr",
      "ryyyywyyyyyr",
      "ryyyywyywyyr",
      "ryyywwywwyyr",
      "rryyywyywyrr",
      "rryyyyyyyyrr",
      "rrryyyyyyrrr",
      "rrrrryyrrrrr",
    ],
  },
};

function paintArt(
  c: Ctx,
  side: "L" | "R",
  ox: number,
  oy: number,
  i0: number,
  vTop: number,
  name: string,
) {
  const a = ART[name];
  a.rows.forEach((row, r) => {
    for (let x = 0; x < row.length; x++)
      face(c, side, ox, oy, vTop - r - 1, vTop - r, a.pal[row[x]], i0 + x, i0 + x + 1);
  });
}

function paintWallDecor(c: Ctx, side: "L" | "R", ox: number, oy: number, tiles: number) {
  const order = ["window", "cart", "window", "apple", "window", "percent"];
  for (let t = 0; t < tiles; t++) {
    if (t % 3 !== 1) continue;
    const kind = order[((t / 3) | 0) % order.length];
    const mid = t * 16 + 8;
    if (kind === "window") {
      const i0 = mid - 11;
      face(c, side, ox, oy, 14, 41, "#f4f4fa", i0, i0 + 22);
      face(c, side, ox, oy, 16, 39, "#8cc4f0", i0 + 2, i0 + 20);
      face(c, side, ox, oy, 26, 28, "#f4f4fa", i0 + 2, i0 + 20);
      face(c, side, ox, oy, 16, 39, "#f4f4fa", i0 + 10, i0 + 12);
      face(c, side, ox, oy, 30, 38, "rgba(255,255,255,0.35)", i0 + 4, i0 + 8);
      face(c, side, ox, oy, 12, 14, "#b8b6d0", i0 - 1, i0 + 23);
    } else {
      const i0 = mid - 7;
      face(c, side, ox, oy, 14, 32, "#f4f4fa", i0, i0 + 14);
      face(c, side, ox, oy, 15, 31, "#34324a", i0 + 1, i0 + 13);
      paintArt(c, side, ox, oy, i0 + 1, 31, kind);
    }
  }
}

export interface FloorMap {
  w: number;
  h: number;
  storage: { x: number; y: number; w: number; h: number };
  doorX: number;
}

const FLOORS = ["#dba24e", "#d39a46", "#e0a955"];

/** Suelo, muros traseros, pavimento de la entrada y burlete de la puerta. */
export function backdropSprite(m: FloorMap): Sprite | null {
  const key = `bd:${m.w}x${m.h}:${m.doorX}`;
  return memo(key, () => {
    const b = sceneBounds(m.w, m.h);
    return makeSprite(b.maxX - b.minX, b.maxY - b.minY, -b.minX, -b.minY, (c, ax, ay) => {
      const P = (x: number, y: number) => {
        const p = project(x, y);
        return { x: ax + p.x, y: ay + p.y };
      };
      const inStorage = (x: number, y: number) =>
        x >= m.storage.x && x < m.storage.x + m.storage.w && y >= m.storage.y && y < m.storage.y + m.storage.h;
      // pavimento de la entrada
      for (let x = m.doorX - 2; x <= m.doorX + 3; x++) {
        const p = P(x, m.h - 1);
        topFace(c, p.x, p.y, 16, 16, (x & 1) === 0 ? "#7d7b8a" : "#72707f");
        line(c, p.x, p.y, 16, 1, "#5e5c6c");
        lineL(c, p.x, p.y, 16, "#5e5c6c");
      }
      // suelo
      for (let y = 1; y < m.h - 1; y++)
        for (let x = 1; x < m.w - 1; x++) {
          const p = P(x, y);
          if (inStorage(x, y)) {
            topFace(c, p.x, p.y, 16, 16, (x + y) & 1 ? "#bdb8ad" : "#b2ada1");
            continue;
          }
          topFace(c, p.x, p.y, 16, 16, FLOORS[(x * 5 + y * 3) % 3]);
          line(c, p.x, p.y, 16, 1, "#b87a30");
          line(c, p.x - 8, p.y + 4, 16, 1, "#c88a3a");
          if (((x + y) & 1) === 0) lineL(c, p.x, p.y, 8, "#b87a30");
          else lineL(c, p.x - 8, p.y + 4, 8, "#b87a30");
        }
      // almacén: borde de seguridad discontinuo
      const s = m.storage;
      const a = P(s.x + s.w, s.y);
      const bpt = P(s.x, s.y + s.h);
      for (let i = 0; i < s.w * 16; i += 4) {
        rect(c, bpt.x + i, bpt.y + (i >> 1), 2, 1, "#f5d04c");
        rect(c, bpt.x + i, bpt.y + (i >> 1) + 1, 2, 1, "#2b2b30");
      }
      for (let i = 0; i < s.h * 16; i += 4) {
        rect(c, a.x - i, a.y + (i >> 1), 2, 1, "#f5d04c");
        rect(c, a.x - i, a.y + (i >> 1) + 1, 2, 1, "#2b2b30");
      }
      // felpudo tras la puerta
      const mt = P(m.doorX - 1, m.h - 2);
      topFace(c, mt.x, mt.y + 3, 26, 10, "#8f2a24");
      topFace(c, mt.x, mt.y + 5, 22, 6, "#b53a32");
      // muros traseros
      const wallA = P(1, 1);
      const nA = (m.w - 2) * 16;
      const wallB = P(1, m.h - 1);
      const nB = (m.h - 2) * 16;
      const dark = "#34324a";
      for (const [side, ox, oy, n, base, tone] of [
        ["L", wallA.x, wallA.y, nA, "#b0afc8", 0],
        ["R", wallB.x, wallB.y, nB, "#c8c7dc", 1],
      ] as const) {
        face(c, side, ox, oy, 0, WALL_H, base, 0, n);
        face(c, side, ox, oy, 0, 4, shade(base, 0.82), 0, n);
        face(c, side, ox, oy, 4, 5, shade(base, 0.7), 0, n);
        face(c, side, ox, oy, WALL_H - 4, WALL_H, "#f2f2f8", 0, n);
        face(c, side, ox, oy, WALL_H - 5, WALL_H - 4, shade(base, 0.8), 0, n);
        const dir = side === "L" ? 1 : -1;
        line(c, ox, oy - WALL_H, n, dir, dark);
        line(c, ox, oy, n, dir, dark);
        rect(c, ox, oy - WALL_H, 1, WALL_H + 1, dark);
        rect(c, ox + n - 1, (side === "L" ? oy + (n >> 1) : oy - (n >> 1)) - WALL_H, 1, WALL_H + 1, dark);
        void tone;
      }
      paintWallDecor(c, "L", wallA.x, wallA.y, m.w - 2);
      paintWallDecor(c, "R", wallB.x, wallB.y, m.h - 2);
      // esquina
      rect(c, wallA.x, wallA.y - WALL_H, 1, WALL_H + 1, dark);
      rect(c, wallA.x + 1, wallA.y - WALL_H + 5, 1, WALL_H - 5, "#ffffff55");
    });
  });
}
