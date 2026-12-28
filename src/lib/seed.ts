// Datos de ejemplo. Las reservas se generan repartiendo los totales mensuales
// reales de los Excel 2026, de modo que el "Resumen anual" de cada propiedad
// reproduce esas cifras. Nombres de huéspedes y nº de reserva son ficticios.

import { monthISO, r2, uid } from "./format";
import { PLANTILLA_POR_DEFECTO, renderPlantilla, variablesDe } from "./hojas";
import type { Booking, Channel, Cita, Contact, DB, Deposit, HojaVisita, HojaVisitaFirmante, MonthlyCost, PlantillaHojaVisita, Property, Room, Ticket, Transaction } from "./types";

// PRNG determinista para que la semilla sea siempre igual.
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Reparte `total` en partes según pesos, cuadrando el redondeo en la última. */
function split(total: number, weights: number[]) {
  const w = weights.reduce((a, b) => a + b, 0);
  if (!w) return weights.map(() => 0);
  const parts = weights.map((x) => r2((total * x) / w));
  parts[parts.length - 1] = r2(total - parts.slice(0, -1).reduce((a, b) => a + b, 0));
  return parts;
}

const ID = {
  laxe: "00000000-0000-4000-8000-0000000000a1",
  cuellar: "00000000-0000-4000-8000-0000000000a2",
  denia: "00000000-0000-4000-8000-0000000000a3",
  fuencisla: "00000000-0000-4000-8000-0000000000b1",
  propLaxe: "00000000-0000-4000-8000-0000000000b2",
  arrendDenia: "00000000-0000-4000-8000-0000000000b3",
  huertas: "00000000-0000-4000-8000-0000000000d1",
  bardala: "00000000-0000-4000-8000-0000000000d2",
  puente: "00000000-0000-4000-8000-0000000000d3",
  socioA: "00000000-0000-4000-8000-0000000000e1",
  socioP: "00000000-0000-4000-8000-0000000000e2",
  provFont: "00000000-0000-4000-8000-0000000000f1",
  provElec: "00000000-0000-4000-8000-0000000000f2",
};

// Meses de 2026 (día 1) a partir de una lista de índices 0..11.
const meses2026 = (idx: number[]) => idx.map((m) => monthISO(2026, m));

const HUESPEDES = [
  "Laura Gómez", "Marc Dubois", "Sofía Martín", "Jan Kowalski", "Lucía Fernández", "Tom Becker",
  "Ana Ruiz", "Pablo Iglesias Rey", "Emma Rossi", "Diego Torres", "Claire Martin", "Hugo Sanz",
  "Nerea López", "Oliver Smith", "Irene Castro", "Mateo Díaz", "Julia Weber", "Álvaro Moreno",
];

const contacto = (id: string, type: Contact["type"], name: string, extra: Partial<Contact> = {}): Contact => ({
  id, type, name, email: null, phone: null, nif: null, iban: null, category: null, notes: null, ...extra,
});

const propiedad = (p: Partial<Property> & Pick<Property, "id" | "name" | "code" | "city" | "business_model">): Property => ({
  category: "turistico",
  address: null,
  type: "Piso",
  status: "disponible",
  price: null,
  bedrooms: null,
  bathrooms: null,
  built_m2: null,
  useful_m2: null,
  owner_id: null,
  rental_mode: "habitaciones",
  agency_pct: 0,
  cleaning_by_owner: false,
  default_cleaning: 60,
  ibi: null,
  comunidad: null,
  seguro: null,
  photo_url: null,
  tags: [],
  commission_paid: [],
  updated_at: "2026-09-01",
  ...p,
});

// Totales mensuales reales 2026 (enero..agosto).
// Gestión: [total, comisión, limpieza]
const CUELLAR: [number, number, number][] = [
  [2182.23, 302.86, 299.25], [1561.72, 156.77, 267.4], [1822.6, 286.35, 165.55], [2029.06, 323.22, 248.33],
  [2500.81, 396.72, 332.95], [1242.67, 188.01, 208.33], [1917.17, 214.7, 263.33], [3352.59, 536.72, 286.39],
];
const LAXE: [number, number, number][] = [
  [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0],
  [1323.15, 215.67, 229.65], [15562.2, 114.3, 541.67],
];
// Subarriendo: [total, beneficio]
const DENIA: [number, number][] = [
  [2224.6, 1059.75], [1926.38, 837.25], [2752.4, 1603.54], [1907.9, 823.47],
  [3256.19, 2008.71], [4396.78, 2080.4], [6378.66, 3859.06], [7920.1, 5305.54],
];
// Dénia: [alquiler, luz, agua, internet] enero..diciembre
const DENIA_COSTES: [number, number, number, number][] = [
  [450, 121.33, 47.19, 0], [450, 201.13, 0, 0], [450, 68.92, 53.89, 8.57], [900, 159.41, 0, 10],
  [675, 77.04, 52.77, 10], [1275, 144.43, 0, 10], [3200, 214.35, 61.57, 10], [3200, 271.11, 0, 10],
  [1275, 0, 0, 10], [450, 0, 0, 10], [450, 0, 0, 10], [450, 0, 0, 10],
];

