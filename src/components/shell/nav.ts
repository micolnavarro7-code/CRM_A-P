import { Calculator, CalendarCheck, FileSignature, KeyRound, LayoutDashboard, Receipt, Settings, TrendingUp, Users, Wrench, type LucideIcon } from "lucide-react";
import type { Category } from "@/lib/types";
import { CATEGORIES, CATEGORY } from "../domain";

export type NavItem = { label: string; icon: LucideIcon; href: string; category?: Category };

// Las categorías son secciones del Panel: enlazan a su ancla (/#turistico…).
export const NAV: NavItem[] = [
  { label: "Panel", icon: LayoutDashboard, href: "/" },
  ...CATEGORIES.map((c) => ({ label: CATEGORY[c].nav, icon: CATEGORY[c].icon, href: `/#${c}`, category: c })),
  { label: "Alquileres", icon: KeyRound, href: "/alquileres" },
  { label: "Inquilinos", icon: Users, href: "/inquilinos" },
  { label: "Contratos", icon: FileSignature, href: "/contratos" },
  { label: "Incidencias", icon: Wrench, href: "/incidencias" },
  { label: "Panel del mes", icon: CalendarCheck, href: "/liquidacion" },
  { label: "Estadísticas", icon: TrendingUp, href: "/estadisticas" },
  { label: "Pendientes", icon: Receipt, href: "/pendientes" },
  { label: "Contabilidad", icon: Calculator, href: "/contabilidad" },
  { label: "Ajustes", icon: Settings, href: "/ajustes" },
];
