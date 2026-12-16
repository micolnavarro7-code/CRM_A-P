// Lógica de las pantallas de Alquileres e Inquilinos (larga duración: pisos de
// la categoría «habitaciones»). Todo se calcula aquí con funciones puras, igual
// que el resto de cifras del CRM; las pantallas solo pintan el resultado.

import { mesSiguiente, month0Of, monthISO, monthOf, nights, r2, todayISO, yearOf } from "./format";
import { diasFinContrato, resumenHabitaciones, type ResumenHabitaciones } from "./stats";
import type { ContractStatus, DB, Property, Room } from "./types";

/** ¿El contrato cuenta como «hecho»? (firmado o con adenda). Mismo criterio que domain.contratoHecho. */
const contratoHecho = (s: ContractStatus) => s === "firmado" || s === "adenda";

/** Un contrato «sale» (termina) si vence en estos días o menos. */
export const SALIDA_DIAS = 30;
/** Una incidencia está «parada» si lleva abierta más de estos días. */
export const INCIDENCIA_DIAS = 5;

const mesAnterior = (mes: string) => (month0Of(mes) === 0 ? monthISO(yearOf(mes) - 1, 11) : monthISO(yearOf(mes), month0Of(mes) - 1));

/** Meses (día 1) de `a` a `b` inclusive (string ISO, comparables lexicográficamente). */
function mesesEntre(a: string, b: string): string[] {
  const out: string[] = [];
  for (let m = a; m <= b; m = mesSiguiente(m)) out.push(m);
  return out;
}

export type Deuda = { meses: string[]; importe: number; dias: number };

/**
 * Deuda de renta de una habitación alquilada: meses ya vencidos (de este año,
 * desde la entrada) que aún no constan como cobrados. El mes en curso no es
 * deuda todavía (está «pendiente»). `dias` = días desde el primer impago.
 */
export function deudaRoom(r: Room, today = todayISO()): Deuda {
  if (r.status !== "alquilada") return { meses: [], importe: 0, dias: 0 };
  const inicioAnio = `${yearOf(today)}-01-01`;
  const mesPrevio = mesAnterior(monthOf(today));
  const desde = [monthOf(r.start_date ?? inicioAnio), inicioAnio].sort().at(-1)!; // el más reciente
  const hasta = [mesPrevio, r.end_date ? monthOf(r.end_date) : mesPrevio].sort()[0]; // el más antiguo
  const meses = desde > hasta ? [] : mesesEntre(desde, hasta).filter((m) => !r.rent_paid.includes(m));
  return { meses, importe: r2(meses.length * r.rent), dias: meses.length ? nights(meses[0], today) : 0 };
}

// ---------------------------------------------------------------------
// Avisos de un piso (lo que hay que atender): deuda + contrato sin firmar +
// incidencia abierta más de 5 días + contrato por vencer + IPC pendiente.
// ---------------------------------------------------------------------
export type AvisoTipo = "deuda" | "sin_firmar" | "incidencia" | "vence" | "ipc";
export type Aviso = { tipo: AvisoTipo; texto: string };

/** ¿Tiene esta habitación una actualización de IPC pendiente (ya le toca)? */
export const ipcPendiente = (r: Room, today = todayISO()) => r.ipc_update && !!r.ipc_date && r.ipc_date <= today;

export function avisosPiso(p: Property, db: DB, today = todayISO()): Aviso[] {
  const rooms = db.rooms.filter((r) => r.property_id === p.id);
  const ocupadas = rooms.filter((r) => r.status !== "libre");
  const avisos: Aviso[] = [];

  const deuda = r2(rooms.reduce((a, r) => a + deudaRoom(r, today).importe, 0));
  const conDeuda = rooms.filter((r) => deudaRoom(r, today).importe > 0).length;
  if (deuda > 0) avisos.push({ tipo: "deuda", texto: `Deuda de ${conDeuda} ${conDeuda === 1 ? "inquilino" : "inquilinos"}` });

  const sinFirmar = ocupadas.filter((r) => !contratoHecho(r.contract_status)).length;
  if (sinFirmar) avisos.push({ tipo: "sin_firmar", texto: `${sinFirmar} ${sinFirmar === 1 ? "contrato sin firmar" : "contratos sin firmar"}` });

  const paradas = db.maintenance_tickets.filter((t) => t.property_id === p.id && t.status !== "resuelta" && nights(t.opened_at, today) > INCIDENCIA_DIAS).length;
  if (paradas) avisos.push({ tipo: "incidencia", texto: `${paradas} ${paradas === 1 ? "incidencia parada" : "incidencias paradas"} +${INCIDENCIA_DIAS} días` });

  const vencen = ocupadas.filter((r) => { const d = diasFinContrato(r, today); return d != null && d <= SALIDA_DIAS; }).length;
  if (vencen) avisos.push({ tipo: "vence", texto: `${vencen} ${vencen === 1 ? "contrato por vencer" : "contratos por vencer"}` });

  const ipc = ocupadas.filter((r) => ipcPendiente(r, today)).length;
  if (ipc) avisos.push({ tipo: "ipc", texto: `${ipc} ${ipc === 1 ? "actualización de IPC" : "actualizaciones de IPC"}` });

  return avisos;
}

