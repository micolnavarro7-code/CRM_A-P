"use client";

// Hub de Contabilidad: todo lo económico en pestañas.
//   Movimientos (libro) · Pendientes · Incidencias · Mes (liquidación) · Estadísticas
// Lo que se añade en Incidencias (con coste) y en Pendientes repercute en el
// libro de movimientos (tabla transactions).

import { useEffect, useState } from "react";
import { Contabilidad } from "@/components/views/Contabilidad";
import { Estadisticas } from "@/components/views/Estadisticas";
import { Incidencias } from "@/components/views/Incidencias";
import { Mes } from "@/components/views/Mes";
import { Pendientes } from "@/components/views/Pendientes";
import { Tabs } from "@/components/ui";

type Tab = "movimientos" | "pendientes" | "incidencias" | "mes" | "estadisticas";
const TABS: { value: Tab; label: string }[] = [
  { value: "movimientos", label: "Movimientos" },
  { value: "pendientes", label: "Pendientes" },
  { value: "incidencias", label: "Incidencias" },
  { value: "mes", label: "Mes" },
  { value: "estadisticas", label: "Estadísticas" },
];

export default function ContabilidadHub() {
  const [tab, setTab] = useState<Tab>("movimientos");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t") as Tab | null;
    if (t && TABS.some((x) => x.value === t)) setTab(t);
  }, []);
  const change = (v: Tab) => {
    setTab(v);
    window.history.replaceState(null, "", `/contabilidad?t=${v}`);
  };
  return (
    <>
      <Tabs value={tab} onChange={change} items={TABS} />
      {tab === "movimientos" ? <Contabilidad /> : tab === "pendientes" ? <Pendientes /> : tab === "incidencias" ? <Incidencias /> : tab === "mes" ? <Mes /> : <Estadisticas />}
    </>
  );
}
