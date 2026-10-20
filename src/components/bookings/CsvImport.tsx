"use client";

import { CANALES, desgloseVacio, diasDelMes, totalesDesglose } from "@/lib/calc";
import { datef, eurf, MESES, MESES_CORTOS, month0Of, monthOf, r2, todayISO, uid, yearOf } from "@/lib/format";
import { type Cell, normKey, parseBool, parseDate, parseNum } from "@/lib/export";
import { useData } from "@/lib/store";
import type { Booking, BookingKind, CanalSimple, Channel, DB, DesgloseCanal } from "@/lib/types";
import { CHANNEL, ChannelChip, KIND, ResumenBadge } from "../domain";
import { CsvImporter, type ImportSpec, type Pick } from "../import/CsvImporter";

// «Tipo» y las columnas del final son opcionales: las del final solo se usan en los resúmenes mensuales.
export const CSV_COLUMNS = [
  "Propiedad", "Tipo", "Mes", "Entrada", "Salida", "Canal", "Nº Reserva", "Huésped", "Precio", "Ingreso", "Comisión", "Limpieza", "IVA", "Beneficio", "Facturado",
  "Nº de reservas", "Noches ocupadas", "Precio Booking", "Comisión Booking", "Precio Airbnb", "Comisión Airbnb", "Precio Propia",
];

// Alias aceptados por columna (ya normalizados).
export const ALIAS: Record<string, string[]> = {
  propiedad: ["propiedad", "piso", "inmueble", "codigo"],
  tipo: ["tipo", "tipo_de_registro", "tipo_registro"],
  mes: ["mes", "mes_contable"],
  entrada: ["entrada", "check_in", "llegada", "fecha_entrada"],
  salida: ["salida", "check_out", "fecha_salida"],
  canal: ["canal", "plataforma", "origen"],
  ref: ["n_reserva", "no_reserva", "num_reserva", "reserva", "referencia", "booking_ref"],
  huesped: ["huesped", "cliente", "nombre"],
  precio: ["precio", "total", "importe"],
  ingreso: ["ingreso", "payout", "liquidacion"],
  comision: ["comision", "comision_plataforma"],
  limpieza: ["limpieza"],
  iva: ["iva"],
  beneficio: ["beneficio", "beneficio_neto", "neto"],
  facturado: ["facturado"],
  n_reservas: ["n_de_reservas", "n_reservas", "num_reservas", "numero_de_reservas"],
  noches: ["noches_ocupadas", "noches"],
  precio_booking: ["precio_booking"],
  comision_booking: ["comision_booking"],
  precio_airbnb: ["precio_airbnb"],
  comision_airbnb: ["comision_airbnb"],
  precio_propia: ["precio_propia"],
};

// Columnas del desglose de un resumen «Mixto»: [precio, comisión]. Las propias no tienen comisión.
const DESGLOSE_CSV: Record<CanalSimple, [string, string | null]> = {
  booking: ["precio_booking", "comision_booking"],
  airbnb: ["precio_airbnb", "comision_airbnb"],
  propia: ["precio_propia", null],
};

const MES_NOMBRE = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function parseMonth(v: string | undefined, year: string, fallback: string | null) {
  if (!v) return fallback;
  const s = normKey(v);
  const i = MES_NOMBRE.findIndex((m) => s.startsWith(m.slice(0, 3)));
  if (i >= 0) {
    // «Enero 2026» o «ene-26»: el año escrito manda sobre el de la entrada.
    const y = s.match(/(\d{4}|\d{2})$/)?.[1];
    return `${y ? (y.length === 2 ? `20${y}` : y) : year}-${String(i + 1).padStart(2, "0")}-01`;
  }
  const mY = v.trim().match(/^(\d{1,2})[/.-](\d{4})$/); // «01/2026»
  if (mY && +mY[1] >= 1 && +mY[1] <= 12) return `${mY[2]}-${mY[1].padStart(2, "0")}-01`;
  const d = parseDate(v) ?? (/^\d{4}-\d{2}$/.test(v.trim()) ? `${v.trim()}-01` : null);
  return d ? monthOf(d) : fallback;
}

/** Vacío = «Reserva». null si no se reconoce. */
function parseKind(v: string | undefined): BookingKind | null {
  const s = normKey(v ?? "");
  if (!s || s.startsWith("reserv")) return "reserva";
  if (s.startsWith("resum") || s.startsWith("mensual")) return "resumen";
  return null;
}

