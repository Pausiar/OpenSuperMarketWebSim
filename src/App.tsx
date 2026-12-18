import React, { useCallback, useEffect, useRef, useState } from "react";
import { formatClock, formatDate, SPEEDS, type Speed } from "./core/time";
import { useGameStore, type ScreenId } from "./state/gameStore";
import { GameOverModal } from "./ui/GameOverModal";
import { MainMenu } from "./ui/MainMenu";
import { ToastStack, type ToastItem } from "./ui/components";
import { money } from "./ui/format";
import {
  FastForwardIcon,
  Icon,
  PauseIcon,
  ScreenIcons,
} from "./ui/icons";
import "./ui/shell.css";
import { TutorialPanel } from "./ui/TutorialPanel";
import { Window } from "./ui/Window";
import { IsoView } from "./ui/storeview/IsoView";
import { stockOf } from "./domain/inventory";
import { isCustomerHour } from "./core/time";
import { DashboardScreen } from "./ui/screens/DashboardScreen";
import { EmployeesScreen } from "./ui/screens/EmployeesScreen";
import { FinanceScreen } from "./ui/screens/FinanceScreen";
import { InventoryScreen } from "./ui/screens/InventoryScreen";
import { ProductsScreen } from "./ui/screens/ProductsScreen";
import { ReportsScreen } from "./ui/screens/ReportsScreen";
import { ScheduleScreen } from "./ui/screens/ScheduleScreen";
import { SettingsScreen } from "./ui/screens/SettingsScreen";
import { StoreScreen } from "./ui/screens/StoreScreen";
import { SuppliersScreen } from "./ui/screens/SuppliersScreen";

const NAV: { id: ScreenId; label: string }[] = [
  { id: "dashboard", label: "Panel" },
  { id: "finance", label: "Finanzas" },
  { id: "products", label: "Productos" },
  { id: "inventory", label: "Inventario" },
  { id: "suppliers", label: "Proveedores" },
  { id: "employees", label: "Empleados" },
  { id: "schedule", label: "Horarios" },
  { id: "store", label: "Tienda" },
  { id: "reports", label: "Informes" },
  { id: "settings", label: "Ajustes" },
];

const SCREENS: Record<ScreenId, () => React.JSX.Element> = {
  dashboard: DashboardScreen,
  finance: FinanceScreen,
  products: ProductsScreen,
  inventory: InventoryScreen,
  suppliers: SuppliersScreen,
  employees: EmployeesScreen,
  schedule: ScheduleScreen,
  store: StoreScreen,
  reports: ReportsScreen,
  settings: SettingsScreen,
};

function SpeedLabel({ speed }: { speed: Speed }) {
  if (speed === 0) return <PauseIcon size={16} />;
  return (
    <>
      {speed === 10 ? <FastForwardIcon size={14} /> : null}
      <span>{speed}x</span>
    </>
  );
}
const SPEED_NAME: Record<Speed, string> = {
  0: "Pausar",
  1: "Velocidad 1x",
  2: "Velocidad 2x",
  5: "Velocidad 5x",
  10: "Velocidad 10x",
};

const MAX_TOASTS = 3;

export default function App() {
  const engine = useGameStore((s) => s.engine);
  const tick = useGameStore((s) => s.tick);

  // Driver único del reloj de simulación.
  useEffect(() => {
    if (!engine) return;
    let last = performance.now();
    const interval = setInterval(() => {
      const now = performance.now();
      tick(now - last);
      last = now;
    }, 250);
    return () => clearInterval(interval);
  }, [engine, tick]);

  if (!engine) return <MainMenu />;
  // La key reinicia avisos y pantalla al cambiar de partida sin pasar por el menú.
  return (
    <GameShell key={`${engine.state.seed}:${engine.state.meta.createdAt}`} />
  );
}

function SaveIcon() {
  return (
    <Icon size={22}>
      <path d="M5 3h12l3 3v15H5z" />
      <path d="M8 3v6h8V3" />
      <rect x="8" y="13" width="8" height="8" />
    </Icon>
  );
}
function ExitIcon() {
  return (
    <Icon size={22}>
      <path d="M10 4H5v16h5" />
      <path d="M10 12h10" />
      <path d="M16 8l4 4-4 4" />
    </Icon>
  );
}

function Facility(props: {
  tone: "green" | "red" | "grey" | "blue";
  title: string;
  lines: string[];
  onClick: () => void;
}) {
  return (
    <button type="button" className={`fac fac--${props.tone}`} onClick={props.onClick}>
      <strong>{props.title}</strong>
      {props.lines.map((l) => (
        <span key={l}>{l}</span>
      ))}
    </button>
  );
}

