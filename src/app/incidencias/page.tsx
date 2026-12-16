"use client";

// Incidencias: tablero kanban de mantenimiento con 4 columnas y arrastrar y
// soltar. Filtros por piso, responsable y tipo; histórico de resueltas.

import { Check, Link2, Plus, Wrench } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ProviderAgenda } from "@/components/incidencias/ProviderAgenda";
import { TicketForm } from "@/components/incidencias/TicketForm";
import { fichaUrl, TICKET_CATEGORY, TICKET_ORIGIN, TICKET_STATUS, TICKET_STATUSES } from "@/components/domain";
import { Button, Card, cx, PageBanner, Select } from "@/components/ui";
import { contadorInc, diasAbierta, estaParada, incidenciasVisibles, parcheEstado, porColumna, type FiltroInc } from "@/lib/incidencias";
import { useData } from "@/lib/store";
import type { Ticket, TicketStatus } from "@/lib/types";

export default function Incidencias() {
  const { db, update } = useData();
  const [filtro, setFiltro] = useState<FiltroInc>({ piso: "", responsable: "", categoria: "" });
  const [verHistorico, setVerHistorico] = useState(false);
  const [form, setForm] = useState<{ t?: Ticket } | null>(null);
  const [agenda, setAgenda] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const pisos = db.properties;
  const responsables = useMemo(() => [...new Set(db.maintenance_tickets.map((t) => t.assignee).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, "es")), [db.maintenance_tickets]);

  const visibles = useMemo(() => incidenciasVisibles(db, filtro, verHistorico), [db, filtro, verHistorico]);
  const cols = porColumna(visibles);
  const cont = contadorInc(visibles);

  function mover(id: string, status: TicketStatus) {
    const t = db.maintenance_tickets.find((x) => x.id === id);
    if (t && t.status !== status) update("maintenance_tickets", id, parcheEstado(status, t.closed_at ?? undefined));
  }

  async function copiarEnlace() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/aviso`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {}
  }

  return (
    <>
      <PageBanner title="Incidencias" sub={`${cont.sinResolver} sin resolver · ${cont.paradas} paradas más de 5 días`}>
        <Button variant="onDark" icon={<Link2 size={16} />} onClick={copiarEnlace}>{copiado ? "¡Enlace copiado!" : "Enlace público"}</Button>
        <Button variant="onDark" icon={<Wrench size={16} />} onClick={() => setAgenda(true)}>Proveedores</Button>
        <Button icon={<Plus size={16} />} onClick={() => setForm({})}>Nueva incidencia</Button>
      </PageBanner>

      {/* Filtros */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select value={filtro.piso} onChange={(e) => setFiltro((f) => ({ ...f, piso: e.target.value }))} className="sm:w-52" aria-label="Piso">
          <option value="">Todos los pisos</option>
          {pisos.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Select value={filtro.categoria} onChange={(e) => setFiltro((f) => ({ ...f, categoria: e.target.value }))} className="sm:w-52" aria-label="Tipo">
          <option value="">Todos los tipos</option>
          {Object.entries(TICKET_CATEGORY).map(([v, c]) => <option key={v} value={v}>{c.label}</option>)}
        </Select>
        <Select value={filtro.responsable} onChange={(e) => setFiltro((f) => ({ ...f, responsable: e.target.value }))} className="sm:w-52" aria-label="Responsable" disabled={!responsables.length}>
          <option value="">Todos los responsables</option>
          {responsables.map((r) => <option key={r} value={r}>{r}</option>)}
        </Select>
        <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" checked={verHistorico} onChange={(e) => setVerHistorico(e.target.checked)} className="size-4 accent-[#3b82f6]" />
          Ver histórico (resueltas +30 días)
        </label>
      </div>

      {/* Tablero */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {TICKET_STATUSES.map((s) => {
          const st = TICKET_STATUS[s];
          return (
            <div
              key={s}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => { if (drag) { mover(drag, s); setDrag(null); } }}
              className="flex min-h-24 flex-col gap-2 rounded-[var(--radius-card)] bg-page/60 p-2"
            >
              <div className="flex items-center gap-2 px-1 py-1">
                <span className="size-2.5 rounded-full" style={{ background: st.color }} />
                <h2 className="text-sm font-semibold">{st.columna}</h2>
                <span className="num text-xs text-muted">{cols[s].length}</span>
              </div>
              {cols[s].map((t) => (
                <TicketCard key={t.id} t={t} onEdit={() => setForm({ t })} onMove={(ns) => mover(t.id, ns)} onDragStart={() => setDrag(t.id)} />
              ))}
              {!cols[s].length && <p className="px-2 py-6 text-center text-xs text-muted">Sin incidencias</p>}
            </div>
          );
        })}
      </div>

      {form && <TicketForm initial={form.t} onClose={() => setForm(null)} />}
      {agenda && <ProviderAgenda onClose={() => setAgenda(false)} />}
    </>
  );
}

function TicketCard({ t, onEdit, onMove, onDragStart }: { t: Ticket; onEdit: () => void; onMove: (s: TicketStatus) => void; onDragStart: () => void }) {
  const { db } = useData();
  const piso = db.properties.find((p) => p.id === t.property_id);
  const room = t.room_id ? db.rooms.find((r) => r.id === t.room_id) : null;
  const prov = t.provider_id ? db.contacts.find((c) => c.id === t.provider_id) : null;
  const dias = diasAbierta(t);
  const parada = estaParada(t);
  const cat = TICKET_CATEGORY[t.category];
  const prioridad = { baja: "#9CA3AF", media: "#F59E0B", alta: "#b54848" }[t.priority];

  return (
    <article
      draggable
      onDragStart={onDragStart}
      onClick={onEdit}
      className="cursor-pointer rounded-xl border border-line bg-card p-3 shadow-sm transition hover:shadow-[var(--shadow-card)]"
    >
      <div className="flex items-start gap-2">
        <span className="mt-1 size-2 shrink-0 rounded-full" style={{ background: prioridad }} title={`Prioridad ${t.priority}`} />
        <p className="flex-1 text-sm font-medium">{t.title}</p>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium", cat.cls)}>{cat.label}</span>
        {t.origin === "enlace_publico" && <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium", TICKET_ORIGIN.enlace_publico.cls)}>{TICKET_ORIGIN.enlace_publico.label}</span>}
      </div>
      <p className="mt-1.5 truncate text-xs text-muted">
        {piso ? <Link href={fichaUrl(piso.id, "habitaciones")} onClick={(e) => e.stopPropagation()} className="hover:text-blue-brand">{piso.name}</Link> : "—"}
        {room && <> · {room.name}</>}
      </p>
      {prov && <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-ink-2"><Wrench size={11} className="text-muted" />{prov.name}</p>}

      {/* Barra de progreso según estado */}
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-page">
        <div className="h-full rounded-full" style={{ width: `${TICKET_STATUS[t.status].progreso * 100}%`, background: TICKET_STATUS[t.status].color }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className={cx("text-[11px]", parada ? "font-semibold text-[#b54848]" : "text-muted")}>
          {t.status === "resuelta" ? "Resuelta" : `${dias} ${dias === 1 ? "día" : "días"} abierta`}
        </span>
        {/* Mover de columna (teclado / móvil, donde arrastrar no va bien) */}
        <select
          value={t.status}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onMove(e.target.value as TicketStatus)}
          className="num rounded-md border border-line bg-card px-1.5 py-0.5 text-[11px] text-ink-2 outline-none"
          aria-label="Mover a"
        >
          {TICKET_STATUSES.map((s) => <option key={s} value={s}>{TICKET_STATUS[s].columna}</option>)}
        </select>
      </div>
    </article>
  );
}
