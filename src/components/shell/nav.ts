import { Building2, Calculator, CalendarClock, FileSignature, KeyRound, LayoutDashboard, Settings, type LucideIcon } from "lucide-react";

export type NavItem = { label: string; icon: LucideIcon; href: string };

// Pocas secciones; el detalle vive dentro de cada una (por pestañas).
// Contabilidad agrupa movimientos, pendientes, incidencias, mes y estadísticas.
export const NAV: NavItem[] = [
  { label: "Panel", icon: LayoutDashboard, href: "/" },
  { label: "Propiedades", icon: Building2, href: "/propiedades" },
  { label: "Alquileres", icon: KeyRound, href: "/alquileres" },
  { label: "Visitas", icon: CalendarClock, href: "/visitas" },
  { label: "Hojas de visita", icon: FileSignature, href: "/hojas" },
  { label: "Contabilidad", icon: Calculator, href: "/contabilidad" },
  { label: "Ajustes", icon: Settings, href: "/ajustes" },
];
