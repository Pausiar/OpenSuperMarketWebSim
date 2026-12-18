import { useState } from "react";
import { dayOf } from "../../core/time";
import {
  EQUIPMENT,
  EQUIPMENT_MAP,
  REPAIR_COST_FACTOR,
} from "../../domain/data/equipment";
import { levelDef, STORE_LEVELS } from "../../domain/data/levels";
import { CAMPAIGNS, CAMPAIGN_MAP } from "../../domain/data/marketing";
import { layoutEffects } from "../../domain/map";
import {
  buyEquipment,
  equipmentCount,
  repairEquipment,
  sellEquipment,
  startCampaign,
  upgradeStore,
} from "../../domain/storeOps";
import { Badge, Card, ErrorBox, Stat } from "../components";
import { money, pct } from "../format";
import { useGame } from "../useGame";

export function StoreScreen() {
  const { state, run } = useGame();
  const [error, setError] = useState<string | null>(null);
  const level = levelDef(state.store.level);
  const next =
    state.store.level < STORE_LEVELS.length
      ? STORE_LEVELS[state.store.level]
      : null;
  const today = dayOf(state.clock.timeMin);
  const effects = layoutEffects(state);

  return (
    <div className="screen">
      <h1>Tienda</h1>
      <ErrorBox message={error} />

      <div className="grid cols-2">
        <Card title={`Nivel ${state.store.level}: ${level.name}`}>
          <p className="dim">
            Tráfico base: {level.baseTraffic} clientes/hora punta. Alquiler:{" "}
            {money(level.rentCents)}/mes. Sala: {level.grid.w}×{level.grid.h}
          </p>
          {level.upgrade && next && (
            <div className="stack">
              <p>
                <strong>Siguiente: {next.name}</strong> —{" "}
                {money(level.upgrade.costCents)} y reputación ≥{" "}
                {level.upgrade.minReputation} (tienes{" "}
                {Math.round(state.store.reputation)}).
              </p>
              <p className="dim t-small">
                Desbloquea: sala {next.grid.w}×{next.grid.h}, hasta{" "}
                {next.maxEquipment.shelf} estanterías,{" "}
                {next.maxEquipment.fridge} neveras, {next.maxEquipment.freezer}{" "}
                congeladores y {next.maxEquipment.checkout} cajas. Más tráfico
                de clientes.
              </p>
              <button
                className="primary"
                disabled={
                  state.ledger.balanceCents < level.upgrade.costCents ||
                  state.store.reputation < level.upgrade.minReputation
                }
                onClick={() => setError(run(upgradeStore))}
              >
                Ampliar por {money(level.upgrade.costCents)}
              </button>
            </div>
          )}
          {!level.upgrade && <Badge tone="green">Nivel máximo alcanzado</Badge>}
        </Card>

        <Card title="Marketing">
          {state.store.campaigns
            .filter((c) => c.endsDay >= today)
            .map((c) => (
              <p key={c.id}>
                <Badge tone="blue">{CAMPAIGN_MAP[c.campaignId]?.name}</Badge>{" "}
                <span className="dim">activa hasta el día {c.endsDay + 1}</span>
              </p>
            ))}
          {CAMPAIGNS.map((c) => (
            <div key={c.id} className="list-row">
              <div>
                <strong>{c.name}</strong>
                <div className="dim t-small">
                  {money(c.costCents)} · {c.durationDays} días · +
                  {Math.round((c.trafficBoost - 1) * 100)}% clientes
                </div>
              </div>
              <button
                className="small"
                onClick={() => setError(run((ctx) => startCampaign(ctx, c.id)))}
              >
                Lanzar
              </button>
            </div>
          ))}
        </Card>
      </div>

      <Card title="Equipamiento">
        <div className="grid cols-4">
          {EQUIPMENT.map((def) => {
            const count = equipmentCount(state, def.id);
            const max = level.maxEquipment[def.id];
            return (
              <div key={def.id} className="stat">
                <div className="stat-label">{def.name}</div>
                <div className="stat-value">
                  {count} / {max}
                </div>
                <div className="stat-sub">
                  {money(def.priceCents)}
                  {def.storage ? ` · ${def.capacity} uds` : ""}
                  {def.kwhPerDay > 0 ? ` · ${def.kwhPerDay} kWh/día` : ""}
                </div>
                <button
                  className="small primary"

                  disabled={
                    count >= max || state.ledger.balanceCents < def.priceCents
                  }
                  onClick={() =>
                    setError(run((ctx) => buyEquipment(ctx, def.id)))
                  }
                >
                  Comprar
                </button>
              </div>
            );
          })}
        </div>

        <table className="table">
          <thead>
            <tr>
              <th>Unidad</th>
              <th>Tipo</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {state.store.equipment.map((eq) => {
              const def = EQUIPMENT_MAP[eq.type];
              return (
                <tr key={eq.id}>
                  <td className="dim">{eq.id}</td>
                  <td>{def.name}</td>
                  <td>
                    {eq.broken ? (
                      <Badge tone="red">AVERIADO</Badge>
                    ) : (
                      <Badge tone="green">Operativo</Badge>
                    )}
                  </td>
                  <td className="cell-actions">
                    {eq.broken && (
                      <button
                        className="small primary"
                        onClick={() =>
                          setError(run((ctx) => repairEquipment(ctx, eq.id)))
                        }
                      >
                        Reparar (
                        {money(Math.round(def.priceCents * REPAIR_COST_FACTOR))}
                        )
                      </button>
                    )}
                    <button
                      className="small danger"
                      onClick={() =>
                        setError(run((ctx) => sellEquipment(ctx, eq.id)))
                      }
                    >
                      Vender ({money(Math.round(def.priceCents * 0.4))})
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Card title="Distribución de la sala">
        <div className="grid cols-3">
          <Stat
            label="Eficiencia de reposición"
            value={pct(effects.restockFactor * 100)}
            sub="distancia del almacén a las estanterías"
            tone={effects.restockFactor < 0.95 ? "warn" : "good"}
          />
          <Stat
            label="Eficiencia de cajas"
            value={pct(effects.queueFactor * 100)}
            sub="distancia de la puerta a las cajas"
            tone={effects.queueFactor < 0.95 ? "warn" : "good"}
          />
          <Stat
            label="Circulación"
            value={pct(effects.circulationFactor * 100)}
            sub="espacio libre para los clientes"
            tone={effects.circulationFactor < 1 ? "warn" : "good"}
          />
        </div>
        <p className="dim">
          Cierra esta ventana y arrastra las piezas directamente en la sala
          (clic derecho: rotar, reparar o vender; tecla R rota). Estanterías
          cerca del almacén reponen mejor, cajas cerca de la puerta gestionan
          mejor las colas y una sala despejada mejora la satisfacción.
        </p>
      </Card>
    </div>
  );
}
