/** Composición de la escena isométrica: ordena por profundidad y dibuja a coordenadas lógicas. */
import { EQUIPMENT_MAP } from "../../../domain/data/equipment";
import { doorTiles, tilesOf, type MapState } from "../../../domain/map";
import type { EquipmentKind } from "../geometry";
import {
  CASHIER_LOOK,
  CUSTOMER_VARIANTS,
  HEIGHT,
  STOCKER_LOOK,
  backdropSprite,
  crateSprite,
  customerLook,
  equipmentSprite,
  glassDoorSprite,
  lipSprite,
  personSprite,
  plantSprite,
  shadowSprite,
  type Facing,
  type Kind,
} from "./art";
import {
  fillDiamond,
  makeCanvas,
  outlineDiamond,
  project,
  rect,
  type Ctx,
  type Sprite,
} from "./gfx";

export type Dir = "down" | "up" | "left" | "right";

export interface Walker {
  x: number;
  y: number;
  dir: Dir;
  frame: number;
  variant: number;
  basket: boolean;
}

export interface GhostPiece {
  id: string;
  type: EquipmentKind;
  x: number;
  y: number;
  rot: 0 | 1;
  valid: boolean;
}

export interface SceneInput {
  map: MapState;
  equipment: readonly { id: string; type: EquipmentKind; broken: boolean }[];
  storage: { x: number; y: number; w: number; h: number };
  walkers: readonly Walker[];
  /** Tiles de las cajas con cajero visible. */
  cashiers: readonly { x: number; y: number }[];
  stocker: { x: number; y: number; dir: Dir; frame: number } | null;
  doorOpen: boolean;
  blackout: boolean;
  hour: number;
  time: number;
  still: boolean;
  hoverId: string | null;
  selectedId: string | null;
  ghost: GhostPiece | null;
}

interface Entity {
  key: number;
  paint: (c: Ctx) => void;
}

function blit(c: Ctx, s: Sprite | null, x: number, y: number) {
  if (s) c.drawImage(s.canvas as CanvasImageSource, x - s.ax, y - s.ay);
}

/** Dirección de tile → orientación isométrica (frente/espalda + espejo). */
export function facingOf(dir: Dir): { facing: Facing; mirror: boolean } {
  switch (dir) {
    case "down":
      return { facing: "front", mirror: false };
    case "right":
      return { facing: "front", mirror: true };
    case "left":
      return { facing: "back", mirror: false };
    case "up":
      return { facing: "back", mirror: true };
  }
}

/** Tinte de ambiente por hora: cálido por la mañana, neutro de día, frío al anochecer. */
const TINTS: readonly [number, number, number, number, number][] = [
  [0, 18, 28, 80, 0.42],
  [5, 30, 40, 100, 0.34],
  [7, 255, 170, 90, 0.14],
  [9, 255, 210, 150, 0.04],
  [12, 255, 255, 255, 0],
  [16, 255, 230, 170, 0.04],
  [18, 255, 140, 70, 0.16],
  [20, 40, 50, 120, 0.3],
  [22, 18, 28, 80, 0.4],
  [24, 18, 28, 80, 0.42],
];

export function tintFor(hour: number): string | null {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < TINTS.length; i++) {
    const a = TINTS[i - 1];
    const b = TINTS[i];
    if (h <= b[0]) {
      const k = (h - a[0]) / (b[0] - a[0]);
      const m = (j: 1 | 2 | 3 | 4) => a[j] + (b[j] - a[j]) * k;
      const alpha = m(4);
      if (alpha < 0.005) return null;
      return `rgb(${Math.round(m(1))} ${Math.round(m(2))} ${Math.round(m(3))} / ${alpha.toFixed(3)})`;
    }
  }
  return null;
}

/** Huella de una pieza colocada. */
export function pieceRect(
  p: { x: number; y: number; rot: 0 | 1 },
  fp: { w: number; h: number },
) {
  return { x: p.x, y: p.y, w: p.rot ? fp.h : fp.w, d: p.rot ? fp.w : fp.h };
}

const FP = EQUIPMENT_MAP;

/** Sprite y esquina del suelo de una pieza (para dibujar y para elegir con el ratón). */
export function pieceSprite(
  kind: Kind,
  id: string,
  x: number,
  y: number,
  rot: 0 | 1,
) {
  const fp = FP[kind];
  const w = rot ? fp.h : fp.w;
  const d = rot ? fp.w : fp.h;
  const sprite = equipmentSprite(kind, w, d, id);
  const t = project(x, y);
  return { sprite, w, d, t };
}

