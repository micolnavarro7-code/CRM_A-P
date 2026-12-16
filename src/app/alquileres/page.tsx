"use client";

// Hub de Alquileres: Pisos · Inquilinos · Contratos (pestañas).

import { useEffect, useState } from "react";
import { Contratos } from "@/components/views/Contratos";
import { Inquilinos } from "@/components/views/Inquilinos";
import { Pisos } from "@/components/views/Pisos";
import { Tabs } from "@/components/ui";

type Tab = "pisos" | "inquilinos" | "contratos";
const TABS: { value: Tab; label: string }[] = [
  { value: "pisos", label: "Pisos" },
  { value: "inquilinos", label: "Inquilinos" },
  { value: "contratos", label: "Contratos" },
];

export default function AlquileresHub() {
  const [tab, setTab] = useState<Tab>("pisos");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t") as Tab | null;
    if (t && TABS.some((x) => x.value === t)) setTab(t);
  }, []);
  const change = (v: Tab) => {
    setTab(v);
    window.history.replaceState(null, "", `/alquileres?t=${v}`);
  };
  return (
    <>
      <Tabs value={tab} onChange={change} items={TABS} />
      {tab === "pisos" ? <Pisos /> : tab === "inquilinos" ? <Inquilinos /> : <Contratos />}
    </>
  );
}