const DIAS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// ---------------------------------------------------------------------
// Alquiler por habitaciones: dos pisos de ejemplo (etiqueta «Ejemplo»),
// con habitaciones alquiladas, reservadas y libres.
// ---------------------------------------------------------------------
const EJEMPLO = { label: "Ejemplo", color: "#64748B" };
const HAB = { malasana: "00000000-0000-4000-8000-0000000000c1", ruzafa: "00000000-0000-4000-8000-0000000000c2" };

type H = [name: string, rent: number, m2: number, bano: boolean, status: Room["status"], tenant?: string, desde?: string, hasta?: string, contrato?: boolean, notes?: string, tel?: string, pagados?: number[], email?: string, ipc?: string, co?: string];
const habitacion = (property_id: string, [name, rent, size_m2, private_bath, status, tenant, desde, hasta, contrato, notes, tel, pagados, email, ipc, co]: H): Room => {
  const paid = (pagados ?? []).map((m) => monthISO(2026, m));
  return {
    id: uid(), property_id, name, status, rent, size_m2, private_bath,
    contract_done: !!contrato, contract_status: contrato ? "firmado" : "sin_firmar",
    tenant_name: tenant ?? null, tenant_phone: tel ?? null, tenant_email: email ?? null, tenant_document: null,
    co_tenants: co ? [{ name: co, phone: null }] : [],
    start_date: desde ?? null, end_date: hasta ?? null,
    ipc_update: !!ipc, ipc_date: ipc ?? null,
    rent_paid: paid,
    // Facturamos lo cobrado salvo los dos últimos meses (quedan «cobrado sin facturar»).
    rent_invoiced: paid.slice(0, Math.max(0, paid.length - 2)),
    renewal_done_for: null,
    deposit: null, deposit_date: null, deposit_returned_date: null, duration_months: null,
    occupants: null, pets: false, extra_charges: null, utilities: {},
    notes: notes ?? null,
  };
};

export function ejemplosHabitaciones(): { properties: Property[]; rooms: Room[] } {
  return {
    properties: [
      propiedad({
        id: HAB.malasana, category: "habitaciones", code: "MAD-H1", name: "Piso Malasaña", city: "Madrid", address: "Malasaña, Madrid",
        business_model: "subarriendo", bedrooms: 5, bathrooms: 2, built_m2: 120, tags: [EJEMPLO],
      }),
      propiedad({
        id: HAB.ruzafa, category: "habitaciones", code: "VAL-H1", name: "Piso Ruzafa", city: "Valencia", address: "Ruzafa, Valencia",
        business_model: "gestion", agency_pct: 0.2, bedrooms: 4, bathrooms: 2, built_m2: 95, tags: [EJEMPLO],
      }),
    ],
    rooms: [
      ...([
        ["Habitación 1 · exterior", 520, 14, true, "alquilada", "Lucía Fernández", "2026-02-01", "2027-01-31", true, undefined, "612 345 678", [1, 2, 3, 4, 5, 6, 7, 8, 9], "lucia.fernandez@correo.com", "2026-12-01", "Pablo Ortega"],
        ["Habitación 2", 450, 11, false, "alquilada", "Marc Dubois", "2026-09-01", "2027-06-30", false, "Entró en septiembre: falta firmar el contrato.", "633 221 100", [8, 9]],
        ["Habitación 3", 430, 10, false, "alquilada", "Sofía Martín", "2025-10-01", "2026-11-15", true, "Octubre pendiente de cobro.", "655 010 203", [0, 1, 2, 3, 4, 5, 6, 7, 8], "sofia.martin@correo.com"],
        ["Habitación 4", 400, 9, false, "libre", undefined, undefined, undefined, false, "Recién pintada. Lista para entrar."],
        ["Habitación 5", 380, 8, false, "reservada", "Jan Kowalski", "2026-11-01", "2027-07-31", false, "Señal de 200 € pagada.", "677 998 877"],
      ] as H[]).map((h) => habitacion(HAB.malasana, h)),
      ...([
        ["Habitación 1", 420, 12, false, "alquilada", "Emma Rossi", "2026-01-15", "2026-12-31", true, undefined, "622 334 455", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "emma.rossi@correo.com"],
        ["Habitación 2", 390, 10, false, "alquilada", "Diego Torres", "2026-03-01", "2027-02-28", true, undefined, "644 556 677", [2, 3, 4, 5, 6, 7, 8, 9]],
        ["Habitación 3", 360, 9, false, "libre"],
        ["Habitación 4 · con balcón", 450, 13, true, "alquilada", "Julia Weber", "2026-09-01", "2027-06-30", true, undefined, "688 112 233", [8, 9], "julia.weber@correo.com"],
      ] as H[]).map((h) => habitacion(HAB.ruzafa, h)),
    ],
  };
}

