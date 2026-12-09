// Contabilidad interna de gestión: se apoya en la tabla `transactions`
// (ampliada en la migración 0008) sin tablas nuevas salvo `partners`.
//   · kind  (ingreso|gasto)       → signo del importe
//   · status (conciliado|pendiente) → estado de conciliación con el banco
//   · scope (empresa|personal)    → un gasto personal pagado por la empresa
//     no es gasto deducible: queda como cuenta con el socio (partner_entry).

import { Banknote, Landmark, Smartphone, type LucideIcon } from "lucide-react";
import { r2 } from "./format";
import type { DB, PaymentMethod, Transaction, TxScope } from "./types";

// Categorías sugeridas para el datalist del formulario y la importación.
export const CATEGORIAS = [
  "Renta", "Comisión", "Suministros", "Limpieza", "Publicidad", "Software",
  "Seguros", "Impuestos", "Mantenimiento", "Honorarios", "Gestoría", "Bancos", "Otros",
];

export const PAGOS: { v: PaymentMethod; label: string; icon: LucideIcon; cls: string }[] = [
  { v: "banco", label: "Banco", icon: Landmark, cls: "bg-[#DBEAFE] text-[#1D4ED8]" },
  { v: "bizum", label: "Bizum", icon: Smartphone, cls: "bg-[#EDE9FE] text-[#6D28D9]" },
  { v: "efectivo", label: "Efectivo", icon: Banknote, cls: "bg-[#FEF3C7] text-[#B45309]" },
];
export const PAGO = Object.fromEntries(PAGOS.map((p) => [p.v, p])) as Record<PaymentMethod, (typeof PAGOS)[number]>;

export const SCOPES: { v: TxScope; label: string }[] = [
  { v: "empresa", label: "Empresa" },
  { v: "personal", label: "Personal (socio)" },
];

export const ENTRADAS_SOCIO = [
  { v: "anticipo", label: "Anticipo al socio" },
  { v: "retribucion", label: "Retribución del socio" },
] as const;

const sinTildes = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Importe con signo: ingresos positivos, gastos negativos. */
export const firmado = (t: Transaction) => (t.kind === "ingreso" ? t.amount : -t.amount);

/** ¿El movimiento es comisión de A&P? (categoría que empieza por «comision»). */
export const esComision = (t: Transaction) => sinTildes(t.category).startsWith("comision");

/** Trimestre (1–4) de una fecha ISO. */
export const quarterOf = (iso: string) => Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1;

export type Periodo = { year: number; month?: string; quarter?: number };

/** ¿La fecha del movimiento cae en el periodo indicado? */
export function enPeriodo(t: Transaction, p: Periodo) {
  if (Number(t.date.slice(0, 4)) !== p.year) return false;
  if (p.month && t.date.slice(0, 7) !== p.month.slice(0, 7)) return false;
  if (p.quarter && quarterOf(t.date) !== p.quarter) return false;
  return true;
}

export type FilaResumen = {
  property_id: string | null;
  ingresos: number;
  gastos: number;      // solo gastos de empresa (deducibles)
  comisionAP: number;  // ingresos de categoría comisión
  margen: number;      // ingresos − gastos de empresa
};

/**
 * Resumen por inmueble del periodo: ingresos, gastos de empresa, comisión de
 * A&P y margen. Los gastos personales (cuenta con socio) no restan aquí.
 */
export function resumenPorInmueble(db: DB, p: Periodo): { filas: FilaResumen[]; total: FilaResumen } {
  const tx = db.transactions.filter((t) => enPeriodo(t, p));
  const porId = new Map<string | null, FilaResumen>();
  const fila = (id: string | null) => {
    let f = porId.get(id);
    if (!f) porId.set(id, (f = { property_id: id, ingresos: 0, gastos: 0, comisionAP: 0, margen: 0 }));
    return f;
  };
  for (const t of tx) {
    const f = fila(t.property_id);
    if (t.kind === "ingreso") {
      f.ingresos = r2(f.ingresos + t.amount);
      if (esComision(t)) f.comisionAP = r2(f.comisionAP + t.amount);
    } else if (t.scope === "empresa") {
      f.gastos = r2(f.gastos + t.amount);
    }
  }
  const filas = [...porId.values()];
  filas.forEach((f) => (f.margen = r2(f.ingresos - f.gastos)));
  const nombre = new Map(db.properties.map((x) => [x.id, x.name]));
  filas.sort((a, b) => (nombre.get(a.property_id ?? "") ?? "zzz").localeCompare(nombre.get(b.property_id ?? "") ?? "zzz", "es"));
  const total = filas.reduce(
    (a, f) => ({ property_id: null, ingresos: r2(a.ingresos + f.ingresos), gastos: r2(a.gastos + f.gastos), comisionAP: r2(a.comisionAP + f.comisionAP), margen: r2(a.margen + f.margen) }),
    { property_id: null, ingresos: 0, gastos: 0, comisionAP: 0, margen: 0 } as FilaResumen,
  );
  return { filas, total };
}

