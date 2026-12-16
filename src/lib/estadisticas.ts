// Estadísticas de alquileres (pisos de habitaciones), por año.
// KPIs, serie mensual cobrado/facturado y tabla por habitación con los costes
// del piso repartidos por m² (a partes iguales si falta algún dato).

import { mesSiguiente, month0Of, monthISO, monthOf, r2, todayISO, yearOf } from "./format";
import type { DB, Property, Room } from "./types";

/** Meses del año ya transcurridos (12 si es un año pasado, 0 si es futuro). */
function mesesTranscurridos(year: number, today = todayISO()): number {
  const cy = yearOf(today);
  return year < cy ? 12 : year === cy ? month0Of(today) + 1 : 0;
}

/** Meses (día 1) del año en que la habitación estuvo ocupada, hasta hoy. */
function mesesOcupada(r: Room, year: number, today = todayISO()): string[] {
  if (r.status === "libre") return [];
  const inicio = r.start_date && yearOf(r.start_date) >= year ? monthOf(r.start_date) : `${year}-01-01`;
  const topeAnio = `${year}-12-01`;
  const hoyMes = yearOf(today) === year ? monthOf(today) : topeAnio;
  const finContrato = r.end_date ? monthOf(r.end_date) : hoyMes;
  const fin = [hoyMes, finContrato, topeAnio].sort()[0]; // el más antiguo
  if (yearOf(inicio) !== year || inicio > fin) return [];
  const out: string[] = [];
  for (let m = inicio; m <= fin; m = mesSiguiente(m)) out.push(m);
  return out;
}

export type FilaHabitacion = {
  room: Room;
  piso: string;
  renta: number;
  cobrado: number;
  impagado: number;
  costes: number;
  beneficio: number;
  ocupacion: number | null; // 0..1
};

/** Costes operativos del piso en el año: suministros registrados + fijos (IBI/comunidad/seguro) prorrateados. */
function costesPiso(p: Property, db: DB, year: number, today = todayISO()): number {
  const sum = db.monthly_costs
    .filter((c) => c.property_id === p.id && yearOf(c.month) === year)
    .reduce((a, c) => a + c.electricity + c.water + c.internet, 0);
  const fijosMes = (p.ibi ?? 0) + (p.comunidad ?? 0) + (p.seguro ?? 0);
  return r2(sum + fijosMes * mesesTranscurridos(year, today));
}

export function estadisticasAlquileres(db: DB, year: number, today = todayISO()) {
  const pisos = db.properties.filter((p) => p.category === "habitaciones");
  const idToPiso = new Map(pisos.map((p) => [p.id, p]));
  const rooms = db.rooms.filter((r) => idToPiso.has(r.property_id));
  const enAnio = (meses: string[]) => meses.filter((m) => yearOf(m) === year);

  // Reparto de costes del piso entre sus habitaciones, por m² (o a partes iguales).
  const costeRoom = new Map<string, number>();
  for (const p of pisos) {
    const rs = rooms.filter((r) => r.property_id === p.id);
    const total = costesPiso(p, db, year, today);
    const m2Total = rs.reduce((a, r) => a + (r.size_m2 ?? 0), 0);
    const porM2 = rs.every((r) => r.size_m2 && r.size_m2 > 0) && m2Total > 0;
    for (const r of rs) costeRoom.set(r.id, rs.length ? r2(porM2 ? total * (r.size_m2! / m2Total) : total / rs.length) : 0);
  }

  const filas: FilaHabitacion[] = rooms.map((r) => {
    const ocupados = mesesOcupada(r, year, today);
    const cobradoMeses = enAnio(r.rent_paid).length;
    const cobrado = r2(cobradoMeses * r.rent);
    const esperado = r2(ocupados.length * r.rent);
    const costes = costeRoom.get(r.id) ?? 0;
    const transcurridos = mesesTranscurridos(year, today);
    return {
      room: r,
      piso: idToPiso.get(r.property_id)!.name,
      renta: r.rent,
      cobrado,
      impagado: r2(Math.max(0, esperado - cobrado)),
      costes,
      beneficio: r2(cobrado - costes),
      ocupacion: transcurridos ? Math.min(1, ocupados.length / transcurridos) : null,
    };
  });

  // Serie mensual: cobrado frente a facturado.
  const serie = Array.from({ length: 12 }, (_, m) => {
    const mes = monthISO(year, m);
    const cobrado = r2(rooms.filter((r) => r.rent_paid.includes(mes)).reduce((a, r) => a + r.rent, 0));
    const facturado = r2(rooms.filter((r) => r.rent_invoiced.includes(mes)).reduce((a, r) => a + r.rent, 0));
    return { mes: m, cobrado, facturado };
  });

  const ingresos = r2(filas.reduce((a, f) => a + f.cobrado, 0));
  const costes = r2(pisos.reduce((a, p) => a + costesPiso(p, db, year, today), 0));
  const impagado = r2(filas.reduce((a, f) => a + f.impagado, 0));
  const alquiladas = rooms.filter((r) => r.status === "alquilada");
  const ocupRoomMeses = rooms.reduce((a, r) => a + mesesOcupada(r, year, today).length, 0);
  const esperadoTotal = r2(ingresos + impagado);

  const kpis = {
    ingresos,
    costes,
    beneficio: r2(ingresos - costes),
    rentaContratada: r2(alquiladas.reduce((a, r) => a + r.rent, 0)), // € /mes
    ocupacion: rooms.length ? alquiladas.length / rooms.length : null,
    pctCobro: esperadoTotal ? ingresos / esperadoTotal : null,
    impagado,
    rentaMedia: ocupRoomMeses ? r2(ingresos / ocupRoomMeses) : null, // € por habitación y mes cobrado
    sinCostes: costes === 0,
    habitaciones: rooms.length,
  };

  return { kpis, filas, serie };
}

export type EstadisticasAlquileres = ReturnType<typeof estadisticasAlquileres>;
