// Pendientes de cobro/pago: se apoyan en las tablas de contabilidad que ya
// existen en el esquema, sin tablas nuevas.
//   · transactions (status = "pendiente") → facturas por cobrar, gastos por
//     pagar e impuestos (el tipo se deduce de kind + category).
//   · deposits (sin returned_date)        → fianzas aún en depósito.

import { r2, todayISO } from "./format";
import type { DB, Deposit, Transaction } from "./types";

export type TipoPendiente = "factura" | "gasto" | "impuesto";

export const TIPOS: { v: TipoPendiente; label: string; corto: string; kind: Transaction["kind"]; category: string; tone: string }[] = [
  { v: "factura", label: "Factura por cobrar", corto: "Factura", kind: "ingreso", category: "Factura", tone: "text-ingreso" },
  { v: "gasto", label: "Gasto por pagar", corto: "Gasto", kind: "gasto", category: "Gasto", tone: "text-gasto" },
  { v: "impuesto", label: "Impuesto", corto: "Impuesto", kind: "gasto", category: "Impuestos", tone: "text-gasto" },
];

export const TIPO = Object.fromEntries(TIPOS.map((t) => [t.v, t])) as Record<TipoPendiente, (typeof TIPOS)[number]>;

/** Clasifica un movimiento en uno de los tres tipos de pendiente. */
export function tipoDe(t: Transaction): TipoPendiente {
  if (t.kind === "ingreso") return "factura";
  return t.category.toLowerCase().startsWith("impuesto") ? "impuesto" : "gasto";
}

/** Movimientos pendientes agrupados por tipo + fianzas aún no devueltas. */
export function pendientes(db: DB, today = todayISO()) {
  const tx = db.transactions.filter((t) => t.status === "pendiente");
  const porTipo = (v: TipoPendiente) => tx.filter((t) => tipoDe(t) === v).sort((a, b) => a.date.localeCompare(b.date));
  const fianzas = db.deposits.filter((d) => !d.returned_date).sort((a, b) => a.received_date.localeCompare(b.received_date));
  const facturas = porTipo("factura");
  const gastos = porTipo("gasto");
  const impuestos = porTipo("impuesto");
  const suma = (xs: { amount: number }[]) => r2(xs.reduce((a, x) => a + x.amount, 0));
  const vencido = (t: Transaction) => t.date < today;
  return {
    facturas,
    gastos,
    impuestos,
    fianzas,
    porCobrar: suma(facturas),
    porPagar: r2(suma(gastos) + suma(impuestos)),
    totalImpuestos: suma(impuestos),
    totalFianzas: suma(fianzas),
    /** Movimientos cuya fecha de vencimiento ya pasó. */
    vencidos: tx.filter(vencido).length,
    vencido,
  };
}

export type ResumenPendientes = ReturnType<typeof pendientes>;
export type FilaDeposito = Deposit;