function reservasDelMes(
  rand: () => number,
  propertyId: string,
  year: number,
  m: number,
  total: number,
  comision: number,
  limpieza: number,
  seq: { n: number },
): Booking[] {
  if (!total) return [];
  const n = Math.min(6, Math.max(2, Math.round(total / 900)));
  const channels: Channel[] = Array.from({ length: n }, (_, i) => (i % 3 === 0 ? "booking" : i % 3 === 1 ? "airbnb" : "propia"));
  // Si la comisión es muy baja respecto al total, casi todo son reservas propias.
  if (comision < total * 0.03) channels.forEach((_, i) => (channels[i] = i === 0 ? "booking" : "propia"));
  const pesos = channels.map(() => 0.6 + rand());
  const precios = split(total, pesos);
  const comisiones = split(comision, channels.map((c, i) => (c === "propia" ? 0 : precios[i])));
  const limpiezas = split(limpieza, channels.map(() => 1));

  // Estancias consecutivas dentro del mes, proporcionales al precio.
  const dias = DIAS[m];
  const libres = dias - n; // un día de hueco entre estancias
  const noches = split(Math.max(n, Math.min(libres, Math.round(libres * (0.55 + rand() * 0.4)))), pesos).map((x) => Math.max(1, Math.round(x)));
  let dia = 1;
  return channels.map((channel, i) => {
    const inicio = Math.min(dia, dias - 1);
    const fin = Math.min(inicio + noches[i], dias);
    dia = fin + 1;
    const pad = (d: number) => String(d).padStart(2, "0");
    const checkIn = `${year}-${pad(m + 1)}-${pad(inicio)}`;
    const checkOut = fin >= dias ? monthISO(m === 11 ? year + 1 : year, (m + 1) % 12) : `${year}-${pad(m + 1)}-${pad(fin)}`;
    const payout = r2(precios[i] - comisiones[i]);
    seq.n++;
    return {
      id: uid(),
      property_id: propertyId,
      kind: "reserva",
      guest_id: null,
      guest_name: HUESPEDES[Math.floor(rand() * HUESPEDES.length)],
      channel,
      booking_ref: channel === "propia" ? null : channel === "booking" ? String(4_100_000_000 + seq.n * 7919) : `HM${(seq.n * 104729).toString(36).toUpperCase().padStart(8, "X")}`,
      check_in: checkIn,
      check_out: checkOut,
      month: monthISO(year, m),
      price: precios[i],
      payout,
      platform_fee: comisiones[i],
      cleaning: limpiezas[i],
      vat: 0,
      net_profit: r2(payout - limpiezas[i]),
      invoiced: m < 7, // agosto aún sin facturar
      notes: null,
      bookings_count: null,
      nights_occupied: null,
      channel_split: null,
    };
  });
}

