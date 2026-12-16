// Panel del mes (liquidación) de los pisos de habitaciones. Por cada piso:
//   resultado = cobrado − pago al propietario − suministros − otros gastos
// El pago al propietario sale del acuerdo guardado en la ficha del piso.

import { monthOf, r2, todayISO } from "./format";
import type { DB, Property, Room } from "./types";

export type TipoAcuerdo = "comision" | "renta_garantizada" | "sin_acuerdo";
export type Acuerdo = { tipo: TipoAcuerdo; label: string };

/** Acuerdo con el propietario, derivado del modelo de negocio del piso. */
export function acuerdoPiso(p: Property): Acuerdo {
  if (p.business_model === "gestion" && p.agency_pct > 0) return { tipo: "comision", label: `Comisión ${Math.round(p.agency_pct * 100)} %` };
  if (p.business_model === "subarriendo") return { tipo: "renta_garantizada", label: "Renta al propietario" };
  return { tipo: "sin_acuerdo", label: "Sin acuerdo" };
}

export type FilaLiquidacion = { room: Room; importe: number; salida: string | null; cobrado: boolean; facturado: boolean };
export type Liquidacion = {
  p: Property;
  acuerdo: Acuerdo;
  filas: FilaLiquidacion[];
  cobrado: number;
  pagoPropietario: number;
  suministros: number;
  costesFijos: number;
  otrosGastos: number;
  resultado: number;
};

/** Liquidación de un piso de habitaciones en un mes (día 1). */
export function liquidacionPiso(p: Property, db: DB, mes: string): Liquidacion {
  const rooms = db.rooms.filter((r) => r.property_id === p.id && r.status !== "libre").sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
  const filas: FilaLiquidacion[] = rooms.map((room) => ({
    room,
    importe: room.rent,
    salida: room.end_date,
    cobrado: room.rent_paid.includes(mes),
    facturado: room.rent_invoiced.includes(mes),
  }));

  const cobrado = r2(rooms.filter((r) => r.status === "alquilada" && r.rent_paid.includes(mes)).reduce((a, r) => a + r.rent, 0));
  const mc = db.monthly_costs.find((c) => c.property_id === p.id && c.month === mes);
  const suministros = mc ? r2(mc.electricity + mc.water + mc.internet) : 0;
  const acuerdo = acuerdoPiso(p);
  const pagoPropietario =
    acuerdo.tipo === "comision" ? r2(cobrado * (1 - p.agency_pct))
    : acuerdo.tipo === "renta_garantizada" ? r2(mc?.rent ?? 0)
    : 0;
  const costesFijos = r2((p.ibi ?? 0) + (p.comunidad ?? 0) + (p.seguro ?? 0));
  const otrosGastos = r2(
    db.transactions.filter((t) => t.property_id === p.id && t.kind === "gasto" && monthOf(t.date) === mes).reduce((a, t) => a + t.amount, 0),
  );
  const resultado = r2(cobrado - pagoPropietario - suministros - costesFijos - otrosGastos);
  return { p, acuerdo, filas, cobrado, pagoPropietario, suministros, costesFijos, otrosGastos, resultado };
}

/** Liquidaciones de todos los pisos de habitaciones en el mes. */
export function liquidacionesMes(db: DB, mes: string): Liquidacion[] {
  return db.properties
    .filter((p) => p.category === "habitaciones")
    .map((p) => liquidacionPiso(p, db, mes))
    .sort((a, b) => a.p.name.localeCompare(b.p.name, "es"));
}

export function resumenLiquidaciones(ls: Liquidacion[]) {
  const suma = (f: (l: Liquidacion) => number) => r2(ls.reduce((a, l) => a + f(l), 0));
  return {
    cobrado: suma((l) => l.cobrado),
    pagoPropietario: suma((l) => l.pagoPropietario),
    gastos: suma((l) => l.suministros + l.costesFijos + l.otrosGastos),
    resultado: suma((l) => l.resultado),
  };
}

// ---------------------------------------------------------------------
// Vacacional (turístico): ingresos del mes a partir de las reservas.
// ---------------------------------------------------------------------
export function vacacionalMes(db: DB, mes: string) {
  const pisos = db.properties.filter((p) => p.category === "turistico");
  return pisos
    .map((p) => {
      const bs = db.bookings.filter((b) => b.property_id === p.id && b.month === mes);
      return {
        p,
        reservas: bs.length,
        ingresos: r2(bs.reduce((a, b) => a + b.price, 0)),
        comision: r2(bs.reduce((a, b) => a + b.platform_fee, 0)),
        beneficio: r2(bs.reduce((a, b) => a + b.net_profit, 0)),
      };
    })
    .filter((x) => x.reservas > 0 || db.properties.length);
}

export const mesActual = () => monthOf(todayISO());
