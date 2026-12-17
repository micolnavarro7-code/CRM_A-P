"use client";

// Ficha de contacto (propietario, huésped, inquilino o proveedor). Datos y una
// pestaña con su historial de hojas de visita. Por query ?id=…&tab=… para que
// la web se pueda exportar como estática.

import { ArrowLeft, Mail, Phone, User } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { GenerarHojaButton } from "@/components/hojas/GenerarHojaButton";
import { HojasDeContacto } from "@/components/hojas/HojasHistorial";
import { Badge, Card, Empty, Loading, PageBanner, Tabs } from "@/components/ui";
import { useData } from "@/lib/store";

type Tab = "datos" | "hojas";
const TABS: Tab[] = ["datos", "hojas"];

const TIPO_CONTACTO: Record<string, { label: string; cls: string }> = {
  propietario: { label: "Propietario", cls: "bg-[#DBEAFE] text-[#1D4ED8]" },
  huesped: { label: "Huésped", cls: "bg-[#CCFBF1] text-[#0F766E]" },
  inquilino: { label: "Inquilino", cls: "bg-[#EDE9FE] text-[#6D28D9]" },
  proveedor: { label: "Proveedor", cls: "bg-[#FEF3C7] text-[#B45309]" },
};

export default function ContactoFichaPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DesdeUrl />
    </Suspense>
  );
}

function DesdeUrl() {
  const sp = useSearchParams();
  const id = sp.get("id") ?? "";
  const t = sp.get("tab") as Tab | null;
  return <Ficha key={id} id={id} tabInicial={t && TABS.includes(t) ? t : "datos"} />;
}

function Ficha({ id, tabInicial }: { id: string; tabInicial: Tab }) {
  const { db } = useData();
  const [tab, setTab] = useState<Tab>(tabInicial);
  const c = db.contacts.find((x) => x.id === id);

  if (!c) {
    return (
      <Card>
        <Empty icon={<User size={30} />} title="Contacto no encontrado">
          <Link href="/" className="text-blue-brand hover:underline">Volver al Panel</Link>
        </Empty>
      </Card>
    );
  }

  const tipo = TIPO_CONTACTO[c.type] ?? { label: c.type, cls: "bg-[#E5E7EB] text-[#374151]" };
  const filas: [string, string | null][] = [
    ["Tipo", tipo.label],
    ["Categoría", c.category],
    ["Email", c.email],
    ["Teléfono", c.phone],
    ["NIF / DNI", c.nif],
    ["IBAN", c.iban],
    ["Notas", c.notes],
  ];

  return (
    <>
      <Link href="/" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft size={15} /> Panel
      </Link>
      <PageBanner
        title={c.name}
        sub={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            {c.phone && <a href={`tel:${c.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1 hover:underline"><Phone size={14} />{c.phone}</a>}
            {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:underline"><Mail size={14} />{c.email}</a>}
          </span>
        }
      >
        <GenerarHojaButton contactoId={c.id} variant="onDark" />
      </PageBanner>

      <div className="mb-4"><Badge className={tipo.cls}>{tipo.label}</Badge></div>

      <Card>
        <Tabs value={tab} onChange={setTab} items={[{ value: "datos", label: "Datos" }, { value: "hojas", label: "Hojas de visita" }]} />
        {tab === "datos" ? (
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {filas.map(([k, v]) => (
              <div key={k} className="border-b border-line pb-2">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-0.5 font-medium whitespace-pre-wrap">{v || "—"}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <HojasDeContacto contactId={c.id} />
        )}
      </Card>
    </>
  );
}