// ---------------------------------------------------------------------
// Fila por piso de la pantalla Alquileres.
// ---------------------------------------------------------------------
export type FilaPiso = {
  p: Property;
  hab: ResumenHabitaciones;
  avisos: Aviso[];
  deuda: number;
  sinFacturar: number; // habitaciones alquiladas sin facturar el mes en curso
  salidas: number;
  sinFirmar: number;
  ipc: number;
  libres: number;
  tienePropietario: boolean; // hay pago al propietario (gestión/subarriendo con propietario)
};

const roomsDe = (db: DB, id: string) => db.rooms.filter((r) => r.property_id === id);

export function filaPiso(p: Property, db: DB, today = todayISO()): FilaPiso {
  const rooms = roomsDe(db, p.id);
  const mes = monthOf(today);
  const ocupadas = rooms.filter((r) => r.status !== "libre");
  return {
    p,
    hab: resumenHabitaciones(rooms),
    avisos: avisosPiso(p, db, today),
    deuda: r2(rooms.reduce((a, r) => a + deudaRoom(r, today).importe, 0)),
    sinFacturar: rooms.filter((r) => r.status === "alquilada" && !r.rent_invoiced.includes(mes)).length,
    salidas: ocupadas.filter((r) => { const d = diasFinContrato(r, today); return d != null && d <= SALIDA_DIAS; }).length,
    sinFirmar: ocupadas.filter((r) => !contratoHecho(r.contract_status)).length,
    ipc: ocupadas.filter((r) => ipcPendiente(r, today)).length,
    libres: rooms.filter((r) => r.status === "libre").length,
    tienePropietario: p.business_model !== "propia" && !!p.owner_id,
  };
}

/** Pisos de habitaciones con sus cifras, ordenados por nº de avisos (primero los que piden atención). */
export function filasPisos(db: DB, today = todayISO()): FilaPiso[] {
  return db.properties
    .filter((p) => p.category === "habitaciones")
    .map((p) => filaPiso(p, db, today))
    .sort((a, b) => b.avisos.length - a.avisos.length || a.p.name.localeCompare(b.p.name, "es"));
}

// Filtros rápidos de la pantalla Alquileres (cada chip, con su predicado).
export type FiltroPiso = "todos" | "avisos" | "deuda" | "pago_prop" | "sin_facturar" | "salidas" | "libres" | "sin_firmar" | "ipc";

export const FILTROS_PISO: { v: FiltroPiso; label: string; test: (f: FilaPiso) => boolean }[] = [
  { v: "todos", label: "Todos", test: () => true },
  { v: "avisos", label: "Con avisos", test: (f) => f.avisos.length > 0 },
  { v: "deuda", label: "Deuda", test: (f) => f.deuda > 0 },
  { v: "pago_prop", label: "Pago al propietario", test: (f) => f.tienePropietario },
  { v: "sin_facturar", label: "Sin facturar", test: (f) => f.sinFacturar > 0 },
  { v: "salidas", label: "Salidas", test: (f) => f.salidas > 0 },
  { v: "libres", label: "Libres", test: (f) => f.libres > 0 },
  { v: "sin_firmar", label: "Sin firmar", test: (f) => f.sinFirmar > 0 },
  { v: "ipc", label: "IPC", test: (f) => f.ipc > 0 },
];

/** KPIs de la cabecera de Alquileres; cada uno enlaza con un chip de filtro. */
export type KpiPiso = { label: string; value: string; sub: string; tone?: string; filtro: FiltroPiso };