// Pendientes de ejemplo (facturas por cobrar, gastos e impuestos por pagar).
// Algunos con fecha anterior a finales de 2026 para que salgan como «vencidos».
function ejemploPendientes(): Transaction[] {
  type T = [kind: Transaction["kind"], category: string, concept: string, amount: number, date: string, property_id?: string];
  const filas: T[] = [
    ["ingreso", "Factura", "Comisión octubre · Huertas", 320, "2026-11-05", ID.huertas],
    ["ingreso", "Factura", "Comisión noviembre · Cuéllar", 536, "2026-12-05", ID.cuellar],
    ["gasto", "Fontanería", "Reparación fuga · Piso Malasaña", 145, "2026-11-20", HAB.malasana],
    ["gasto", "Seguro", "Seguro de hogar · Dénia", 210, "2026-12-15", ID.denia],
    ["gasto", "Impuestos", "IVA 4T 2026", 1240, "2027-01-20"],
    ["gasto", "Impuestos", "IBI 2026 · Laxe", 380, "2026-11-15", ID.laxe],
  ];
  return filas.map(([kind, category, concept, amount, date, property_id]) => ({
    id: uid(), property_id: property_id ?? null, contact_id: null, kind, category, concept, amount, date, status: "pendiente", source: "manual",
    payment_method: "banco", scope: "empresa", partner_id: null, partner_entry: null, has_receipt: false, invoice_ref: null,
  }));
}

// Movimientos ya conciliados (dinero real que ha entrado o salido) para la
// contabilidad interna de gestión: comisiones cobradas, gastos de empresa por
// banco/bizum/efectivo y gastos personales pagados por la empresa, que quedan
// como cuenta con el socio (anticipo o retribución). Repartidos por el año.
function ejemploContabilidad(): Transaction[] {
  const mov = (t: Partial<Transaction> & Pick<Transaction, "kind" | "category" | "concept" | "amount" | "date">): Transaction => ({
    id: uid(), property_id: null, contact_id: null, status: "conciliado", source: "manual",
    payment_method: "banco", scope: "empresa", partner_id: null, partner_entry: null, has_receipt: false, invoice_ref: null,
    ...t,
  });
  return [
    // Ingresos de empresa (comisión de gestión y renta de subarriendo).
    mov({ kind: "ingreso", category: "Comisión", concept: "Comisión gestión febrero · Huertas", amount: 320, date: "2026-02-28", property_id: ID.huertas, invoice_ref: "GES-2026-012", has_receipt: true }),
    mov({ kind: "ingreso", category: "Comisión", concept: "Comisión gestión mayo · Bardala", amount: 360, date: "2026-05-31", property_id: ID.bardala, invoice_ref: "GES-2026-041", has_receipt: true }),
    mov({ kind: "ingreso", category: "Comisión", concept: "Comisión gestión septiembre · Puente Colgante", amount: 300, date: "2026-09-30", property_id: ID.puente, invoice_ref: "GES-2026-078", has_receipt: true }),
    mov({ kind: "ingreso", category: "Renta", concept: "Renta huéspedes 2T · Dénia", amount: 2100, date: "2026-06-30", property_id: ID.denia, invoice_ref: "TUR-2026-030", has_receipt: true }),
    // Gastos de empresa (deducibles).
    mov({ kind: "gasto", category: "Software", concept: "Suscripción CRM anual", amount: 240, date: "2026-01-12", payment_method: "banco", invoice_ref: "SW-2026-004", has_receipt: true }),
    mov({ kind: "gasto", category: "Limpieza", concept: "Limpieza salidas marzo · Laxe", amount: 180, date: "2026-03-31", property_id: ID.laxe, payment_method: "efectivo" }),
    mov({ kind: "gasto", category: "Gestoría", concept: "Honorarios gestoría 1T", amount: 150, date: "2026-04-05", payment_method: "banco", invoice_ref: "GST-2026-018", has_receipt: true }),
    mov({ kind: "gasto", category: "Suministros", concept: "Luz bimestre · Dénia", amount: 142, date: "2026-04-15", property_id: ID.denia, payment_method: "banco", has_receipt: true }),
    mov({ kind: "gasto", category: "Publicidad", concept: "Idealista destacado", amount: 89, date: "2026-07-10", payment_method: "bizum", invoice_ref: "FAC-2026-210", has_receipt: true }),
    // Gastos personales pagados por la empresa → cuenta con el socio (no deducibles).
    mov({ kind: "gasto", category: "Otros", concept: "Gasolina · Pedro (personal)", amount: 60, date: "2026-03-20", payment_method: "efectivo", scope: "personal", partner_id: ID.socioA, partner_entry: "anticipo" }),
    mov({ kind: "gasto", category: "Otros", concept: "Cena cliente · Alex (personal)", amount: 95, date: "2026-08-18", payment_method: "bizum", scope: "personal", partner_id: ID.socioP, partner_entry: "retribucion" }),
    mov({ kind: "gasto", category: "Otros", concept: "Material oficina · Pedro (personal)", amount: 45, date: "2026-10-02", payment_method: "efectivo", scope: "personal", partner_id: ID.socioA, partner_entry: "anticipo", has_receipt: true }),
  ];
}

