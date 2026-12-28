// Tipos que reflejan 1:1 las tablas de supabase/migrations/0001_schema.sql.
// Fechas como "AAAA-MM-DD"; `month` siempre es el día 1 del mes.

export type ID = string;

export type ContactType = "propietario" | "huesped" | "inquilino" | "proveedor";
export type Contact = {
  id: ID;
  type: ContactType;
  name: string;
  email: string | null;
  phone: string | null;
  nif: string | null;
  iban: string | null;
  category: string | null;
  notes: string | null;
};

/** Línea de negocio: el Panel agrupa las propiedades por ella. */
export type Category = "turistico" | "habitaciones" | "venta";
export type PropertyStatus = "disponible" | "alquilada" | "reservado" | "arras" | "vendida" | "remodelacion";
export type BusinessModel = "gestion" | "subarriendo" | "propia";
/**
 * Dentro de la categoría «habitaciones», cómo se explota el piso:
 *   · habitaciones → una habitación (y un contrato) por inquilino.
 *   · convencional → el piso entero a un solo inquilino con un único contrato.
 * En ambos casos el inquilino y su contrato viven en `rooms`: en convencional
 * hay una sola «unidad» que representa la vivienda completa.
 */
export type RentalMode = "habitaciones" | "convencional";
export type Tag = { label: string; color: string };

export type Property = {
  id: ID;
  category: Category;
  code: string | null;
  name: string;
  address: string | null;
  city: string | null;
  type: string;
  status: PropertyStatus;
  price: number | null; // € /mes (alquiler) o precio de venta
  bedrooms: number | null;
  bathrooms: number | null;
  built_m2: number | null;
  useful_m2: number | null;
  owner_id: ID | null;
  business_model: BusinessModel;
  // Solo en «habitaciones»: por habitaciones (defecto) o piso entero (convencional).
  rental_mode: RentalMode;
  agency_pct: number;
  cleaning_by_owner: boolean;
  default_cleaning: number;
  // Costes fijos mensuales del piso (se usan en la liquidación, Fase 3).
  ibi: number | null;
  comunidad: number | null;
  seguro: number | null;
  photo_url: string | null;
  tags: Tag[];
  // Meses (día 1) en los que el propietario ya nos ha pagado la comisión de gestión.
  // Solo se usa en las propiedades de las que A&P cobra comisión (ver cobramosComision).
  commission_paid: string[];
  updated_at: string;
};

/** Habitación de un piso de la categoría «habitaciones». */
export type RoomStatus = "alquilada" | "reservada" | "libre";
/** Estado del contrato. `contract_done` (hecho/pendiente) deriva de aquí: firmado o adenda ⇒ hecho. */
export type ContractStatus = "sin_firmar" | "en_revision" | "firmado" | "adenda" | "no_tiene";
/** Co-titular de un contrato (segundo firmante). */
export type CoTenant = { name: string; phone?: string | null; document?: string | null };
/** Suministros y gastos de un alquiler convencional (piso entero). */
export type UtilityKey = "agua" | "luz" | "gas" | "internet" | "comunidad" | "ibi" | "basura";
/** Quién paga cada suministro: el inquilino, el propietario, o ya va incluido en la renta. */
export type UtilityPayer = "inquilino" | "propietario" | "incluido";
export type Utilities = Partial<Record<UtilityKey, UtilityPayer>>;
export type Room = {
  id: ID;
  property_id: ID;
  name: string;
  status: RoomStatus;
  rent: number; // € /mes
  size_m2: number | null;
  private_bath: boolean;
  tenant_name: string | null;
  tenant_phone: string | null;
  tenant_email: string | null;
  tenant_document: string | null;
  co_tenants: CoTenant[];
  // Contrato del inquilino actual: renta, inicio y fin son los de la habitación.
  contract_done: boolean;
  contract_status: ContractStatus;
  start_date: string | null;
  end_date: string | null; // fin de contrato
  // Actualización de renta por IPC: si el contrato la contempla y la fecha de la próxima revisión.
  ipc_update: boolean;
  ipc_date: string | null;
  // Meses (día 1) en los que el inquilino ya ha pagado la renta.
  rent_paid: string[];
  // Meses (día 1) ya facturados al inquilino (en paralelo a rent_paid).
  rent_invoiced: string[];
  // Fin de contrato para el que Pedro ya ha gestionado el aviso de renovación.
  // Si coincide con end_date, la tarea está hecha; al cambiar end_date, reaparece.
  renewal_done_for: string | null;
  // --- Alquiler convencional (piso entero). En «por habitaciones» quedan a null/[]. ---
  deposit: number | null; // fianza / depósito (€)
  deposit_date: string | null; // fecha de entrega de la fianza
  deposit_returned_date: string | null; // fecha de devolución (null = no devuelta)
  duration_months: number | null; // duración del contrato en meses (para calcular el fin)
  occupants: number | null; // nº de personas que viven en la vivienda
  pets: boolean; // se permiten mascotas
  extra_charges: number | null; // gastos repercutidos al inquilino aparte de la renta (€ /mes)
  utilities: Utilities; // quién paga cada suministro
  notes: string | null;
};

