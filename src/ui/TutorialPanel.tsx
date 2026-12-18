import { useEffect, useState } from "react";
import type { ScreenId } from "../state/gameStore";
import type { GameState } from "../domain/state";
import {
  TUTORIAL_STEPS,
  isStepDone,
  loadProgress,
  saveProgress,
  type TutorialProgress,
} from "../domain/tutorial";
import "./tutorial.css";

export interface TutorialPanelProps {
  state: GameState;
  saveId: string;
  onNavigate?: (screen: ScreenId) => void;
}

/** Objetivo actual, arriba al centro de la vista (como «Mine one Bitcoin» del Crypto Miner). */
export function TutorialPanel({ state, saveId, onNavigate }: TutorialPanelProps) {
  const [progress, setProgress] = useState<TutorialProgress>(() => loadProgress(saveId));
  useEffect(() => setProgress(loadProgress(saveId)), [saveId]);

  if (progress.dismissed) return null;
  const update = (patch: Partial<TutorialProgress>) => {
    const next = { ...progress, ...patch };
    setProgress(next);
    saveProgress(saveId, next);
  };

  const done = TUTORIAL_STEPS.map((s) => isStepDone(s.id, state, progress.acked));
  const count = done.filter(Boolean).length;
  const idx = done.indexOf(false);
  const step = TUTORIAL_STEPS[idx];

  return (
    <section className="goal" aria-label="Guía de inicio">
      {step ? (
        <>
          <div className="goal__title">{step.title}</div>
          <div className="goal__hint">{step.hint}</div>
          <div className="goal__row">
            <span className="goal__count">
              Paso {count + 1} de {TUTORIAL_STEPS.length}
            </span>
            {step.manual && isStepDone("day", state, []) && (
              <button type="button" onClick={() => update({ acked: [...progress.acked, step.id] })}>
                Marcar leído
              </button>
            )}
            {onNavigate && (
              <button type="button" onClick={() => onNavigate(step.target)}>
                Ir
              </button>
            )}
            <button type="button" onClick={() => update({ dismissed: true })}>
              Ocultar
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="goal__title">Listo: ya dominas lo básico</div>
          <div className="goal__row">
            <button type="button" onClick={() => update({ dismissed: true })}>
              Ocultar
            </button>
          </div>
        </>
      )}
    </section>
  );
}