// Incidencias de mantenimiento en distintos estados. Algunas abiertas hace más
// de 5 días (salen como «paradas» en los avisos); dos resueltas (una antigua).
function ejemploIncidencias(): Ticket[] {
  type I = [property_id: string, title: string, category: Ticket["category"], status: Ticket["status"], priority: Ticket["priority"], opened_at: string, provider_id: string | null, assignee: string | null, description?: string, closed_at?: string, cost?: number, origin?: Ticket["origin"]];
  const filas: I[] = [
    [ID.huertas, "Fuga bajo el fregadero", "fontaneria", "abierta", "alta", "2026-12-05", ID.provFont, "Pedro", "El inquilino avisa de goteo constante; hay que cerrar la llave de paso."],
    [HAB.ruzafa, "Persiana del salón atascada", "puertas_ventanas", "abierta", "media", "2026-12-14", null, "Pedro", "No sube del todo. Avisado desde el enlace público.", undefined, undefined, "enlace_publico"],
    [HAB.malasana, "La caldera no calienta", "electrodomesticos", "comunicada", "alta", "2026-12-09", ID.provFont, "Alex", "Falla el agua caliente en toda la vivienda. Técnico avisado."],
    [ID.bardala, "Enchufes del salón sin corriente", "electricidad", "en_curso", "media", "2026-11-28", ID.provElec, "Alex", "Saltó el diferencial; revisar cuadro eléctrico."],
    [ID.puente, "Grifo de la cocina gotea", "fontaneria", "resuelta", "baja", "2026-11-02", ID.provFont, "Pedro", "Cambiada la junta.", "2026-11-10", 80],
    [ID.huertas, "Cerradura del portal dura", "otros", "resuelta", "media", "2026-10-18", ID.provElec, "Alex", "Sustituido el bombín.", "2026-10-24", 120],
  ];
  return filas.map(([property_id, title, category, status, priority, opened_at, provider_id, assignee, description, closed_at, cost, origin]) => ({
    id: uid(), property_id, room_id: null, provider_id, title, description: description ?? null, category, status, priority,
    assignee, origin: origin ?? "interno", photos: [], cost: cost ?? null, opened_at, closed_at: closed_at ?? null, transaction_id: null,
  }));
}

// Fianzas de ejemplo aún en depósito (sin devolver).
function ejemploFianzas(): Deposit[] {
  type F = [amount: number, received_date: string, deposited_at: string, notes: string, property_id: string];
  const filas: F[] = [
    [480, "2026-03-01", "Fianzas IVIMA", "Carlos Ibáñez · Huertas H1", ID.huertas],
    [520, "2026-02-01", "Fianzas IVIMA", "Lucía Fernández · Malasaña H1", HAB.malasana],
  ];
  return filas.map(([amount, received_date, deposited_at, notes, property_id]) => ({
    id: uid(), property_id, contact_id: null, amount, received_date, returned_date: null, returned_amount: null, deposited_at, notes,
  }));
}

// Agente ficticio de las hojas de ejemplo. En Supabase, seedRemote lo cambia
// por el id del usuario que sube los datos (si no, el RLS por agente se las
// ocultaría a sí mismo).
const AGENTE_DEMO = "00000000-0000-4000-8000-0000000000aa";

