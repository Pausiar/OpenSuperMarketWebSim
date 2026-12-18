import { useEffect, useRef, useState, type ReactNode } from "react";
import { CloseIcon } from "./icons";

/** Ventana flotante arrastrable por la barra de título (estilo escritorio del juego). */
export function Window(props: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props]);

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const win = ref.current;
    const parent = win?.offsetParent as HTMLElement | null;
    if (!win || !parent) return;
    const r = win.getBoundingClientRect();
    const pr = parent.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    setPos({ x: r.left - pr.left, y: r.top - pr.top });
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const win = ref.current;
    const parent = win?.offsetParent as HTMLElement | null;
    if (!d || !win || !parent) return;
    const pr = parent.getBoundingClientRect();
    const x = Math.min(Math.max(0, e.clientX - pr.left - d.dx), pr.width - 120);
    const y = Math.min(Math.max(0, e.clientY - pr.top - d.dy), pr.height - 40);
    setPos({ x, y });
  };

  return (
    <div
      ref={ref}
      className="win"
      role="dialog"
      aria-label={props.title}
      style={pos ? { left: pos.x, top: pos.y, transform: "none" } : undefined}
    >
      <div
        className="win__bar"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={() => (drag.current = null)}
      >
        <span>{props.title}</span>
        <button
          type="button"
          className="win__close"
          aria-label="Cerrar ventana"
          onClick={props.onClose}
        >
          <CloseIcon size={14} strokeWidth={3} />
        </button>
      </div>
      <div className="win__body">{props.children}</div>
    </div>
  );
}
