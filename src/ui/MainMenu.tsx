import { useEffect, useRef, useState } from "react";
import { deleteGame, listSaves } from "../persistence/saveRepo";
import { useGameStore } from "../state/gameStore";
import { Card, ErrorBox } from "./components";
import { money } from "./format";
import { sceneBounds } from "./storeview/iso/art";
import { drawScene, type SceneInput } from "./storeview/iso/scene";
import "./menu.css";

/** Escaparate: una tienda pequeña dibujada con el mismo motor isométrico del juego. */
const SCALE = 2;
const MAP = {
  w: 9,
  h: 8,
  placements: [
    { equipmentId: "s1", x: 4, y: 2, rot: 0 as const },
    { equipmentId: "s2", x: 6, y: 2, rot: 0 as const },
    { equipmentId: "f1", x: 1, y: 4, rot: 1 as const },
    { equipmentId: "z1", x: 3, y: 4, rot: 0 as const },
    { equipmentId: "c1", x: 6, y: 5, rot: 0 as const },
  ],
};
const BOUNDS = sceneBounds(MAP.w, MAP.h);
const STAGE_W = (BOUNDS.maxX - BOUNDS.minX) * SCALE;
const STAGE_H = (BOUNDS.maxY - BOUNDS.minY) * SCALE;

const SCENE: SceneInput = {
  map: MAP,
  equipment: [
    { id: "s1", type: "shelf", broken: false },
    { id: "s2", type: "shelf", broken: false },
    { id: "f1", type: "fridge", broken: false },
    { id: "z1", type: "freezer", broken: false },
    { id: "c1", type: "checkout", broken: false },
  ],
  storage: { x: 1, y: 1, w: 2, h: 2 },
  walkers: [
    { x: 4, y: 4, dir: "right", frame: 0, variant: 1, basket: true },
    { x: 5, y: 3, dir: "down", frame: 0, variant: 4, basket: false },
    { x: 5, y: 6, dir: "up", frame: 0, variant: 7, basket: true },
  ],
  cashiers: [{ x: 6, y: 5 }],
  stocker: { x: 1.5, y: 2, dir: "right", frame: 0 },
  doorOpen: true,
  blackout: false,
  hour: 12,
  time: 0,
  still: true,
  hoverId: null,
  selectedId: null,
  ghost: null,
};

function Storefront() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    // Sin canvas (SSR, pruebas o navegadores antiguos) el escaparate simplemente no se dibuja.
    const ctx = canvasRef.current?.getContext("2d") ?? null;
    if (!ctx) return;
    ctx.setTransform(SCALE, 0, 0, SCALE, -BOUNDS.minX * SCALE, -BOUNDS.minY * SCALE);
    drawScene(ctx, SCENE);
  }, []);

  return (
    <div className="menu-stage" aria-hidden="true">
      <canvas
        ref={canvasRef}
        width={STAGE_W}
        height={STAGE_H}
        className="menu-canvas"
      />
    </div>
  );
}

export function MainMenu() {
  const newGame = useGameStore((s) => s.newGame);
  const loadGame = useGameStore((s) => s.loadGame);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [, forceRefresh] = useState(0);

  const saves = listSaves();

  return (
    <div className="menu-screen">
      <div className="menu-box">
        <Storefront />

        <div className="menu-title">
          <h1>Supermarket Tycoon</h1>
          <p>
            Gestiona tu supermercado: compras, precios, personal, facturas y
            expansión.
          </p>
        </div>

        <Card title="Nueva partida">
          <div className="form-row">
            <input
              className="menu-name"
              placeholder="Nombre del supermercado"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && newGame(name)}
            />
            <button className="primary" onClick={() => newGame(name)}>
              Empezar
            </button>
          </div>
          <small className="dim">
            Empiezas con 25.000 €, una tienda pequeña, 3 empleados y stock
            inicial.
          </small>
        </Card>

        {saves.length > 0 && (
          <Card title="Continuar partida">
            {error && (
              <div role="alert" className="menu-alert">
                <ErrorBox message={error} />
              </div>
            )}
            {saves.map((s) => (
              <div key={s.id} className="save-row">
                <div className="save-info">
                  <strong>{s.name}</strong>
                  <div className="dim save-meta">
                    <span>
                      Día {s.day + 1}, nivel {s.level}
                    </span>
                    <span>{money(s.balanceCents)}</span>
                    <span>
                      {new Date(s.savedAt).toLocaleString("es-ES")} (v
                      {s.saveVersion ?? 1})
                    </span>
                  </div>
                </div>
                <div className="save-actions">
                  <button
                    className="small primary"
                    onClick={() => setError(loadGame(s.id))}
                    aria-label={`Cargar ${s.name}`}
                  >
                    Cargar
                  </button>
                  <button
                    className="small danger"
                    aria-label={`Borrar ${s.name}`}
                    onClick={() => {
                      deleteGame(s.id);
                      setError(null);
                      forceRefresh((n) => n + 1);
                    }}
                  >
                    Borrar
                  </button>
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}