// Hojas de visita de ejemplo: una plantilla activa y cinco hojas en distintos
// estados. La primera demuestra el aviso de protección de honorarios (el
// firmante «Carlos Ibáñez» ya figura como inquilino de Huertas).
function ejemploHojas(properties: Property[]): Pick<DB, "citas" | "plantillas_hoja_visita" | "hojas_visita" | "hojas_visita_firmantes"> {
  const prop = (id: string) => properties.find((p) => p.id === id);
  const plantilla: PlantillaHojaVisita = {
    id: uid(), nombre: "Hoja de visita estándar", texto: PLANTILLA_POR_DEFECTO, version: 1, activa: true, created_at: "2026-01-02T09:00:00",
  };

  const citas: Cita[] = [];
  const hojas: HojaVisita[] = [];
  const firmantes: HojaVisitaFirmante[] = [];
  let seq = 0;

  function nueva(
    inmueble_id: string,
    tipo: HojaVisita["tipo_operacion"],
    estado: HojaVisita["estado"],
    fecha: string, // ISO con hora
    extra: Partial<HojaVisita> = {},
  ): HojaVisita {
    seq++;
    const base: HojaVisita = {
      id: uid(),
      numero: `HV-2026-${String(seq).padStart(4, "0")}`,
      inmueble_id,
      cita_id: null,
      agente_id: AGENTE_DEMO,
      tipo_operacion: tipo,
      fecha_hora_visita: fecha,
      estado,
      pdf_path: null,
      pdf_hash: null,
      plantilla_id: plantilla.id,
      plantilla_version: plantilla.version,
      texto_legal: null,
      plazo_meses: 12,
      honorarios: tipo === "venta" ? "el 3 % del precio de compraventa + IVA" : "una mensualidad de renta + IVA",
      geolocalizacion: null,
      firma_ip: null,
      firma_user_agent: null,
      motivo_anulacion: null,
      created_at: fecha,
      ...extra,
    };
    // Las hojas ya no editables congelan el texto legal renderizado.
    if (estado === "firmada" || estado === "pendiente_firma" || estado === "anulada") {
      base.texto_legal = renderPlantilla(PLANTILLA_POR_DEFECTO, variablesDe(base, prop(inmueble_id)));
    }
    hojas.push(base);
    return base;
  }

  function firmante(hoja: HojaVisita, f: Partial<HojaVisitaFirmante> & Pick<HojaVisitaFirmante, "nombre">): void {
    firmantes.push({
      id: uid(), hoja_id: hoja.id, contacto_id: null, nombre: f.nombre, dni: f.dni ?? null,
      telefono: f.telefono ?? null, email: f.email ?? null, acepta_comunicaciones: f.acepta_comunicaciones ?? false,
      firma_path: f.firma_path ?? null, firmado_at: f.firmado_at ?? null,
    });
  }

  // 1) Firmada · habitaciones · Huertas. El firmante reaparece como inquilino → aviso de honorarios.
  const h1 = nueva(ID.huertas, "habitacion", "firmada", "2026-11-28T18:00", { firma_ip: "83.45.12.9", firma_user_agent: "Mozilla/5.0 (iPhone)" });
  firmante(h1, { nombre: "Carlos Ibáñez", dni: "51234567A", telefono: "600 111 222", email: "carlos.ibanez@correo.com", acepta_comunicaciones: true, firmado_at: "2026-11-28T18:12" });

  // 2) Firmada · venta. Dos firmantes (pareja compradora).
  const h2 = nueva(ID.laxe, "venta", "firmada", "2026-12-02T11:30", { honorarios: "el 3 % del precio de compraventa + IVA", firma_ip: "88.12.200.4", firma_user_agent: "Mozilla/5.0 (Android)" });
  firmante(h2, { nombre: "Marta Gil Prado", dni: "70111222B", telefono: "655 010 203", email: "marta.gil@correo.com", acepta_comunicaciones: false, firmado_at: "2026-12-02T11:45" });
  firmante(h2, { nombre: "Javier Soto Ruiz", dni: "70333444C", telefono: "655 010 204", email: "javier.soto@correo.com", acepta_comunicaciones: true, firmado_at: "2026-12-02T11:46" });

  // 3) Pendiente de firma (enlace remoto enviado) · alquiler · Cuéllar.
  const h3 = nueva(ID.cuellar, "alquiler", "pendiente_firma", "2026-12-18T17:00");
  firmante(h3, { nombre: "Elena Navarro", telefono: "622 334 455", email: "elena.navarro@correo.com" });

  // 4) Borrador · alquiler · Dénia (sin firmantes todavía).
  nueva(ID.denia, "alquiler", "borrador", "2026-12-20T10:00");

  // 5) Anulada · habitaciones · Bardala.
  nueva(ID.bardala, "habitacion", "anulada", "2026-11-15T12:00", { motivo_anulacion: "El cliente no se presentó a la visita." });

  // Un par de citas futuras para el mini-módulo de agenda.
  citas.push(
    { id: uid(), property_id: ID.denia, contact_id: null, agente_id: AGENTE_DEMO, titulo: "Visita pareja interesada", fecha_hora: "2026-12-20T10:00", estado: "pendiente", notes: "Confirmar portero automático." },
    { id: uid(), property_id: ID.cuellar, contact_id: null, agente_id: AGENTE_DEMO, titulo: "Segunda visita", fecha_hora: "2026-12-18T17:00", estado: "pendiente", notes: null },
    { id: uid(), property_id: ID.laxe, contact_id: null, agente_id: AGENTE_DEMO, titulo: "Visita compradores", fecha_hora: "2026-12-02T11:30", estado: "realizada", notes: null },
  );

  return { citas, plantillas_hoja_visita: [plantilla], hojas_visita: hojas, hojas_visita_firmantes: firmantes };
}