function GameShell() {
  const engine = useGameStore((s) => s.engine)!;
  const revision = useGameStore((s) => s.revision);
  const saveId = useGameStore((s) => s.saveId);
  const screen = useGameStore((s) => s.screen);
  const setScreen = useGameStore((s) => s.setScreen);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const newGame = useGameStore((s) => s.newGame);
  const quitToMenu = useGameStore((s) => s.quitToMenu);
  const saveNow = useGameStore((s) => s.saveNow);

  const state = engine.state;
  const Screen = screen ? SCREENS[screen] : null;
  const gameOver = state.flags.gameOver === true;
  const today = state.stats.today;
  const hour = Math.floor(state.clock.timeMin / 60) % 24;
  const openNow = isCustomerHour(hour) && !state.flags.blackout;
  const units = Object.keys(state.products).reduce((n, id) => n + stockOf(state, id), 0);
  const inTransit = state.orders.filter((o) => o.status === "inTransit").length;
  const dueBills = state.bills.filter((b) => b.status !== "paid").length;
  const broken = state.store.equipment.filter((e) => e.broken).length;

  // Avisos: solo las notificaciones nuevas desde la última revisión; las previas a montar no se muestran.
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seenRef = useRef<string | null>(state.notifications.at(-1)?.id ?? null);
  useEffect(() => {
    const all = engine.state.notifications;
    const last = all.at(-1);
    if (!last || last.id === seenRef.current) return;
    const seenIdx =
      seenRef.current === null ? -1 : all.findIndex((n) => n.id === seenRef.current);
    const fresh = seenIdx >= 0 ? all.slice(seenIdx + 1) : all.slice(-MAX_TOASTS);
    seenRef.current = last.id;
    setToasts((prev) =>
      [
        ...prev,
        ...fresh.map((n) => ({ id: n.id, severity: n.severity, message: n.message })),
      ].slice(-MAX_TOASTS),
    );
  }, [engine, revision]);
  const dismissToast = useCallback(
    (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id)),
    [],
  );

  return (
    <div className="game">
      <a className="skip-link" href="#main">
        Saltar al contenido
      </a>
      <div className="game__main" id="main">
        <IsoView />
        <div className="hud-money">
          <span className={state.ledger.balanceCents < 0 ? "negative" : ""}>
            {money(state.ledger.balanceCents)}
          </span>
          <div className="hud-stats">
            <span>
              <small>VENTAS</small>
              {money(today.revenueCents)}
            </span>
            <span>
              <small>CLIENTES</small>
              {today.served}
            </span>
            <span>
              <small>REPUT.</small>
              {Math.round(state.store.reputation)}
            </span>
            <span>
              <small>SATISF.</small>
              {Math.round(state.store.satisfaction)}
            </span>
          </div>
        </div>
        {saveId && !gameOver && (
          <TutorialPanel state={state} saveId={saveId} onNavigate={setScreen} />
        )}
        {screen && Screen && (
          <Window
            title={NAV.find((n) => n.id === screen)?.label ?? ""}
            onClose={() => setScreen(null)}
          >
            <Screen />
          </Window>
        )}
        <ToastStack items={toasts} onDismiss={dismissToast} />
      </div>
      <aside className="side" aria-label="Menú del juego">
        <div className="logo" aria-label={state.meta.gameName}>
          <span className="logo__a">SUPERMARKET</span>
          <span className="logo__b">TYCOON</span>
          <small>{state.meta.gameName}</small>
        </div>
        <nav className="tools" aria-label="Secciones">
          {NAV.map((item) => {
            const NavIcon = ScreenIcons[item.id];
            return (
              <button
                key={item.id}
                type="button"
                className="tool"
                title={item.label}
                aria-label={item.label}
                aria-pressed={screen === item.id}
                onClick={() => setScreen(screen === item.id ? null : item.id)}
              >
                <NavIcon size={24} />
              </button>
            );
          })}
          <button type="button" className="tool" title="Guardar partida" aria-label="Guardar partida" onClick={saveNow}>
            <SaveIcon />
          </button>
          <button type="button" className="tool" title="Salir al menú" aria-label="Salir al menú" onClick={quitToMenu}>
            <ExitIcon />
          </button>
        </nav>
        <div className="clockbox">
          <span className="clockbox__date">{formatDate(state.clock.timeMin)}</span>
          <span className="clockbox__time">{formatClock(state.clock.timeMin)}</span>
        </div>
        <div className="speed" role="group" aria-label="Velocidad de simulación">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-label={SPEED_NAME[s]}
              aria-pressed={state.clock.speed === s}
              title={SPEED_NAME[s]}
              onClick={() => setSpeed(s)}
            >
              <SpeedLabel speed={s} />
            </button>
          ))}
        </div>
        <h2 className="side__h">Instalaciones</h2>
        <div className="facs">
          <Facility
            tone={state.flags.blackout ? "red" : openNow ? "green" : "grey"}
            title="Tienda"
            lines={[
              `${state.employees.length} empleados`,
              `${state.store.equipment.length} equipos${broken ? ` · ${broken} averiados` : ""}`,
              state.flags.blackout ? "sin luz" : openNow ? "abierta" : "cerrada",
            ]}
            onClick={() => setScreen("store")}
          />
          <Facility
            tone={units === 0 ? "red" : "green"}
            title="Almacén"
            lines={[`${units} uds en stock`, `${inTransit} pedidos en camino`]}
            onClick={() => setScreen("inventory")}
          />
          <Facility
            tone={dueBills > 0 ? "blue" : "grey"}
            title="Oficina"
            lines={[`${dueBills} facturas por pagar`, `${state.employees.length} en plantilla`]}
            onClick={() => setScreen("finance")}
          />
        </div>
      </aside>
      {gameOver && (
        <GameOverModal
          state={state}
          onNewGame={() => newGame(state.meta.gameName)}
          onMenu={quitToMenu}
        />
      )}
    </div>
  );
}
