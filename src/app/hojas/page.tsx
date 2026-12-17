"use client";

// Listado de hojas de visita: filtros (inmueble, agente, estado, fechas),
// buscador por nombre o DNI del firmante y acceso al detalle. Arriba, los
// avisos de protección de honorarios pendientes de revisar.

import { Plus, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { HOJA_ESTADO, HOJA_ESTADOS, hojaUrl } from "@/components/domain";
import { HojasTable } from "@/components/hojas/HojasTable";
import { GenerarHojaButton } from "@/components/hojas/GenerarHojaButton";
import { Button, Card, FilterChip, Field, Input, PageBanner, Select } from "@/components/ui";
import { avisosProteccionHonorarios, filtrarHojas, type FiltroHojas } from "@/lib/hojas";
import { useData } from "@/lib/store";
import { useUI } from "@/components/shell/ui-context";
import type { HojaEstado } from "@/lib/types";

export default function HojasPage() {
  const { db } = useData();
  const { userId, userEmail } = useUI();
  const [estado, setEstado] = useState<HojaEstado | "todas">("todas");
  const [inmueble, setInmueble] = useState("");
  const [agente, setAgente] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [texto, setTexto] = useState("");

  const inmuebles = useMemo(
    () => [...new Map(db.hojas_visita.filter((h) => h.inmueble_id).map((h) => [h.inmueble_id!, db.properties.find((p) => p.id === h.inmueble_id)?.name ?? h.inmueble_id!])).entries()],
    [db.hojas_visita, db.properties],
  );
  const agentes = useMemo(() => [...new Set(db.hojas_visita.map((h) => h.agente_id))], [db.hojas_visita]);
  const agenteLabel = (id: string) => (id === userId ? userEmail ?? "Yo" : `Agente ${id.slice(0, 6)}`);

  const filtro: FiltroHojas = { estado, inmueble: inmueble || undefined, agente: agente || undefined, desde: desde || undefined, hasta: hasta || undefined, texto: texto || undefined };
  const hojas = filtrarHojas(db, filtro).sort((a, b) => (b.numero ?? "").localeCompare(a.numero ?? ""));
  const avisos = avisosProteccionHonorarios(db);
  const contar = (e: HojaEstado | "todas") => (e === "todas" ? db.hojas_visita.length : db.hojas_visita.filter((h) => h.estado === e).length);

  return (
    <>
      <PageBanner title="Hojas de visita" sub="Hojas firmadas de las visitas a los inmuebles">
        <Link href="/hojas/nueva"><Button variant="onDark" icon={<Plus size={16} />}>Nueva hoja</Button></Link>
      </PageBanner>

      {avisos.length > 0 && (
        <Card className="mb-4 border border-[#F6D3DA] !bg-rosa">
          <div className="flex items-start gap-3">
            <ShieldAlert size={20} className="mt-0.5 shrink-0 text-[#b54848]" />
            <div className="text-sm">
              <p className="font-semibold text-[#b54848]">Protección de honorarios · {avisos.length} {avisos.length === 1 ? "aviso" : "avisos"}</p>
              {avisos.slice(0, 5).map((a, i) => (
                <p key={i} className="mt-1 text-ink-2">
                  <Link href={hojaUrl(a.hoja.id)} className="font-medium text-blue-brand hover:underline">{a.hoja.numero}</Link> · {a.firmante.nombre} figura ahora como {a.via} de {a.inmueble?.name ?? "el inmueble"}.
                </p>
              ))}
            </div>
          </div>
        </Card>
      )}

      <div className="mb-4 flex flex-col gap-3">
        <div className="scroll-thin -mx-1 flex gap-2 overflow-x-auto px-1">
          <FilterChip active={estado === "todas"} count={contar("todas")} onClick={() => setEstado("todas")}>Todas</FilterChip>
          {HOJA_ESTADOS.map((e) => (
            <FilterChip key={e} active={estado === e} count={contar(e)} onClick={() => setEstado(e)}>{HOJA_ESTADO[e].label}</FilterChip>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Inmueble">
            <Select value={inmueble} onChange={(e) => setInmueble(e.target.value)}>
              <option value="">Todos</option>
              {inmuebles.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </Select>
          </Field>
          {agentes.length > 1 && (
            <Field label="Agente">
              <Select value={agente} onChange={(e) => setAgente(e.target.value)}>
                <option value="">Todos</option>
                {agentes.map((id) => <option key={id} value={id}>{agenteLabel(id)}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Desde"><Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Field>
          <Field label="Hasta"><Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Field>
          <Field label="Buscar" className="sm:col-span-2 lg:col-span-4">
            <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre, DNI o nº de hoja" />
          </Field>
        </div>
      </div>

      <Card className="!p-0">
        <div className="p-2 sm:p-3">
          <HojasTable hojas={hojas} />
        </div>
      </Card>

      {!db.hojas_visita.length && (
        <div className="mt-4 flex justify-center">
          <GenerarHojaButton>Crear la primera hoja</GenerarHojaButton>
        </div>
      )}
    </>
  );
}
