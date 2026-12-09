// Lógica de negocio. Mismas fórmulas que la vista v_resumen_mensual del esquema SQL.

import { MESES, mesSiguiente, month0Of, monthISO, monthOf, nights, r2, yearOf } from "./format";
import type { Booking, CanalSimple, Channel, DB, DesgloseCanal, MonthlyCost, Property, TxKind, TxStatus } from "./types";

export const IVA = 0.21;

export type FilaResumen = {
  mes: number; // 0 = enero
  reservas: number; // ver contarReservas
  sinDesglose: number; // resúmenes sin «Nº de reservas»
  total: number;
  comision: number;
  limpieza: number;
  beneficio: number;
  // Gestión
  parteAgencia: number; // = FACT C/I
  factSI: number;
  pagoPropietario: number;
  // Subarriendo
  alquiler: number;
  luz: number;
  agua: number;
  internet: number;
  balance: number;
  pct: number | null; // balance / beneficio; null si beneficio = 0
};

/** Beneficio neto por defecto de una reserva. */
export const beneficioReserva = (b: Pick<Booking, "payout" | "cleaning">) => r2(b.payout - b.cleaning);

/** Canales entre los que se reparte un resumen «Mixto». */
export const CANALES: CanalSimple[] = ["booking", "airbnb", "propia"];
const CANAL_LABEL: Record<Channel, string> = { booking: "Booking", airbnb: "Airbnb", propia: "Propia", mixto: "Mixto" };

export const desgloseVacio = (): DesgloseCanal =>
  Object.fromEntries(CANALES.map((c) => [c, { price: 0, platform_fee: 0, payout: 0 }])) as DesgloseCanal;

/** Totales de la fila de un resumen «Mixto»: la suma del desglose. */
export function totalesDesglose(d: DesgloseCanal) {
  const s = (k: "price" | "platform_fee" | "payout") => r2(CANALES.reduce((a, c) => a + d[c][k], 0));
  return { price: s("price"), platform_fee: s("platform_fee"), payout: s("payout") };
}

/** Días del mes de una fecha ISO. */
export const diasDelMes = (iso: string) => new Date(yearOf(iso), month0Of(iso) + 1, 0).getDate();

/**
 * Reservas que representan unos registros: cada «Reserva» cuenta 1 y cada resumen
 * mensual su «Nº de reservas». Un resumen sin ese dato no suma (no cuenta como 1):
 * `sinDesglose` dice cuántos hay, para avisar.
 */
export function contarReservas(bs: Booking[]) {
  let reservas = 0;
  let sinDesglose = 0;
  for (const b of bs) {
    if (b.kind === "reserva") reservas++;
    else if (b.bookings_count != null) reservas += b.bookings_count;
    else sinDesglose++;
  }
  return { reservas, sinDesglose };
}

/** Resumen de 12 meses para una propiedad y año. */
export function resumenAnual(p: Property, bookings: Booking[], costs: MonthlyCost[], year: number): FilaResumen[] {
  const bs = bookings.filter((b) => b.property_id === p.id && yearOf(b.month) === year);
  const cs = costs.filter((c) => c.property_id === p.id && yearOf(c.month) === year);
  return MESES.map((_, mes) => {
    const key = monthISO(year, mes);
    const delMes = bs.filter((b) => b.month === key);
    const c = cs.find((x) => x.month === key);
    const sum = (k: "price" | "platform_fee" | "cleaning" | "net_profit") => r2(delMes.reduce((a, b) => a + b[k], 0));
    const total = sum("price");
    const comision = sum("platform_fee");
    const limpieza = sum("cleaning");
    const beneficio = sum("net_profit");
    const parteAgencia = p.business_model === "gestion" ? r2(beneficio * p.agency_pct) : 0;
    const alquiler = c?.rent ?? 0;
    const luz = c?.electricity ?? 0;
    const agua = c?.water ?? 0;
    const internet = c?.internet ?? 0;
    const balance = r2(beneficio - alquiler - luz - agua - internet);
    return {
      mes,
      ...contarReservas(delMes),
      total,
      comision,
      limpieza,
      beneficio,
      parteAgencia,
      factSI: r2(parteAgencia / (1 + IVA)),
      pagoPropietario: p.business_model === "gestion" ? r2(beneficio - parteAgencia + (p.cleaning_by_owner ? limpieza : 0)) : alquiler,
      alquiler,
      luz,
      agua,
      internet,
      balance,
      pct: beneficio ? balance / beneficio : null,
    };
  });
}

