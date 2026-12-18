import { useEffect, useMemo, useRef, useState } from "react";
import { SPEED_MIN_PER_SEC } from "../../core/time";
import { EQUIPMENT_MAP, REPAIR_COST_FACTOR, type EquipmentType } from "../../domain/data/equipment";
import { doorTiles, placeEquipment, STORAGE_ZONE, tilesOf } from "../../domain/map";
import { repairEquipment, sellEquipment } from "../../domain/storeOps";
import { useGameStore } from "../../state/gameStore";
import { money } from "../format";
import { canMoveTo, clampedTarget, clampOffset, footprintOf, toggleRot, type Rot, type Tile } from "../screens/mapDrag";
import { useGame } from "../useGame";
import {
  buildLayout,
  createRng,
  openCheckouts,
  queueTiles,
  stepCrowd,
  type Crowd,
  type Layout,
} from "./agents";
import { findPath, isWalkable } from "./geometry";
import { sceneBounds } from "./iso/art";
import { unproject } from "./iso/gfx";
import {
  drawAmbient,
  drawScene,
  pieceSprite,
  spriteHit,
  type Dir,
  type GhostPiece,
  type Walker,
} from "./iso/scene";
import "./storeview.css";

interface Track {
  x: number;
  y: number;
  dir: Dir;
  dist: number;
  moving: boolean;
}

const STEP_CYCLE = [1, 0, 2, 0];
const MIN_ZOOM = 1;
const MAX_ZOOM = 6;
const STORAGE = STORAGE_ZONE;

/**
 * `buildLayout` elige la primera casilla libre junto a cada equipo, que puede quedar en un
 * hueco cerrado y sin ruta desde la puerta. Aquí se sustituye por la vecina alcanzable más
 * cercana a la puerta y se descartan las estanterías inalcanzables.
 */
function reachableLayout(layout: Layout): Layout {
  const { grid, door } = layout;
  const dist = (t: Tile) => findPath(grid, door, t)?.length ?? Infinity;
  const nearestAccess = (tiles: Tile[], fallback: Tile): Tile => {
    let best = fallback;
    let bestD = dist(fallback);
    for (const t of tiles)
      for (const [dx, dy] of [
        [0, 1],
        [1, 0],
        [-1, 0],
        [0, -1],
      ] as const) {
        const n = { x: t.x + dx, y: t.y + dy };
        if (!isWalkable(grid, n)) continue;
        const d = dist(n);
        if (d < bestD) {
          best = n;
          bestD = d;
        }
      }
    return best;
  };
  const checkouts = layout.checkouts.map((c) => ({ ...c, access: nearestAccess(c.tiles, c.access) }));
  const shelves = layout.shelves.filter((t) => dist(t) < Infinity);
  return { ...layout, shelves: shelves.length > 0 ? shelves : layout.shelves, checkouts };
}

function dirBetween(dx: number, dy: number): Dir {
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
}

function updateTracks(crowd: Crowd, tracks: Map<number, Track>) {
  const alive = new Set<number>();
  for (const a of crowd.agents) {
    alive.add(a.id);
    const t = tracks.get(a.id);
    if (!t) {
      tracks.set(a.id, { x: a.x, y: a.y, dir: "down", dist: 0, moving: false });
      continue;
    }
    const dx = a.x - t.x;
    const dy = a.y - t.y;
    const d = Math.hypot(dx, dy);
    t.moving = d > 1e-4;
    if (t.moving) {
      t.dir = dirBetween(dx, dy);
      t.dist += d;
    }
    t.x = a.x;
    t.y = a.y;
  }
  for (const id of tracks.keys()) if (!alive.has(id)) tracks.delete(id);
}

function useReducedMotion() {
  const ref = useRef(false);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    ref.current = mq.matches;
    const on = () => {
      ref.current = mq.matches;
    };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return ref;
}

interface DragState {
  id: string;
  type: EquipmentType;
  rot: Rot;
  offset: Tile;
  target: Tile;
  valid: boolean;
  startX: number;
  startY: number;
  moved: boolean;
  wasSelected: boolean;
}

interface Cam {
  zoom: number;
  cx: number;
  cy: number;
}

