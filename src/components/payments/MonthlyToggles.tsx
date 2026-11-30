"use client";

import { MESES, MESES_CORTOS, monthISO, todayISO } from "@/lib/format";
import { cx } from "../ui";

/**
 * Rejilla de 12 meses de un año. Cada mes es un botón que se puede marcar
 * (verde = pagado). Los meses futuros se ven atenuados pero se pueden marcar.
 * Se usa para los pagos de renta de una habitación y para la comisión de un piso.
 */
export function MonthlyToggles({ year, marked, onToggle }: { year: number; marked: string[]; onToggle: (month: string) => void }) {
  const set = new Set(marked);
  const hoy = todayISO();
  return (
    <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
      {MESES_CORTOS.map((corto, i) => {
        const month = monthISO(year, i);
        const on = set.has(month);
        const futuro = month.slice(0, 7) > hoy.slice(0, 7);
        return (
          <button
            key={corto}
            type="button"
            onClick={() => onToggle(month)}
            aria-pressed={on}
            title={`${MESES[i]} ${year} · ${on ? "pagado (pulsa para desmarcar)" : "sin pagar (pulsa para marcar)"}`}
            className={cx(
              "h-9 rounded-lg border text-xs font-medium capitalize transition",
              on
                ? "border-transparent bg-[#DCFCE7] text-[#15803D] hover:brightness-95"
                : "border-line text-ink-2 hover:border-blue-brand/40",
              futuro && !on && "opacity-45",
            )}
          >
            {corto}
          </button>
        );
      })}
    </div>
  );
}
