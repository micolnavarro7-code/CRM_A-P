// Lógica del tablero de incidencias (mantenimiento). Funciones puras: la
// pantalla solo agrupa en columnas y pinta.

import { nights, todayISO } from "./format";
import type { DB, Ticket, TicketStatus } from "./types";

/** Una incidencia sin resolver está «parada» si lleva abierta más de estos días. */
export const PARADA_DIAS = 5;
/** Las resueltas se ocultan en el histórico pasados estos días desde el cierre. */
export const HISTORICO_DIAS = 30;

/** Días que lleva abierta (hasta el cierre si ya está resuelta). */
export const diasAbierta = (t: Ticket, today = todayISO()) => nights(t.opened_at, t.closed_at ?? today);

/** Sin resolver y pasada de 5 días. */
export const estaParada = (t: Ticket, today = todayISO()) => t.status !== "resuelta" && diasAbierta(t, today) > PARADA_DIAS;

/** Resuelta hace más de 30 días: va al histórico (oculta por defecto). */
export const enHistorico = (t: Ticket, today = todayISO()) => t.status === "resuelta" && !!t.closed_at && nights(t.closed_at, today) > HISTORICO_DIAS;

export type FiltroInc = { piso: string; responsable: string; categoria: string };

/** Incidencias que cumplen los filtros; oculta el histórico salvo que se pida. */
export function incidenciasVisibles(db: DB, f: FiltroInc, verHistorico: boolean, today = todayISO()): Ticket[] {
  return db.maintenance_tickets
    .filter((t) =>
      (verHistorico || !enHistorico(t, today)) &&
      (!f.piso || t.property_id === f.piso) &&
      (!f.responsable || t.assignee === f.responsable) &&
      (!f.categoria || t.category === f.categoria),
    )
    .sort((a, b) => b.opened_at.localeCompare(a.opened_at));
}

/** Agrupa por estado (columnas del kanban). */
export function porColumna(tickets: Ticket[]): Record<TicketStatus, Ticket[]> {
  const cols: Record<TicketStatus, Ticket[]> = { abierta: [], comunicada: [], en_curso: [], resuelta: [] };
  for (const t of tickets) cols[t.status].push(t);
  return cols;
}

export function contadorInc(tickets: Ticket[], today = todayISO()) {
  return {
    sinResolver: tickets.filter((t) => t.status !== "resuelta").length,
    paradas: tickets.filter((t) => estaParada(t, today)).length,
  };
}

/**
 * Qué poner en closed_at al mover de columna: se sella al pasar a «resuelta» y
 * se limpia al sacarla de ahí. Devuelve el parche para update().
 */
export function parcheEstado(status: TicketStatus, today = todayISO()): Pick<Ticket, "status" | "closed_at"> {
  return { status, closed_at: status === "resuelta" ? today : null };
}