export function drawScene(c: Ctx, s: SceneInput) {
  const { map } = s;
  c.imageSmoothingEnabled = false;
  const doors = doorTiles(map);
  const doorX = doors[0]?.x ?? Math.floor(map.w / 2) - 1;
  blit(
    c,
    backdropSprite({ w: map.w, h: map.h, storage: s.storage, doorX }),
    0,
    0,
  );

  const ents: Entity[] = [];
  const kinds = new Map(s.equipment.map((e) => [e.id, e]));

  // Decoración fija: cajas del almacén, plantas, puerta, burlete de fachada.
  const st = s.storage;
  ents.push({
    key: st.x + 1 + st.y + 1 + 0.2,
    paint: (g) => {
      const p = project(st.x, st.y);
      blit(g, crateSprite(2), p.x + 16, p.y + 8 + 1);
    },
  });
  ents.push({
    key: st.x + 2 + st.y + 1 + 0.2,
    paint: (g) => {
      const p = project(st.x + 1, st.y);
      blit(g, crateSprite(1), p.x + 16, p.y + 8 + 1);
    },
  });
  for (const px of [doorX - 1, doorX + 2]) {
    ents.push({
      key: px + map.h + 0.3,
      paint: (g) => {
        const p = project(px + 0.5, map.h - 0.5);
        blit(g, plantSprite(), p.x, p.y + 6);
      },
    });
  }
  ents.push({
    key: doorX + 1 + map.h - 1,
    paint: (g) => {
      const p = project(doorX, map.h - 1);
      blit(g, glassDoorSprite(s.doorOpen && !s.blackout), p.x, p.y);
    },
  });
  ents.push({
    key: doorX - 1 + map.h - 1 + 0.5,
    paint: (g) => {
      const p = project(1, map.h - 1);
      blit(g, lipSprite("L", Math.max(0, doorX - 1)), p.x - 0, p.y);
    },
  });
  ents.push({
    key: map.w - 1 + map.h - 1 + 0.5,
    paint: (g) => {
      const right = map.w - 1 - (doorX + 2);
      const p = project(doorX + 2, map.h - 1);
      blit(g, lipSprite("L", right), p.x, p.y);
      const q = project(map.w - 1, map.h - 1);
      blit(g, lipSprite("R", map.h - 2), q.x, q.y);
    },
  });

  // Muebles
  for (const p of map.placements) {
    const eq = kinds.get(p.equipmentId);
    if (!eq) continue;
    if (s.ghost && s.ghost.id === p.equipmentId) continue;
    const kind = eq.type as Kind;
    const piece = pieceSprite(kind, eq.id, p.x, p.y, p.rot);
    const key = p.x + piece.w + p.y + piece.d;
    ents.push({
      key,
      paint: (g) => {
        blit(g, piece.sprite, piece.t.x, piece.t.y);
        if (eq.broken) {
          const f = s.still ? 0 : Math.floor(s.time * 3) % 2;
          const k0 = project(p.x + piece.w / 2, p.y + piece.d / 2);
          const top = k0.y - HEIGHT[kind] - 6;
          rect(g, k0.x - 5, top - 9 - f, 11, 9, "#2b1d1a");
          rect(g, k0.x - 4, top - 8 - f, 9, 7, f ? "#ffd23c" : "#f0922e");
          rect(g, k0.x, top - 7 - f, 1, 4, "#2b1d1a");
          rect(g, k0.x, top - 2 - f, 1, 1, "#2b1d1a");
          if (!s.still)
            for (let i = 0; i < 3; i++) {
              const t = (s.time * 14 + i * 9) % 18;
              rect(g, k0.x - 4 + i * 4 + (i % 2), top - 10 - t, 2, 2, "rgb(150 150 160 / 0.6)");
            }
        }
      },
    });
    const isCheckout = kind === "checkout";
    if (isCheckout) {
      const tiles = tilesOf(p, "checkout");
      const t0 = tiles[0];
      const manned = t0 && s.cashiers.some((q) => q.x === t0.x && q.y === t0.y);
      if (t0 && manned) {
        ents.push({
          key: key + 0.01,
          paint: (g) => {
            const fp = project(t0.x + 0.5, t0.y + 0.5);
            const sp = personSprite(CASHIER_LOOK, "front", false, 0, "none", 15);
            blit(g, sp, fp.x, fp.y - HEIGHT.checkout + 7);
          },
        });
      }
    }
  }

  // Personas
  const addWalker = (
    x: number,
    y: number,
    dir: Dir,
    frame: number,
    look: ReturnType<typeof customerLook>,
    extra: "none" | "basket" | "box",
  ) => {
    const { facing, mirror } = facingOf(dir);
    ents.push({
      key: x + y + 1 + 0.05,
      paint: (g) => {
        const p = project(x + 0.5, y + 0.5);
        blit(g, shadowSprite(), p.x, p.y + 1);
        blit(g, personSprite(look, facing, mirror, frame, extra), p.x, p.y + 2);
      },
    });
  };
  for (const w of s.walkers)
    addWalker(
      w.x,
      w.y,
      w.dir,
      w.frame,
      customerLook(w.variant % CUSTOMER_VARIANTS),
      w.basket ? "basket" : "none",
    );
  if (s.stocker)
    addWalker(s.stocker.x, s.stocker.y, s.stocker.dir, s.stocker.frame, STOCKER_LOOK, "box");

  ents.sort((a, b) => a.key - b.key);
  for (const e of ents) e.paint(c);

  // Selección, hover y fantasma
  const mark = (id: string, col: string) => {
    const p = map.placements.find((q) => q.equipmentId === id);
    const eq = kinds.get(id);
    if (!p || !eq) return;
    const r = pieceRect(p, FP[eq.type as Kind]);
    const t = project(r.x, r.y);
    outlineDiamond(c, t.x, t.y, r.w, r.d, col);
    outlineDiamond(c, t.x, t.y + 1, r.w, r.d, col);
  };
  if (s.hoverId && s.hoverId !== s.selectedId) mark(s.hoverId, "#fff7a8");
  if (s.selectedId) {
    mark(s.selectedId, "#f5d04c");
    const p = map.placements.find((q) => q.equipmentId === s.selectedId);
    const eq = p && kinds.get(s.selectedId);
    if (p && eq) {
      const fp = FP[eq.type as Kind];
      const r = pieceRect(p, fp);
      const k = project(r.x + r.w / 2, r.y + r.d / 2);
      const bob = s.still ? 0 : Math.round(Math.sin(s.time * 4) * 1.5);
      const y = k.y - HEIGHT[eq.type as Kind] - 26 + bob;
      rect(c, k.x - 7, y, 14, 14, "#2b1d1a");
      rect(c, k.x - 6, y + 1, 12, 12, "#f5d04c");
      rect(c, k.x - 6, y + 1, 12, 1, "#fff2a0");
      rect(c, k.x - 1, y + 3, 2, 2, "#2b1d1a");
      rect(c, k.x - 1, y + 6, 2, 5, "#2b1d1a");
      rect(c, k.x - 1, y + 14, 2, 2, "#2b1d1a");
    }
  }
  if (s.ghost) {
    const g = s.ghost;
    const fp = FP[g.type as Kind];
    const r = pieceRect(g, fp);
    const t = project(r.x, r.y);
    fillDiamond(c, t.x, t.y, r.w, r.d, g.valid ? "rgb(90 230 110 / 0.55)" : "rgb(240 70 60 / 0.55)");
    outlineDiamond(c, t.x, t.y, r.w, r.d, g.valid ? "#8dff9a" : "#ff6a5e");
    const piece = pieceSprite(g.type as Kind, g.id, g.x, g.y, g.rot);
    c.globalAlpha = 0.7;
    blit(c, piece.sprite, piece.t.x, piece.t.y);
    c.globalAlpha = 1;
  }
}