type NumKeys = { [K in keyof FilaResumen]: FilaResumen[K] extends number ? K : never }[keyof FilaResumen];

/** Fila TOTAL: suma real de los 12 meses; el % se recalcula sobre los totales. */
export function totalAnual(rows: FilaResumen[]): Omit<FilaResumen, "mes"> {
  const s = (k: NumKeys) => r2(rows.reduce((a, r) => a + (r[k] as number), 0));
  const beneficio = s("beneficio");
  const balance = s("balance");
  return {
    reservas: s("reservas"),
    sinDesglose: s("sinDesglose"),
    total: s("total"),
    comision: s("comision"),
    limpieza: s("limpieza"),
    beneficio,
    parteAgencia: s("parteAgencia"),
    factSI: s("factSI"),
    pagoPropietario: s("pagoPropietario"),
    alquiler: s("alquiler"),
    luz: s("luz"),
    agua: s("agua"),
    internet: s("internet"),
    balance,
    pct: beneficio ? balance / beneficio : null,
  };
}

/** Margen que se queda la agencia en un mes, según el modelo. */
export const margenAgencia = (p: Property, f: FilaResumen) =>
  p.business_model === "gestion" ? f.parteAgencia : f.balance;

/** Periodo [inicio, fin) de un registro: sus fechas o, en un resumen sin ellas, su mes. */
export function periodo(b: Booking): [string, string] {
  return b.check_in && b.check_out ? [b.check_in, b.check_out] : [b.month, mesSiguiente(b.month)];
}

const DIA = 86_400_000;
/** Llama a fn con cada día de [s, e) que cae dentro de [from, to). */
function cadaDia([s, e]: [string, string], from: string, to: string, fn: (dia: string) => void) {
  const end = Date.parse(e < to ? e : to);
  for (let t = Date.parse(s > from ? s : from); t < end; t += DIA) fn(new Date(t).toISOString().slice(0, 10));
}

export type Ocupacion = {
  /** 0..1; null si ningún día del rango tiene datos. */
  valor: number | null;
  /** Meses (día 1) que no cuentan porque su resumen no trae «Noches ocupadas». */
  excluidos: string[];
};

/**
 * Ocupación de una propiedad en [from, to): noches de las reservas (recortadas al
 * rango) más las «Noches ocupadas» de los resúmenes. Un resumen sin ese dato saca
 * su periodo del cálculo, en vez de contarlo como lleno o vacío.
 */
export function ocupacion(propertyId: string, bookings: Booking[], from: string, to: string): Ocupacion {
  const bs = bookings.filter((b) => b.property_id === propertyId);
  const fuera = new Set<string>();
  for (const b of bs) if (b.kind === "resumen" && b.nights_occupied == null) cadaDia(periodo(b), from, to, (d) => fuera.add(d));
  let noches = 0;
  for (const b of bs) {
    if (b.kind === "reserva") {
      if (b.check_in && b.check_out) cadaDia([b.check_in, b.check_out], from, to, (d) => { if (!fuera.has(d)) noches++; });
    } else if (b.nights_occupied != null) {
      // Si el rango coge solo parte del periodo del resumen, sus noches se prorratean.
      const p = periodo(b);
      let dentro = 0;
      cadaDia(p, from, to, (d) => { if (!fuera.has(d)) dentro++; });
      const dias = nights(p[0], p[1]);
      if (dias > 0) noches += (b.nights_occupied * dentro) / dias;
    }
  }
  const cuentan = nights(from, to) - fuera.size;
  return { valor: cuentan > 0 ? noches / cuentan : null, excluidos: [...new Set([...fuera].map(monthOf))].sort() };
}

type Importes = { price: number; platform_fee: number; payout: number };

/**
 * Importes por canal. Los resúmenes «Mixto» con desglose se reparten entre Booking,
 * Airbnb y Propia; los que no lo tienen quedan en «mixto» (sin desglose).
 */
export function porCanal(bs: Booking[]): Record<Channel, Importes> {
  const out = Object.fromEntries((Object.keys(CANAL_LABEL) as Channel[]).map((c) => [c, { price: 0, platform_fee: 0, payout: 0 }])) as Record<Channel, Importes>;
  const sumar = (c: Channel, x: Importes) => {
    out[c].price = r2(out[c].price + x.price);
    out[c].platform_fee = r2(out[c].platform_fee + x.platform_fee);
    out[c].payout = r2(out[c].payout + x.payout);
  };
  for (const b of bs) {
    if (b.channel === "mixto" && b.channel_split) for (const c of CANALES) sumar(c, b.channel_split[c]);
    else sumar(b.channel, b);
  }
  return out;
}