export type CuentaSocio = { partner_id: string; anticipos: number; retribuciones: number; total: number };

/**
 * Cuentas con los socios: gastos personales que ha pagado la empresa, por socio.
 * `total` = anticipos + retribuciones (lo que la empresa ha puesto por el socio).
 */
export function cuentasSocios(db: DB, p?: Periodo): CuentaSocio[] {
  const tx = db.transactions.filter((t) => t.scope === "personal" && t.partner_id && (!p || enPeriodo(t, p)));
  const m = new Map<string, CuentaSocio>();
  for (const t of tx) {
    const id = t.partner_id!;
    let c = m.get(id);
    if (!c) m.set(id, (c = { partner_id: id, anticipos: 0, retribuciones: 0, total: 0 }));
    if (t.partner_entry === "retribucion") c.retribuciones = r2(c.retribuciones + t.amount);
    else c.anticipos = r2(c.anticipos + t.amount);
    c.total = r2(c.anticipos + c.retribuciones);
  }
  return [...m.values()];
}

export type CajaSocio = { partner_id: string; ingresos: number; gastos: number; neto: number; n: number };

/**
 * Caja por socio: neto que ha movido cada socio (todo lo que lleva asignado,
 * sea empresa o personal). Refleja las columnas por socio de la hoja de caja.
 */
export function cajaPorSocio(db: DB, p?: Periodo): CajaSocio[] {
  const tx = db.transactions.filter((t) => t.partner_id && (!p || enPeriodo(t, p)));
  const m = new Map<string, CajaSocio>();
  for (const t of tx) {
    const id = t.partner_id!;
    let c = m.get(id);
    if (!c) m.set(id, (c = { partner_id: id, ingresos: 0, gastos: 0, neto: 0, n: 0 }));
    if (t.kind === "ingreso") c.ingresos = r2(c.ingresos + t.amount);
    else c.gastos = r2(c.gastos + t.amount);
    c.neto = r2(c.ingresos - c.gastos);
    c.n++;
  }
  return [...m.values()];
}

/** Efectivo del periodo (para pasar al gestor). */
export function totalesEfectivo(db: DB, p: Periodo) {
  const tx = db.transactions.filter((t) => t.payment_method === "efectivo" && enPeriodo(t, p));
  const ingresos = r2(tx.filter((t) => t.kind === "ingreso").reduce((a, t) => a + t.amount, 0));
  const gastos = r2(tx.filter((t) => t.kind === "gasto").reduce((a, t) => a + t.amount, 0));
  return { ingresos, gastos, neto: r2(ingresos - gastos), n: tx.length };
}

/** Totales firmados del periodo: ingresos, gastos (de empresa) y margen. */
export function totales(db: DB, p: Periodo) {
  const tx = db.transactions.filter((t) => enPeriodo(t, p));
  const ingresos = r2(tx.filter((t) => t.kind === "ingreso").reduce((a, t) => a + t.amount, 0));
  const gastos = r2(tx.filter((t) => t.kind === "gasto" && t.scope === "empresa").reduce((a, t) => a + t.amount, 0));
  return { ingresos, gastos, margen: r2(ingresos - gastos) };
}

/** Serie de la factura a partir de su referencia: «GES-2026-001» → «GES». */
export function serieDe(ref: string | null | undefined): string | null {
  const m = (ref ?? "").trim().match(/^([A-Za-z]{2,})/);
  return m ? m[1].toUpperCase() : null;
}

/** Años con movimientos (para el selector), de más reciente a más antiguo. */
export function aniosConMovimientos(db: DB): number[] {
  const s = new Set(db.transactions.map((t) => Number(t.date.slice(0, 4))).filter(Boolean));
  return [...s].sort((a, b) => b - a);
}
