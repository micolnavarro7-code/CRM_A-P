import { CalendarRange, DoorOpen, Luggage, Tag, type LucideIcon } from "lucide-react";
import { CANALES } from "@/lib/calc";
import { eurf } from "@/lib/format";
import type { BookingKind, BusinessModel, Category, Channel, DesgloseCanal, Property, PropertyStatus, RoomStatus } from "@/lib/types";
import { Badge } from "./ui";

export const STATUS: Record<PropertyStatus, { label: string; cls: string }> = {
  disponible: { label: "Disponible", cls: "bg-[#DCFCE7] text-[#15803D]" },
  alquilada: { label: "Alquilada", cls: "bg-[#DBEAFE] text-[#1D4ED8]" },
  reservado: { label: "Reservada", cls: "bg-[#EDE9FE] text-[#6D28D9]" },
  arras: { label: "En arras", cls: "bg-[#FEF3C7] text-[#B45309]" },
  vendida: { label: "Vendida", cls: "bg-[#E5E7EB] text-[#374151]" },
  remodelacion: { label: "En remodelación", cls: "bg-[#FFEDD5] text-[#C2410C]" },
};

export function StatusBadge({ status, className }: { status: PropertyStatus; className?: string }) {
  const s = STATUS[status];
  return <Badge className={`${s.cls} ${className ?? ""}`}>{s.label}</Badge>;
}

/** Las tres líneas de negocio, en el orden en que salen en el Panel. */
export const CATEGORIES: Category[] = ["turistico", "habitaciones", "venta"];

export const CATEGORY: Record<Category, { label: string; nav: string; sub: string; icon: LucideIcon; cls: string; statuses: PropertyStatus[] }> = {
  turistico: {
    label: "Alquiler turístico",
    nav: "Alquiler turístico",
    sub: "Booking, Airbnb y reservas propias",
    icon: Luggage,
    cls: "bg-[#DBEAFE] text-[#1D4ED8]",
    statuses: ["disponible", "alquilada", "remodelacion"],
  },
  habitaciones: {
    label: "Alquiler por habitaciones",
    nav: "Habitaciones",
    sub: "Pisos y sus habitaciones: alquiladas, reservadas y libres",
    icon: DoorOpen,
    cls: "bg-[#EDE9FE] text-[#6D28D9]",
    // La ocupación se lleva por habitación (ROOM_STATUS).
    statuses: ["disponible", "remodelacion"],
  },
  venta: {
    label: "Venta",
    nav: "Venta",
    sub: "Propiedades en venta y vendidas",
    icon: Tag,
    cls: "bg-[#FFEDD5] text-[#C2410C]",
    statuses: ["disponible", "reservado", "arras", "vendida", "remodelacion"],
  },
};

export const ROOM_STATUSES: RoomStatus[] = ["alquilada", "reservada", "libre"];

export const ROOM_STATUS: Record<RoomStatus, { label: string; plural: string; cls: string; color: string }> = {
  alquilada: { label: "Alquilada", plural: "alquiladas", cls: "bg-[#DBEAFE] text-[#1D4ED8]", color: "#3B82F6" },
  reservada: { label: "Reservada", plural: "reservadas", cls: "bg-[#FEF3C7] text-[#B45309]", color: "#F59E0B" },
  libre: { label: "Libre", plural: "libres", cls: "bg-[#DCFCE7] text-[#15803D]", color: "#D1D5DB" },
};

export function RoomBadge({ status, className }: { status: RoomStatus; className?: string }) {
  const s = ROOM_STATUS[status];
  return <Badge className={`${s.cls} ${className ?? ""}`}>{s.label}</Badge>;
}

export const CHANNEL: Record<Channel, { label: string; cls: string; color: string }> = {
  booking: { label: "Booking", cls: "bg-[#1D4ED8] text-white", color: "#1D4ED8" },
  airbnb: { label: "Airbnb", cls: "bg-[#BAE6FD] text-[#075985]", color: "#38BDF8" },
  // `color` es el de los gráficos: Propia va en naranja porque el gris se lee como «sin datos»,
  // que es justo lo que es un «Mixto» sin desglose.
  propia: { label: "Propia", cls: "bg-[#E5E7EB] text-[#374151]", color: "#EB6834" },
  mixto: { label: "Mixto", cls: "bg-gradient-to-r from-[#1D4ED8] to-[#38BDF8] text-white", color: "#B8BDC7" },
};

/** Con el desglose de un resumen «Mixto», el reparto sale al pasar el ratón. */
export function ChannelChip({ channel, split }: { channel: Channel; split?: DesgloseCanal | null }) {
  const c = CHANNEL[channel];
  const chip = <Badge className={c.cls}>{c.label}</Badge>;
  if (channel !== "mixto" || !split) return chip;
  const title = CANALES.filter((k) => split[k].price).map((k) => `${CHANNEL[k].label}: ${eurf(split[k].price)}`).join(" · ");
  return <span title={title}>{chip}</span>;
}

export const KIND: Record<BookingKind, string> = { reserva: "Reserva", resumen: "Resumen mensual" };

/** Aviso tras un contador de reservas cuando hay resúmenes sin «Nº de reservas» (no suman). */
export function AvisoSinDesglose({ n }: { n: number }) {
  if (!n) return null;
  const que = n === 1 ? "1 resumen mensual no trae" : `${n} resúmenes mensuales no traen`;
  return <span className="text-[#B45309]" title={`${que} «Nº de reservas»: no suman en el contador.`}> · incluye meses sin desglose</span>;
}

/** Distingue en las listas las filas que son un mes agregado del histórico. */
export function ResumenBadge() {
  return (
    <Badge className="bg-[#CCFBF1] text-[#0F766E]">
      <CalendarRange size={12} /> Resumen mensual
    </Badge>
  );
}

export const MODEL: Record<BusinessModel, string> = {
  gestion: "Gestión con reparto",
  subarriendo: "Subarriendo",
  propia: "Propia",
};

export const PROPERTY_TYPES = ["Piso", "Casa", "Ático", "Estudio", "Local", "Oficina"];

export const TAG_COLORS = ["#0EA5E9", "#16A34A", "#F59E0B", "#8B5CF6", "#EC4899", "#EF4444", "#64748B"];

/** URL de la ficha de una propiedad (con query en vez de ruta dinámica, para poder exportar la web estática). */
export const fichaUrl = (id: string, tab?: string) => `/propiedades/ficha?id=${id}${tab ? `&tab=${tab}` : ""}`;

// ---------------------------------------------------------------------
// Comisión de gestión: solo marcamos si nos la han pagado en estos pisos.
// Se reconocen por nombre, código o dirección (sin tildes ni mayúsculas).
// ---------------------------------------------------------------------
export const PISOS_COMISION = ["huertas", "bardala", "puente colgante"];

const sinTildes = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** ¿A&P cobra comisión de gestión de esta propiedad y hay que llevar si nos la han pagado? */
export function cobramosComision(p: Property) {
  const texto = sinTildes(`${p.name} ${p.code ?? ""} ${p.address ?? ""}`);
  return PISOS_COMISION.some((k) => texto.includes(k));
}