export function parseBookings(rows: Pick[], db: DB): (Booking | string)[] {
  const findProperty = (v: string) => {
    const n = normKey(v);
    return db.properties.find((p) => p.category !== "venta" && (normKey(p.name) === n || (p.code && normKey(p.code) === n)));
  };

  return rows.map((pick): Booking | string => {
    const prop = findProperty(pick("propiedad") ?? "");
    if (!prop) return `Propiedad «${pick("propiedad") ?? ""}» no encontrada`;
    const kind = parseKind(pick("tipo"));
    if (!kind) return `Tipo «${pick("tipo")}» no reconocido (Reserva o Resumen mensual)`;
    const resumen = kind === "resumen";

    const inD = parseDate(pick("entrada"));
    const outD = parseDate(pick("salida"));
    if (!resumen && (!inD || !outD)) return "Fechas de entrada/salida no válidas (usa DD/MM/AAAA)";
    // En un resumen las fechas son opcionales, pero van las dos o ninguna.
    if (resumen && ((pick("entrada") && !inD) || (pick("salida") && !outD) || !inD !== !outD))
      return "En un resumen mensual, Entrada y Salida van las dos (DD/MM/AAAA) o ninguna";
    if (inD && outD && outD < inD) return "La salida es anterior a la entrada";
    // Sin fechas, el mes sin año es del año en curso.
    const month = parseMonth(pick("mes"), (inD ?? todayISO()).slice(0, 4), inD && monthOf(inD));
    if (!month) return pick("mes") ? `Mes «${pick("mes")}» no reconocido (p. ej., «Enero 2026»)` : "Falta el mes del resumen (columna Mes, p. ej., «Enero 2026»)";

    const canalRaw = normKey(pick("canal") ?? "");
    const channel: Channel | null = canalRaw.startsWith("book") ? "booking" : canalRaw.startsWith("air") ? "airbnb" : canalRaw.startsWith("prop") || canalRaw.startsWith("direct") ? "propia" : canalRaw.startsWith("mixt") ? "mixto" : null;
    if (!channel) return `Canal «${pick("canal") ?? ""}» no reconocido (Booking, Airbnb, Propia o Mixto)`;
    if (channel === "mixto" && !resumen) return "El canal Mixto solo vale en los resúmenes mensuales (Tipo «Resumen mensual»)";

    const conDesglose = CANALES.some((c) => DESGLOSE_CSV[c].some((k) => k && pick(k) != null));
    if (conDesglose && channel !== "mixto") return "El desglose por canal (Precio Booking, Precio Airbnb…) solo se usa con canal Mixto";
    let split: DesgloseCanal | null = null;
    if (conDesglose) {
      split = desgloseVacio();
      for (const c of CANALES) {
        const [kPrecio, kComision] = DESGLOSE_CSV[c];
        const price = parseNum(pick(kPrecio)) ?? 0;
        const fee = kComision ? (parseNum(pick(kComision)) ?? 0) : 0;
        split[c] = { price, platform_fee: fee, payout: r2(price - fee) };
      }
    }

    // Con desglose, los totales de la fila son su suma.
    const tot = split && totalesDesglose(split);
    const price = tot ? tot.price : (parseNum(pick("precio")) ?? 0);
    const fee = tot ? tot.platform_fee : (parseNum(pick("comision")) ?? 0);
    const payout = tot ? tot.payout : (parseNum(pick("ingreso")) ?? r2(price - fee));
    const cleaning = parseNum(pick("limpieza")) ?? 0;
    const net = parseNum(pick("beneficio")) ?? r2(payout - cleaning);

    // Nº de reservas y noches ocupadas: enteros, solo en los resúmenes. NaN = valor no válido.
    const entero = (k: string) => {
      const raw = pick(k);
      if (!resumen || raw == null) return null;
      const n = parseNum(raw);
      return n != null && Number.isInteger(n) && n >= 0 ? n : NaN;
    };
    const bookingsCount = entero("n_reservas");
    const nightsOccupied = entero("noches");
    if (Number.isNaN(bookingsCount)) return `Nº de reservas «${pick("n_reservas")}» no válido: tiene que ser un número entero`;
    if (Number.isNaN(nightsOccupied)) return `Noches ocupadas «${pick("noches")}» no válido: tiene que ser un número entero`;
    if (nightsOccupied != null && nightsOccupied > diasDelMes(month)) return `Noches ocupadas (${nightsOccupied}) supera los días del mes (${diasDelMes(month)})`;

    return {
      id: uid(), property_id: prop.id, kind, guest_id: null, guest_name: pick("huesped") ?? null, channel,
      booking_ref: pick("ref") ?? null, check_in: inD, check_out: outD, month,
      price, payout, platform_fee: fee, cleaning, vat: parseNum(pick("iva")) ?? 0, net_profit: net,
      invoiced: parseBool(pick("facturado")), notes: null,
      bookings_count: bookingsCount, nights_occupied: nightsOccupied, channel_split: split,
    };
  });
}