export function kpisAlquileres(filas: FilaPiso[]): KpiPiso[] {
  const total = filas.reduce((a, f) => a + f.hab.total, 0);
  const alquiladas = filas.reduce((a, f) => a + f.hab.alquiladas, 0);
  const renta = r2(filas.reduce((a, f) => a + f.hab.renta, 0));
  const contratos = filas.reduce((a, f) => a + f.hab.alquiladas + f.hab.reservadas, 0);
  const conDeuda = filas.filter((f) => f.deuda > 0).length;
  const incidencias = filas.reduce((a, f) => a + f.avisos.filter((x) => x.tipo === "incidencia").length, 0);
  const sinFacturar = filas.reduce((a, f) => a + f.sinFacturar, 0);
  const pct = total ? `${Math.round((alquiladas / total) * 100)} %` : "—";
  return [
    { label: "En gestión", value: String(filas.length), sub: `${total} habitaciones`, filtro: "todos" },
    { label: "Ocupación", value: pct, sub: `${alquiladas}/${total} alquiladas`, tone: "text-ocupacion", filtro: "todos" },
    { label: "Renta contratada", value: eur0(renta), sub: "Al mes, lo alquilado", tone: "text-ingreso", filtro: "todos" },
    { label: "Contratos activos", value: String(contratos), sub: "Alquiladas y reservadas", filtro: "sin_firmar" },
    { label: "Con deuda", value: String(conDeuda), sub: conDeuda ? "Pisos con impagos" : "Todos al corriente", tone: conDeuda ? "text-gasto" : undefined, filtro: "deuda" },
    { label: "Incidencias", value: String(incidencias), sub: `Paradas +${INCIDENCIA_DIAS} días`, tone: incidencias ? "text-gasto" : undefined, filtro: "avisos" },
    { label: "Sin facturar", value: String(sinFacturar), sub: "Rentas del mes", tone: sinFacturar ? "text-[#B45309]" : undefined, filtro: "sin_facturar" },
  ];
}

// `eur0` local (sin importar format para no acoplar; el formato español lo da Intl).
const eur0 = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

// ---------------------------------------------------------------------
// Fila por inquilino de la pantalla Inquilinos (para un mes dado).
// ---------------------------------------------------------------------
export type FilaInquilino = {
  room: Room;
  property: Property;
  pagado: boolean; // mes seleccionado cobrado
  facturado: boolean; // mes seleccionado facturado
  deuda: Deuda; // a día de hoy (no del mes seleccionado)
  dias: number | null; // días hasta el fin de contrato
};

/** Inquilinos (habitaciones no libres de pisos de habitaciones) con su estado en `mes`. */
export function filasInquilinos(db: DB, mes: string, today = todayISO()): FilaInquilino[] {
  const pisos = new Map(db.properties.filter((p) => p.category === "habitaciones").map((p) => [p.id, p]));
  return db.rooms
    .filter((r) => r.status !== "libre" && pisos.has(r.property_id))
    .map((room) => ({
      room,
      property: pisos.get(room.property_id)!,
      pagado: room.rent_paid.includes(mes),
      facturado: room.rent_invoiced.includes(mes),
      deuda: deudaRoom(room, today),
      dias: diasFinContrato(room, today),
    }))
    .sort((a, b) => a.property.name.localeCompare(b.property.name, "es") || a.room.name.localeCompare(b.room.name, "es", { numeric: true }));
}

// Filtros de la pantalla Inquilinos.
export type FiltroInq = "todos" | "deuda" | "salidas" | "sin_firmar" | "sin_correo" | "sin_pagar" | "sin_facturar";

export const FILTROS_INQ: { v: FiltroInq; label: string; test: (f: FilaInquilino) => boolean }[] = [
  { v: "todos", label: "Todos", test: () => true },
  { v: "deuda", label: "Deuda", test: (f) => f.deuda.importe > 0 },
  { v: "salidas", label: "Salidas", test: (f) => f.dias != null && f.dias <= SALIDA_DIAS },
  { v: "sin_firmar", label: "Sin firmar", test: (f) => !contratoHecho(f.room.contract_status) },
  { v: "sin_correo", label: "Sin correo", test: (f) => !f.room.tenant_email },
  { v: "sin_pagar", label: "Sin pagar", test: (f) => f.room.status === "alquilada" && !f.pagado },
  { v: "sin_facturar", label: "Sin facturar", test: (f) => f.room.status === "alquilada" && !f.facturado },
];