/** «mixto» solo existe en los resúmenes mensuales: mezcla de los otros tres. */
export type Channel = "booking" | "airbnb" | "propia" | "mixto";
export type CanalSimple = Exclude<Channel, "mixto">;
/** Importes de un resumen «Mixto» repartidos por canal. */
export type DesgloseCanal = Record<CanalSimple, { price: number; platform_fee: number; payout: number }>;

/** «reserva» = una estancia; «resumen» = un mes del histórico agregado en una fila. */
export type BookingKind = "reserva" | "resumen";
export type Booking = {
  id: ID;
  property_id: ID;
  kind: BookingKind;
  guest_id: ID | null;
  guest_name: string | null;
  channel: Channel;
  booking_ref: string | null;
  // Obligatorias en las reservas. En un resumen sin fechas, el periodo es `month`.
  check_in: string | null;
  check_out: string | null;
  month: string;
  price: number;
  payout: number;
  platform_fee: number;
  cleaning: number;
  vat: number;
  net_profit: number;
  invoiced: boolean;
  notes: string | null;
  // Solo resúmenes mensuales (null = sin el dato).
  bookings_count: number | null;
  nights_occupied: number | null;
  channel_split: DesgloseCanal | null; // solo con canal «mixto»
};

export type MonthlyCost = {
  id: ID;
  property_id: ID;
  month: string;
  rent: number;
  electricity: number;
  water: number;
  internet: number;
};

export type TxKind = "ingreso" | "gasto";
export type TxStatus = "conciliado" | "pendiente";
/** Cómo se cobró/pagó el movimiento. */
export type PaymentMethod = "banco" | "bizum" | "efectivo";
/** empresa = contabilidad de la empresa; personal = gasto del socio pagado por la empresa. */
export type TxScope = "empresa" | "personal";
/** Un gasto personal pagado por la empresa queda como cuenta con el socio. */
export type PartnerEntry = "anticipo" | "retribucion";
export type Transaction = {
  id: ID;
  property_id: ID | null;
  contact_id: ID | null;
  kind: TxKind;
  category: string;
  concept: string;
  amount: number;
  date: string;
  status: TxStatus;
  source: "manual" | "mantenimiento" | "banco" | "importado";
  // Contabilidad interna de gestión (migración 0008).
  payment_method: PaymentMethod;
  scope: TxScope;
  partner_id: ID | null; // socio del gasto personal
  partner_entry: PartnerEntry | null;
  has_receipt: boolean; // hay factura/justificante
  invoice_ref: string | null; // nº o referencia (de su prefijo sale la serie GES/TUR/CUE/ALQ)
};

/** Socio de la empresa (para el marcado empresa/personal). */
export type Partner = {
  id: ID;
  name: string;
};

export type Commission = {
  id: ID;
  property_id: ID | null;
  agent: string;
  concept: string;
  amount: number;
  date: string;
  paid: boolean;
};

export type Deposit = {
  id: ID;
  property_id: ID | null;
  contact_id: ID | null;
  amount: number;
  received_date: string;
  returned_date: string | null;
  returned_amount: number | null;
  deposited_at: string | null;
  notes: string | null;
};

export type InvoiceStatus = "borrador" | "emitida" | "cobrada";
export type Invoice = {
  id: ID;
  number: string;
  property_id: ID | null;
  owner_id: ID | null;
  month: string;
  issue_date: string;
  base: number;
  vat: number;
  total: number;
  status: InvoiceStatus;
};

export type Remittance = {
  id: ID;
  reference: string;
  date: string;
  kind: TxKind;
  concept: string;
  total: number;
  items: number;
  status: "pendiente" | "enviada" | "liquidada";
};