/** Una fila con las columnas de CSV_COLUMNS, para que lo exportado se pueda volver a importar. */
export function filaCsv(propiedad: string, b: Booking): Cell[] {
  const mes = MESES[month0Of(b.month)];
  const d = b.channel_split;
  return [
    propiedad, KIND[b.kind], b.kind === "resumen" ? `${mes} ${yearOf(b.month)}` : mes, b.check_in && datef(b.check_in), b.check_out && datef(b.check_out),
    CHANNEL[b.channel].label, b.booking_ref, b.guest_name, b.price, b.payout, b.platform_fee, b.cleaning, b.vat, b.net_profit, b.invoiced ? "Sí" : "No",
    b.bookings_count, b.nights_occupied,
    d?.booking.price ?? null, d?.booking.platform_fee ?? null, d?.airbnb.price ?? null, d?.airbnb.platform_fee ?? null, d?.propia.price ?? null,
  ];
}

export function CsvImport({ onClose }: { onClose: () => void }) {
  const { db, insert } = useData();

  const ejemplo = db.properties.find((p) => p.category !== "venta")?.name ?? "Laxe";
  const spec: ImportSpec<Booking> = {
    title: "Importar reservas desde CSV",
    noun: ["registro", "registros"],
    columns: CSV_COLUMNS,
    alias: ALIAS,
    help: (
      <>
        La propiedad se reconoce por nombre o código. Fechas en DD/MM/AAAA e importes con coma decimal. Si faltan Ingreso o Beneficio, se calculan.
        <br />
        <b>Tipo</b>: «Reserva» (si se deja vacío) o «Resumen mensual». En un resumen, Entrada y Salida son opcionales: sin ellas, el periodo es el Mes (escríbelo con año, «Enero 2026»; si no, se toma el año en curso).
        Nº de reservas y Noches ocupadas son opcionales. El canal «Mixto» solo vale en resúmenes y se puede desglosar con Precio y Comisión de Booking y Airbnb y Precio Propia; entonces los totales son la suma del desglose.
      </>
    ),
    template: {
      name: "plantilla-reservas",
      rows: [
        [ejemplo, "Reserva", "Julio", "05/07/2026", "12/07/2026", "Booking", "4123456789", "Nombre huésped", 950, 807.5, 142.5, 60, 0, 747.5, "No", "", "", "", "", "", "", ""],
        [ejemplo, "Reserva", "Julio", "14/07/2026", "18/07/2026", "Propia", "", "Otro huésped", 520, 520, 0, 60, 0, 460, "Sí", "", "", "", "", "", "", ""],
        [ejemplo, "Resumen mensual", "Agosto 2026", "", "", "Mixto", "", "", 3400, 3050, 350, 240, 0, 2810, "No", 6, 24, 1800, 270, 1200, 80, 400],
      ],
    },
    parse: (rows) => parseBookings(rows, db),
    preview: [
      { label: "Propiedad", cell: (b) => db.properties.find((p) => p.id === b.property_id)?.name },
      { label: "Tipo", cell: (b) => (b.kind === "resumen" ? <ResumenBadge /> : KIND.reserva) },
      { label: "Mes", cell: (b) => <span className="whitespace-nowrap">{MESES_CORTOS[month0Of(b.month)]} {yearOf(b.month)}</span> },
      { label: "Entrada", cell: (b) => datef(b.check_in) },
      { label: "Salida", cell: (b) => datef(b.check_out) },
      { label: "Canal", cell: (b) => <ChannelChip channel={b.channel} split={b.channel_split} /> },
      { label: "Huésped", cell: (b) => b.guest_name },
      { label: "Precio", cell: (b) => eurf(b.price), right: true },
      { label: "Beneficio", cell: (b) => eurf(b.net_profit), right: true },
    ],
    key: (b) => b.id,
    save: (items) => insert("bookings", items),
  };

  return <CsvImporter spec={spec} onClose={onClose} />;
}