/** Efectos de pantalla completa (tinte, apagón) que solo afectan a los píxeles ya dibujados. */
export function drawAmbient(
  c: Ctx,
  w: number,
  h: number,
  s: Pick<SceneInput, "hour" | "blackout" | "time" | "still">,
) {
  const tint = tintFor(s.hour);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-atop";
  if (tint) {
    c.fillStyle = tint;
    c.fillRect(0, 0, w, h);
  }
  if (s.blackout) {
    c.fillStyle = "rgb(3 5 12 / 0.7)";
    c.fillRect(0, 0, w, h);
    const flick = s.still ? 0.8 : Math.sin(s.time * 23) + Math.sin(s.time * 7.3) > 0.2 ? 1 : 0.25;
    c.fillStyle = `rgb(255 60 50 / ${0.18 * flick})`;
    c.fillRect(0, 0, w, h);
  }
  c.restore();
}

/** Lienzo auxiliar para sondear la transparencia de un sprite al hacer clic. */
const probe = (() => {
  let cv: HTMLCanvasElement | OffscreenCanvas | null | undefined;
  return () => {
    if (cv === undefined) cv = makeCanvas(1, 1);
    return cv;
  };
})();

export function spriteHit(s: Sprite, dx: number, dy: number): boolean {
  const x = Math.floor(dx + s.ax);
  const y = Math.floor(dy + s.ay);
  if (x < 0 || y < 0 || x >= s.canvas.width || y >= s.canvas.height) return false;
  const p = probe();
  const pc = p?.getContext("2d", { willReadFrequently: true }) as Ctx | null | undefined;
  if (!p || !pc) return false;
  pc.clearRect(0, 0, 1, 1);
  pc.drawImage(s.canvas as CanvasImageSource, x, y, 1, 1, 0, 0, 1, 1);
  return pc.getImageData(0, 0, 1, 1).data[3] > 40;
}