export type TicketStatus = "abierta" | "comunicada" | "en_curso" | "resuelta";
export type TicketCategory = "fontaneria" | "electricidad" | "puertas_ventanas" | "electrodomesticos" | "otros";
export type TicketOrigin = "interno" | "enlace_publico";
export type Ticket = {
  id: ID;
  property_id: ID;
  room_id: ID | null;
  provider_id: ID | null;
  title: string;
  description: string | null;
  category: TicketCategory;
  status: TicketStatus;
  priority: "baja" | "media" | "alta";
  assignee: string | null;
  origin: TicketOrigin;
  photos: string[]; // data URLs
  cost: number | null;
  opened_at: string;
  closed_at: string | null;
  transaction_id: ID | null;
};

export type Document = {
  id: ID;
  property_id: ID | null;
  contact_id: ID | null;
  name: string;
  category: string;
  storage_path: string | null;
  mime: string | null;
  size: number | null;
  uploaded_at: string;
};

// ---------------------------------------------------------------------
// Citas (visitas) — mini-agenda; punto de entrada para la hoja de visita.
// Fechas con hora en ISO completo ("AAAA-MM-DDTHH:mm:ss…Z" o local).
// ---------------------------------------------------------------------
export type CitaEstado = "pendiente" | "realizada" | "cancelada";
export type Cita = {
  id: ID;
  property_id: ID | null;
  contact_id: ID | null;
  agente_id: ID;
  titulo: string | null;
  fecha_hora: string; // ISO con hora
  estado: CitaEstado;
  notes: string | null;
};

// ---------------------------------------------------------------------
// Hojas de visita firmadas
// ---------------------------------------------------------------------
/** Variables de la plantilla que se rellenan al generar cada hoja. */
export type HojaTipoOperacion = "venta" | "alquiler" | "habitacion";
export type HojaEstado = "borrador" | "pendiente_firma" | "firmada" | "anulada";

export type PlantillaHojaVisita = {
  id: ID;
  nombre: string;
  texto: string; // con {{variables}}
  version: number;
  activa: boolean;
  created_at: string;
};

export type HojaVisita = {
  id: ID;
  numero: string | null; // HV-2026-0001
  inmueble_id: ID | null;
  cita_id: ID | null;
  agente_id: ID;
  tipo_operacion: HojaTipoOperacion;
  fecha_hora_visita: string | null; // ISO con hora
  estado: HojaEstado;
  pdf_path: string | null;
  pdf_hash: string | null;
  plantilla_id: ID | null;
  plantilla_version: number | null;
  texto_legal: string | null; // snapshot ya renderizado (congelado)
  plazo_meses: number | null;
  honorarios: string | null;
  geolocalizacion: { lat: number; lng: number; acc?: number } | null;
  firma_ip: string | null;
  firma_user_agent: string | null;
  motivo_anulacion: string | null;
  created_at: string;
};

export type HojaVisitaFirmante = {
  id: ID;
  hoja_id: ID;
  contacto_id: ID | null;
  nombre: string;
  dni: string | null;
  telefono: string | null;
  email: string | null;
  acepta_comunicaciones: boolean;
  firma_path: string | null; // PNG en el bucket privado
  firmado_at: string | null;
};

/** Nombre de tabla en BD → tipo de fila. */
export type Tables = {
  contacts: Contact;
  properties: Property;
  rooms: Room;
  bookings: Booking;
  monthly_costs: MonthlyCost;
  transactions: Transaction;
  commissions: Commission;
  deposits: Deposit;
  invoices: Invoice;
  remittances: Remittance;
  maintenance_tickets: Ticket;
  documents: Document;
  partners: Partner;
  citas: Cita;
  plantillas_hoja_visita: PlantillaHojaVisita;
  hojas_visita: HojaVisita;
  hojas_visita_firmantes: HojaVisitaFirmante;
};
export type TableName = keyof Tables;
export type DB = { [K in TableName]: Tables[K][] };

export const TABLES: TableName[] = [
  "contacts",
  "properties",
  "rooms",
  "bookings",
  "monthly_costs",
  "transactions",
  "commissions",
  "deposits",
  "invoices",
  "remittances",
  "maintenance_tickets",
  "documents",
  "partners",
  // Hojas de visita y su agenda. El orden respeta las claves foráneas al subir
  // a Supabase: citas y plantillas antes que las hojas, y las hojas antes que
  // sus firmantes.
  "citas",
  "plantillas_hoja_visita",
  "hojas_visita",
  "hojas_visita_firmantes",
];
