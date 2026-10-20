"use client";

import { porCanal } from "@/lib/calc";
import { eur0f, eurf, pctf } from "@/lib/format";
import type { Booking, Channel } from "@/lib/types";
import { CHANNEL } from "../domain";

// Orden fijo: cada canal conserva su color aunque otro desaparezca.
const ORDEN: Channel[] = ["booking", "airbnb", "propia", "mixto"];

/** Reparto de los ingresos (precio) por canal. Los resúmenes «Mixto» con desglose se reparten entre sus canales. */
export function IngresosPorCanal({ bookings, titulo }: { bookings: Booking[]; titulo: string }) {
  const pc = porCanal(bookings);
  const total = ORDEN.reduce((a, c) => a + pc[c].price, 0);
  if (total <= 0) return null;
  const items = ORDEN.filter((c) => pc[c].price > 0).map((c) => ({
    c,
    label: c === "mixto" ? "Mixto sin desglose" : CHANNEL[c].label,
    v: pc[c].price,
    share: pc[c].price / total,
  }));

  return (
    <div className="mt-3 rounded-[var(--radius-card)] bg-card px-4 py-3 shadow-[var(--shadow-card)]">
      <p className="text-xs text-muted">{titulo}</p>
      <div className="mt-1.5 flex gap-[2px]" role="img" aria-label={items.map((i) => `${i.label}: ${pctf(i.share)}`).join(", ")}>
        {items.map((i) => (
          // La zona de ratón es más alta que la barra, para que sea fácil acertar.
          <span key={i.c} title={`${i.label}: ${eurf(i.v)} (${pctf(i.share)})`} className="group flex h-4 min-w-[3px] items-center" style={{ flex: `${i.share} 1 0` }}>
            <span className="h-2.5 w-full group-first:rounded-l-[4px] group-last:rounded-r-[4px] group-hover:opacity-80" style={{ background: CHANNEL[i.c].color }} />
          </span>
        ))}
      </div>
      <ul className="num mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-2">
        {items.map((i) => (
          <li key={i.c} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: CHANNEL[i.c].color }} />
            <span className="font-medium text-ink">{i.label}</span>
            {eur0f(i.v)} · {pctf(i.share)}
          </li>
        ))}
      </ul>
    </div>
  );
}
