"use client";

// Hub de Alquileres: Pisos · Inquilinos · Contratos (pestañas).

import { DoorOpen, FileSignature, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Contratos } from "@/components/views/Contratos";
import { Inquilinos } from "@/components/views/Inquilinos";
import { Pisos } from "@/components/views/Pisos";
import { SectionTabs } from "@/components/ui";

type Tab = "pisos" | "inquilinos" | "contratos";
const TABS = [
  { value: "pisos" as const, label: "Pisos", icon: <DoorOpen size={16} /> },
  { value: "inquilinos" as const, label: "Inquilinos", icon: <Users size={16} /> },
  { value: "contratos" as const, label: "Contratos", icon: <FileSignature size={16} /> },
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
      <SectionTabs value={tab} onChange={change} items={TABS} />
      {tab === "pisos" ? <Pisos /> : tab === "inquilinos" ? <Inquilinos /> : <Contratos />}
    </>
  );
}