export function IsoView() {
  const { state, run } = useGame();
  const setScreen = useGameStore((s) => s.setScreen);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(state);
  latest.current = state;
  const still = useReducedMotion();
  const crowd = useRef<Crowd>({ agents: [], carry: 0 });
  const tracks = useRef(new Map<number, Track>());
  const cam = useRef<Cam>({ zoom: 3, cx: 0, cy: 0 });
  const touched = useRef(false);
  const hoverRef = useRef<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const panRef = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [, bump] = useState(0);

  const { map, store } = state;
  const equipment = store.equipment;
  const signature = JSON.stringify([map.w, map.h, map.placements, equipment.map((e) => [e.id, e.type, e.broken])]);
  const layout = useMemo(
    () => reachableLayout(buildLayout(latest.current.map, latest.current.store.equipment)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature],
  );
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  useEffect(() => {
    crowd.current = { agents: [], carry: 0 };
    tracks.current.clear();
  }, [layout]);

  const setSel = (id: string | null) => {
    selectedRef.current = id;
    setSelectedId(id);
  };
  const setHover = (id: string | null) => {
    if (hoverRef.current === id) return;
    hoverRef.current = id;
    setHoverId(id);
  };
  const say = (msg: string | null) => {
    setNote(msg);
    if (msg) window.setTimeout(() => setNote((n) => (n === msg ? null : n)), 4000);
  };

  // ----- cámara -----
  const dpr = () => window.devicePixelRatio || 1;
  const ppu = () => Math.max(1, Math.round(cam.current.zoom * dpr()));
  const fitCamera = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const b = sceneBounds(map.w, map.h);
    const bw = b.maxX - b.minX;
    const bh = b.maxY - b.minY;
    const fit = Math.floor(Math.min(canvas.clientWidth / bw, canvas.clientHeight / bh));
    cam.current = {
      zoom: Math.max(2, Math.min(MAX_ZOOM, fit)),
      cx: (b.minX + b.maxX) / 2,
      cy: (b.minY + b.maxY) / 2,
    };
  };
  useEffect(() => {
    touched.current = false;
    fitCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map.w, map.h]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const resize = () => {
      const d = dpr();
      const w = Math.max(1, Math.round(wrap.clientWidth * d));
      const h = Math.max(1, Math.round(wrap.clientHeight * d));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      if (!touched.current) fitCamera();
    };
    resize();
    fitCamera();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Coordenadas del cliente → píxeles lógicos de la escena. */
  const toLogical = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current!;
    const r = canvas.getBoundingClientRect();
    const k = canvas.width / r.width;
    const p = ppu();
    return {
      x: ((clientX - r.left) * k - canvas.width / 2) / p + cam.current.cx,
      y: ((clientY - r.top) * k - canvas.height / 2) / p + cam.current.cy,
    };
  };

  const placed = (id: string) => map.placements.find((p) => p.equipmentId === id);
  const typeOfId = (id: string) => equipment.find((e) => e.id === id)?.type;

  /** Pieza bajo un punto lógico: primero por sprite (de delante hacia atrás), luego por su huella. */
  const pickPiece = (lx: number, ly: number): string | null => {
    const order = [...map.placements].sort((a, b) => {
      const fa = EQUIPMENT_MAP[typeOfId(a.equipmentId) ?? "shelf"];
      const fb = EQUIPMENT_MAP[typeOfId(b.equipmentId) ?? "shelf"];
      const ka = a.x + a.y + (a.rot ? fa.h + fa.w : fa.w + fa.h);
      const kb = b.x + b.y + (b.rot ? fb.h + fb.w : fb.w + fb.h);
      return kb - ka;
    });
    for (const p of order) {
      const type = typeOfId(p.equipmentId);
      if (!type) continue;
      const pc = pieceSprite(type, p.equipmentId, p.x, p.y, p.rot);
      if (pc.sprite && spriteHit(pc.sprite, lx - pc.t.x, ly - pc.t.y)) return p.equipmentId;
    }
    const g = unproject(lx, ly);
    const tx = Math.floor(g.x);
    const ty = Math.floor(g.y);
    for (const p of order) {
      const type = typeOfId(p.equipmentId);
      if (type && tilesOf(p, type).some((t) => t.x === tx && t.y === ty)) return p.equipmentId;
    }
    return null;
  };

  const groundTile = (clientX: number, clientY: number): Tile => {
    const l = toLogical(clientX, clientY);
    const g = unproject(l.x, l.y);
    return { x: Math.floor(g.x), y: Math.floor(g.y) };
  };

  const evaluate = (d: DragState, pointer: Tile, rot: Rot): DragState => {
    const fp = footprintOf(d.type, rot);
    const offset = clampOffset(d.offset, fp);
    const target = clampedTarget(pointer, offset, fp, latest.current.map);
    return { ...d, rot, offset, target, valid: canMoveTo(latest.current, d.id, target.x, target.y, rot) };
  };

  const commit = (id: string, x: number, y: number, rot: Rot) => {
    const err = run((ctx) => placeEquipment(ctx.state, id, x, y, rot));
    say(err);
    return err === null;
  };

  // ----- punteros -----
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setMenu(null);
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const l = toLogical(e.clientX, e.clientY);
    const id = pickPiece(l.x, l.y);
    const type = id ? typeOfId(id) : undefined;
    const p = id ? placed(id) : undefined;
    if (id && type && p) {
      const pt = groundTile(e.clientX, e.clientY);
      dragRef.current = {
        id,
        type,
        rot: p.rot,
        offset: { x: pt.x - p.x, y: pt.y - p.y },
        target: { x: p.x, y: p.y },
        valid: true,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
        wasSelected: id === selectedRef.current,
      };
      setSel(id);
    } else {
      touched.current = true;
      panRef.current = { x: e.clientX, y: e.clientY, cx: cam.current.cx, cy: cam.current.cy };
      setSel(null);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = wrapRef.current!.getBoundingClientRect();
    setTip({ x: e.clientX - r.left, y: e.clientY - r.top });
    const d = dragRef.current;
    if (d) {
      const moved = d.moved || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 4;
      if (moved) dragRef.current = { ...evaluate(d, groundTile(e.clientX, e.clientY), d.rot), moved: true };
      return;
    }
    const pan = panRef.current;
    if (pan) {
      const k = canvasRef.current!.width / canvasRef.current!.getBoundingClientRect().width;
      cam.current.cx = pan.cx - ((e.clientX - pan.x) * k) / ppu();
      cam.current.cy = pan.cy - ((e.clientY - pan.y) * k) / ppu();
      return;
    }
    const l = toLogical(e.clientX, e.clientY);
    setHover(pickPiece(l.x, l.y));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    panRef.current = null;
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    if (!d.moved) {
      if (d.wasSelected) setSel(null);
      return;
    }
    const cur = evaluate(d, groundTile(e.clientX, e.clientY), d.rot);
    if (cur.valid) commit(cur.id, cur.target.x, cur.target.y, cur.rot);
    else say("No se puede colocar ahí. La pieza vuelve a su sitio.");
  };

  const onContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const l = toLogical(e.clientX, e.clientY);
    const id = pickPiece(l.x, l.y);
    const r = wrapRef.current!.getBoundingClientRect();
    if (id) {
      setSel(id);
      setMenu({ x: e.clientX - r.left, y: e.clientY - r.top, id });
    } else setMenu(null);
  };

  // rueda: zoom hacia el cursor (listener no pasivo)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      touched.current = true;
      const c = cam.current;
      const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, c.zoom + (e.deltaY < 0 ? 1 : -1)));
      if (z === c.zoom) return;
      const r = canvas.getBoundingClientRect();
      const k = canvas.width / r.width;
      const ox = (e.clientX - r.left) * k - canvas.width / 2;
      const oy = (e.clientY - r.top) * k - canvas.height / 2;
      const before = Math.max(1, Math.round(c.zoom * dpr()));
      const wx = c.cx + ox / before;
      const wy = c.cy + oy / before;
      c.zoom = z;
      const after = Math.max(1, Math.round(z * dpr()));
      c.cx = wx - ox / after;
      c.cy = wy - oy / after;
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  // teclado: R rota, Esc cancela / deselecciona
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
      const d = dragRef.current;
      if (e.key === "Escape") {
        if (d) {
          dragRef.current = null;
          say("Movimiento cancelado.");
        } else {
          setSel(null);
          setMenu(null);
        }
      } else if (e.key === "r" || e.key === "R") {
        if (d?.moved) {
          const anchor: Tile = { x: d.target.x + d.offset.x, y: d.target.y + d.offset.y };
          dragRef.current = { ...evaluate(d, anchor, toggleRot(d.rot)), moved: true };
        } else if (selectedRef.current) {
          const p = placed(selectedRef.current);
          if (p) commit(selectedRef.current, p.x, p.y, toggleRot(p.rot));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  // ----- bucle de dibujo -----
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const rng = createRng(1337);
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const st = latest.current;
      const lay = layoutRef.current;
      const live = st.live;
      const walk = st.clock.speed === 0 ? 0 : Math.min(2.5, 1 + st.clock.speed / 5);
      stepCrowd(crowd.current, lay, rng, live, SPEED_MIN_PER_SEC[st.clock.speed] * dt, dt * walk);
      updateTracks(crowd.current, tracks.current);

      const time = now / 1000;
      const doors = doorTiles(st.map);
      const walkers: Walker[] = crowd.current.agents.map((a) => {
        const t = tracks.current.get(a.id);
        const frameIdx = t && t.moving ? STEP_CYCLE[Math.floor(t.dist * 3) % STEP_CYCLE.length] : 0;
        const idx = a.next - 1;
        return {
          x: a.x,
          y: a.y,
          dir: t?.dir ?? "down",
          frame: frameIdx,
          variant: a.id,
          basket: a.checkoutId !== null && idx > a.pauseAt && (a.payAt < 0 || idx <= a.payAt),
        };
      });
      const open = openCheckouts(lay, live.openCheckouts);
      queueTiles(lay, open, live.queueEstimate).forEach((slots, i) => {
        const ct = open[i]?.tiles[0];
        slots.forEach((sl, j) => {
          const target = j === 0 ? ct : slots[j - 1];
          walkers.push({
            x: sl.x,
            y: sl.y,
            dir: target ? dirBetween(target.x - sl.x, target.y - sl.y) : "down",
            frame: 0,
            variant: i * 2 + j + 3,
            basket: true,
          });
        });
      });
      let stocker = null;
      if (live.stockerPresent) {
        const span = STORAGE.w - 1;
        const ph = (time * 0.5) % (2 * span);
        stocker = {
          x: STORAGE.x + (ph < span ? ph : 2 * span - ph),
          y: STORAGE.y + STORAGE.h - 1,
          dir: (ph < span ? "right" : "left") as Dir,
          frame: still.current ? 0 : STEP_CYCLE[Math.floor(time * 6) % STEP_CYCLE.length],
        };
      }
      const doorNear = crowd.current.agents.some((a) =>
        doors.some((t) => Math.abs(a.x - t.x) + Math.abs(a.y - t.y) < 1.6),
      );
      const d = dragRef.current;
      const ghost: GhostPiece | null =
        d?.moved ? { id: d.id, type: d.type, x: d.target.x, y: d.target.y, rot: d.rot, valid: d.valid } : null;

      const c = cam.current;
      const p = Math.max(1, Math.round(c.zoom * (window.devicePixelRatio || 1)));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(p, 0, 0, p, Math.round(canvas.width / 2 - c.cx * p), Math.round(canvas.height / 2 - c.cy * p));
      const hour = (st.clock.timeMin / 60) % 24;
      drawScene(ctx, {
        map: st.map,
        equipment: st.store.equipment,
        storage: STORAGE,
        walkers,
        cashiers: open.map((o) => o.tiles[0]).filter((t): t is Tile => !!t),
        stocker,
        doorOpen: doorNear,
        blackout: st.flags.blackout,
        hour,
        time,
        still: still.current,
        hoverId: hoverRef.current,
        selectedId: selectedRef.current,
        ghost,
      });
      drawAmbient(ctx, canvas.width, canvas.height, {
        hour,
        blackout: st.flags.blackout,
        time,
        still: still.current,
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [still]);

  const info = hoverId ?? selectedId;
  const infoEq = info ? equipment.find((e) => e.id === info) : undefined;
  const infoDef = infoEq ? EQUIPMENT_MAP[infoEq.type] : undefined;
  const menuEq = menu ? equipment.find((e) => e.id === menu.id) : undefined;
  const menuDef = menuEq ? EQUIPMENT_MAP[menuEq.type] : undefined;

  return (
    <div className="iso" ref={wrapRef} data-blackout={state.flags.blackout || undefined}>
      <canvas
        ref={canvasRef}
        className="iso__canvas"
        aria-label="Vista isométrica de la tienda"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          dragRef.current = null;
          panRef.current = null;
        }}
        onPointerLeave={() => {
          setHover(null);
          setTip(null);
        }}
        onContextMenu={onContextMenu}
        data-grab={hoverId ? "piece" : undefined}
      />
      {state.flags.blackout && (
        <span className="iso__badge" role="status">
          ⚡ Apagón
        </span>
      )}
      {hoverId && infoEq && infoDef && tip && !menu && !dragRef.current?.moved && (
        <div className="tip" style={{ left: tip.x + 18, top: tip.y + 18 }} role="tooltip">
          <div className="tip__title">{infoDef.name}</div>
          <div className="tip__row">
            <span>Estado</span>
            <b className={infoEq.broken ? "bad" : "ok"}>{infoEq.broken ? "Averiado" : "Operativo"}</b>
          </div>
          {infoDef.storage && (
            <div className="tip__row">
              <span>Capacidad</span>
              <b>{infoDef.capacity} uds</b>
            </div>
          )}
          {infoDef.kwhPerDay > 0 && (
            <div className="tip__row">
              <span>Consumo</span>
              <b>{infoDef.kwhPerDay} kWh/día</b>
            </div>
          )}
          <div className="tip__row">
            <span>Valor</span>
            <b>{money(infoDef.priceCents)}</b>
          </div>
        </div>
      )}
      {menu && menuEq && menuDef && (
        <ul className="ctx" style={{ left: menu.x, top: menu.y }} role="menu">
          <li className="ctx__title">{menuDef.name}</li>
          <li>
            <button
              role="menuitem"
              onClick={() => {
                const p = placed(menu.id);
                if (p) commit(menu.id, p.x, p.y, toggleRot(p.rot));
                setMenu(null);
              }}
            >
              Rotar <kbd>R</kbd>
            </button>
          </li>
          {menuEq.broken && (
            <li>
              <button
                role="menuitem"
                onClick={() => {
                  say(run((ctx) => repairEquipment(ctx, menu.id)));
                  setMenu(null);
                }}
              >
                Reparar ({money(Math.round(menuDef.priceCents * REPAIR_COST_FACTOR))})
              </button>
            </li>
          )}
          <li>
            <button
              role="menuitem"
              className="danger"
              onClick={() => {
                say(run((ctx) => sellEquipment(ctx, menu.id)));
                setSel(null);
                setMenu(null);
              }}
            >
              Vender ({money(Math.round(menuDef.priceCents * 0.4))})
            </button>
          </li>
          <li>
            <button
              role="menuitem"
              onClick={() => {
                setScreen("store");
                setMenu(null);
              }}
            >
              Gestionar tienda…
            </button>
          </li>
        </ul>
      )}
      <div className="hints" onClick={() => bump((n) => n + 1)}>
        <div className="hints__name">
          {note ? <span className="warn">{note}</span> : infoDef ? infoDef.name : "\u00A0"}
        </div>
        <div className="hints__row">
          <span className="hint" data-btn="left">
            <i />
            <b>Arrastrar pieza</b>
            <small>mover por la sala</small>
          </span>
          <span className="hint" data-btn="right">
            <i />
            <b>Más acciones</b>
            <small>rotar, reparar, vender…</small>
          </span>
          <span className="hint" data-btn="wheel">
            <i />
            <b>Zoom</b>
            <small>rueda del ratón</small>
          </span>
          <span className="hint" data-btn="drag">
            <i />
            <b>Mover vista</b>
            <small>clic y arrastrar</small>
          </span>
        </div>
      </div>
    </div>
  );
}