export function buildSeed(): DB {
  const rand = rng(2026);
  const seq = { n: 0 };
  const year = 2026;
  const bookings: Booking[] = [];

  CUELLAR.forEach(([t, c, l], m) => bookings.push(...reservasDelMes(rand, ID.cuellar, year, m, t, c, l, seq)));
  LAXE.forEach(([t, c, l], m) => bookings.push(...reservasDelMes(rand, ID.laxe, year, m, t, c, l, seq)));
  DENIA.forEach(([t, ben], m) => {
    // El Excel de Dénia solo trae total y beneficio: repartimos la diferencia
    // entre limpieza (~60 € por salida) y comisión de plataforma.
    const n = Math.min(6, Math.max(2, Math.round(t / 900)));
    const dif = r2(t - ben);
    const limpieza = Math.min(r2(n * 60), r2(dif * 0.4));
    bookings.push(...reservasDelMes(rand, ID.denia, year, m, t, r2(dif - limpieza), limpieza, seq));
  });

  const monthly_costs: MonthlyCost[] = [
    ...DENIA_COSTES.map(([rent, electricity, water, internet], m) => ({
      id: uid(),
      property_id: ID.denia,
      month: monthISO(year, m),
      rent, electricity, water, internet,
    })),
    // Malasaña es subarriendo: pagamos al propietario una renta fija y los suministros.
    ...Array.from({ length: 12 }, (_, m) => ({
      id: uid(), property_id: HAB.malasana, month: monthISO(year, m), rent: 1500, electricity: 85, water: 28, internet: 35,
    })),
  ];
  const hab = ejemplosHabitaciones();

  // Habitaciones de los pisos con comisión. Una vence en diciembre para que se
  // vea la tarea de renovación de Pedro (aviso 30 días antes del fin de contrato).
  const roomsComision: Room[] = [
    ...([
      ["Habitación 1", 480, 13, true, "alquilada", "Carlos Ibáñez", "2026-03-01", "2027-02-28", true, undefined, "600 111 222", [2, 3, 4, 5, 6, 7, 8, 9], "carlos.ibanez@correo.com"],
      ["Habitación 2", 450, 11, false, "alquilada", "Nuria Peña", "2025-12-21", "2026-12-20", true, "Contrato a punto de vencer.", "600 333 444", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "nuria.pena@correo.com"],
    ] as H[]).map((h) => habitacion(ID.huertas, h)),
    ...([
      ["Habitación 1", 430, 12, false, "alquilada", "Said Amrani", "2026-02-01", "2027-01-31", true, undefined, "600 555 666", [1, 2, 3, 4, 5, 6, 7, 8, 9], "said.amrani@correo.com", "2026-11-01"],
      ["Habitación 2", 410, 10, false, "alquilada", "Hugo Sanz", "2026-06-01", "2027-05-31", true, undefined, "600 999 000", [5, 6, 7, 8, 9], "hugo.sanz@correo.com"],
      ["Habitación 3", 400, 10, false, "alquilada", "Nerea López", "2026-10-01", "2027-09-30", false, "Pendiente de firmar el contrato.", "601 222 333", [9]],
    ] as H[]).map((h) => habitacion(ID.bardala, h)),
    ...([
      ["Habitación 1", 390, 11, true, "alquilada", "Olga Ramos", "2026-05-01", "2027-04-30", true, undefined, "600 777 888", [4, 5, 6, 7, 8, 9], "olga.ramos@correo.com"],
      ["Habitación 2", 370, 10, false, "alquilada", "Oliver Smith", "2026-04-01", "2027-03-31", true, undefined, "602 333 444", [3, 4, 5, 6, 7, 8, 9]],
      ["Habitación 3", 360, 9, false, "reservada", "Irene Castro", "2026-12-20", "2027-12-19", false, "Entrada prevista el 20/12. Señal pagada.", "603 444 555"],
    ] as H[]).map((h) => habitacion(ID.puente, h)),
  ];

  const db: DB = {
    contacts: [
      contacto(ID.fuencisla, "propietario", "María Fuencisla", { notes: "Propietaria de Cuéllar. Reparto 50 %; la limpieza se le abona a ella." }),
      contacto(ID.propLaxe, "propietario", "Propietario de Laxe", { notes: "Completar datos." }),
      contacto(ID.arrendDenia, "propietario", "Arrendador de Dénia", { notes: "Subarriendo: le pagamos un alquiler mensual variable." }),
      contacto(ID.provFont, "proveedor", "Fontanería Rápida SL", { category: "Fontanería", phone: "910 111 222", email: "avisos@fontaneriarapida.es" }),
      contacto(ID.provElec, "proveedor", "Electro Madrid", { category: "Electricidad", phone: "910 333 444", email: "info@electromadrid.es" }),
    ],
    properties: [
      propiedad({
        id: ID.laxe, code: "LAX-01", name: "Laxe", city: "Laxe, A Coruña", address: "Laxe, A Coruña",
        business_model: "gestion", agency_pct: 0.25, cleaning_by_owner: false, owner_id: ID.propLaxe,
        tags: [{ label: "Costa", color: "#0EA5E9" }, { label: "Temporada verano", color: "#F59E0B" }],
      }),
      propiedad({
        id: ID.cuellar, code: "CUE-01", name: "Cuéllar", city: "Cuéllar, Segovia", address: "Cuéllar, Segovia",
        business_model: "gestion", agency_pct: 0.5, cleaning_by_owner: true, owner_id: ID.fuencisla,
        tags: [{ label: "Todo el año", color: "#16A34A" }],
      }),
      propiedad({
        id: ID.denia, code: "DEN-01", name: "Dénia", city: "Dénia, Alicante", address: "Dénia, Alicante",
        business_model: "subarriendo", owner_id: ID.arrendDenia,
        tags: [{ label: "Costa", color: "#0EA5E9" }, { label: "Subarriendo", color: "#8B5CF6" }],
      }),
      // Pisos de habitaciones de los que A&P cobra comisión de gestión (ver cobramosComision):
      // se lleva si el propietario ya nos la ha pagado mes a mes. Ejemplos para la pestaña «Comisión».
      propiedad({
        id: ID.huertas, category: "habitaciones", code: "MAD-HU", name: "Huertas", city: "Madrid", address: "Calle Huertas, Madrid",
        business_model: "gestion", agency_pct: 0.15, bedrooms: 3, bathrooms: 2, tags: [EJEMPLO], commission_paid: meses2026([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]),
        ibi: 42, comunidad: 90, seguro: 18,
      }),
      propiedad({
        id: ID.bardala, category: "habitaciones", code: "MAD-BA", name: "Bardala", city: "Madrid", address: "Calle Bardala, Madrid",
        business_model: "gestion", agency_pct: 0.15, bedrooms: 4, bathrooms: 2, tags: [EJEMPLO], commission_paid: meses2026([0, 1, 2, 3, 4, 5, 6, 7]),
      }),
      propiedad({
        id: ID.puente, category: "habitaciones", code: "BIO-PC", name: "Puente Colgante", city: "Portugalete, Bizkaia", address: "Puente Colgante, Portugalete",
        business_model: "gestion", agency_pct: 0.15, bedrooms: 3, bathrooms: 1, tags: [EJEMPLO], commission_paid: meses2026([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]),
      }),
      ...hab.properties,
    ],
    rooms: [...hab.rooms, ...roomsComision],
    bookings,
    monthly_costs,
    transactions: [...ejemploPendientes(), ...ejemploContabilidad()],
    commissions: [],
    deposits: ejemploFianzas(),
    invoices: [],
    remittances: [],
    maintenance_tickets: ejemploIncidencias(),
    documents: [],
    partners: [
      { id: ID.socioA, name: "Pedro" },
      { id: ID.socioP, name: "Alex" },
    ],
    citas: [],
    plantillas_hoja_visita: [],
    hojas_visita: [],
    hojas_visita_firmantes: [],
  };

  // Hojas de visita: necesitan las propiedades ya montadas (para el texto legal).
  const ej = ejemploHojas(db.properties);
  db.citas = ej.citas;
  db.plantillas_hoja_visita = ej.plantillas_hoja_visita;
  db.hojas_visita = ej.hojas_visita;
  db.hojas_visita_firmantes = ej.hojas_visita_firmantes;

  return db;
}