// ---------------------------------------------------------------------
// Libro de movimientos (P&L) desde el punto de vista de la agencia.
//   Ingresos: precio de cada reserva + ingresos manuales.
//   Gastos:   comisión plataforma, limpieza (si no la cobra el propietario),
//             liquidación al propietario (gestión), alquiler y suministros
//             (subarriendo), gastos manuales y de mantenimiento.
//   Resultado = parte agencia (gestión) o balance (subarriendo) − gastos propios.
// ---------------------------------------------------------------------
export type Movimiento = {
  id: string;
  date: string;
  property_id: string | null;
  kind: TxKind;
  category: string;
  concept: string;
  amount: number;
  status: TxStatus;
  origen: "reserva" | "resumen" | "manual" | "mantenimiento" | "banco" | "importado";
  contact_id: string | null;
};

export function movimientos(db: DB, year: number): Movimiento[] {
  const out: Movimiento[] = [];
  const props = new Map(db.properties.map((p) => [p.id, p]));

  for (const b of db.bookings) {
    if (yearOf(b.month) !== year) continue;
    const p = props.get(b.property_id);
    if (!p) continue;
    const status: TxStatus = b.invoiced ? "conciliado" : "pendiente";
    const base = { property_id: b.property_id, status, contact_id: b.guest_id, date: b.check_in ?? b.month };
    const que = b.kind === "resumen" ? `Resumen ${MESES[month0Of(b.month)].toLowerCase()}` : "Reserva";
    // Un resumen «Mixto» con desglose da un ingreso y una comisión por canal.
    const partes: [Channel, Importes, string][] =
      b.channel === "mixto" && b.channel_split
        ? CANALES.filter((c) => b.channel_split![c].price || b.channel_split![c].platform_fee).map((c) => [c, b.channel_split![c], `:${c}`])
        : [[b.channel, b, ""]];
    for (const [c, x, sufijo] of partes) {
      const canal = CANAL_LABEL[c];
      out.push({ ...base, id: `${b.id}:i${sufijo}`, kind: "ingreso", category: "Reservas", concept: `${que} ${canal} ${b.booking_ref ?? ""}`.trim(), amount: x.price, origen: "reserva" });
      if (x.platform_fee) out.push({ ...base, id: `${b.id}:c${sufijo}`, kind: "gasto", category: "Comisión plataforma", concept: `Comisión ${canal}`, amount: x.platform_fee, origen: "reserva" });
    }
    if (b.cleaning && !(p.business_model === "gestion" && p.cleaning_by_owner))
      out.push({ ...base, id: `${b.id}:l`, kind: "gasto", category: "Limpieza", concept: "Limpieza salida", amount: b.cleaning, origen: "reserva" });
  }

  for (const p of db.properties) {
    const rows = resumenAnual(p, db.bookings, db.monthly_costs, year);
    for (const f of rows) {
      const date = monthISO(year, f.mes);
      const base = { property_id: p.id, status: "conciliado" as TxStatus, contact_id: p.owner_id, origen: "resumen" as const, kind: "gasto" as TxKind, date };
      if (p.business_model === "gestion" && f.pagoPropietario)
        out.push({ ...base, id: `${p.id}:${date}:prop`, category: "Liquidación propietario", concept: `Liquidación ${MESES[f.mes].toLowerCase()}`, amount: f.pagoPropietario });
      if (p.business_model === "subarriendo") {
        const g: [string, number][] = [["Alquiler", f.alquiler], ["Luz", f.luz], ["Agua", f.agua], ["Internet", f.internet]];
        for (const [cat, v] of g)
          if (v) out.push({ ...base, id: `${p.id}:${date}:${cat}`, category: cat, concept: `${cat} ${MESES[f.mes].toLowerCase()}`, amount: v });
      }
    }
  }

  for (const t of db.transactions) {
    if (yearOf(t.date) !== year) continue;
    out.push({ id: t.id, date: t.date, property_id: t.property_id, kind: t.kind, category: t.category, concept: t.concept, amount: t.amount, status: t.status, origen: t.source, contact_id: t.contact_id });
  }

  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** Suma de movimientos por tipo. */
export function sumaMov(ms: Movimiento[], kind: TxKind) {
  return r2(ms.filter((m) => m.kind === kind).reduce((a, m) => a + m.amount, 0));
}

