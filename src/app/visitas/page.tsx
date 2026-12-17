"use client";

// Mini-agenda de visitas (citas). Punto de entrada para generar la hoja de
// visita con el inmueble, la fecha y el cliente ya precargados.

import { CalendarClock, CalendarPlus, Check, MapPin, X } from "lucide-react";
import { useState } from "react";
import { CitaEstadoBadge } from "@/components/domain";
import { GenerarHojaButton } from "@/components/hojas/GenerarHojaButton";
import { Button, Card, Empty, Field, Input, Modal, PageBanner, Select } from "@/components/ui";
import { todayISO, uid } from "@/lib/format";
import { fechaHoraf } from "@/lib/hojas";
import { useData } from "@/lib/store";
import { useUI } from "@/components/shell/ui-context";
import type { Cita } from "@/lib/types";

const AGENTE_LOCAL = "00000000-0000-4000-8000-0000000000aa";

export default function VisitasPage() {
  const { db, insert, update } = useData();
  const { userId } = useUI();
  const [nueva, setNueva] = useState(false);

  const hoy = todayISO();
  const citas = [...db.citas].sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora));
  const proximas = citas.filter((c) => c.estado === "pendiente" && c.fecha_hora.slice(0, 10) >= hoy);
  const resto = citas.filter((c) => !(c.estado === "pendiente" && c.fecha_hora.slice(0, 10) >= hoy)).reverse();

  return (
    <>
      <PageBanner title="Visitas" sub="Agenda de visitas a los inmuebles">
        <Button variant="onDark" icon={<CalendarPlus size={16} />} onClick={() => setNueva(true)}>Nueva visita</Button>
      </PageBanner>

      <div className="flex flex-col gap-5">
        <Grupo titulo="Próximas" citas={proximas} vacio="No hay visitas programadas." onEstado={(id, estado) => update("citas", id, { estado })} />
        <Grupo titulo="Pasadas y cerradas" citas={resto} vacio="Todavía no hay visitas registradas." onEstado={(id, estado) => update("citas", id, { estado })} />
      </div>

      {nueva && <NuevaVisita agenteId={userId ?? AGENTE_LOCAL} onClose={() => setNueva(false)} onCrear={(c) => insert("citas", c)} />}
    </>
  );
}

function Grupo({ titulo, citas, vacio, onEstado }: { titulo: string; citas: Cita[]; vacio: string; onEstado: (id: string, estado: Cita["estado"]) => void }) {
  const { db } = useData();
  return (
    <Card title={titulo}>
      {!citas.length ? (
        <Empty icon={<CalendarClock size={28} />} title={vacio} />
      ) : (
        <div className="flex flex-col gap-3">
          {citas.map((c) => {
            const prop = db.properties.find((p) => p.id === c.property_id);
            const contacto = db.contacts.find((x) => x.id === c.contact_id);
            return (
              <div key={c.id} className="flex flex-col gap-3 rounded-xl border border-line p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="num text-sm font-semibold">{fechaHoraf(c.fecha_hora)}</span>
                    <CitaEstadoBadge estado={c.estado} />
                  </div>
                  <p className="mt-0.5 truncate text-sm font-medium">{c.titulo || "Visita"}</p>
                  <p className="inline-flex items-center gap-1 text-xs text-muted"><MapPin size={12} />{prop?.name ?? "Sin inmueble"}{contacto ? ` · ${contacto.name}` : ""}</p>
                  {c.notes && <p className="mt-1 text-xs text-muted">{c.notes}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {c.estado === "pendiente" && (
                    <>
                      <Button size="sm" variant="ghost" icon={<Check size={14} />} onClick={() => onEstado(c.id, "realizada")}>Realizada</Button>
                      <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={() => onEstado(c.id, "cancelada")}>Cancelar</Button>
                    </>
                  )}
                  <GenerarHojaButton inmuebleId={c.property_id} contactoId={c.contact_id} citaId={c.id} fecha={c.fecha_hora} size="sm" variant="secondary" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function NuevaVisita({ agenteId, onClose, onCrear }: { agenteId: string; onClose: () => void; onCrear: (c: Cita) => Promise<void> | void }) {
  const { db } = useData();
  const [property, setProperty] = useState("");
  const [contact, setContact] = useState("");
  const [titulo, setTitulo] = useState("");
  const [fecha, setFecha] = useState(`${todayISO()}T10:00`);
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const guardar = async () => {
    if (!property) return setErr("Elige el inmueble.");
    if (!fecha) return setErr("Indica la fecha y hora.");
    await onCrear({
      id: uid(), property_id: property, contact_id: contact || null, agente_id: agenteId,
      titulo: titulo.trim() || null, fecha_hora: fecha, estado: "pendiente", notes: notes.trim() || null,
    });
    onClose();
  };

  return (
    <Modal open onClose={onClose} title="Nueva visita" footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button onClick={guardar}>Crear visita</Button></>}>
      <div className="flex flex-col gap-4">
        <Field label="Inmueble *">
          <Select value={property} onChange={(e) => setProperty(e.target.value)}>
            <option value="">Elige el inmueble</option>
            {db.properties.map((p) => <option key={p.id} value={p.id}>{p.name}{p.city ? ` · ${p.city}` : ""}</option>)}
          </Select>
        </Field>
        <Field label="Cliente (opcional)">
          <Select value={contact} onChange={(e) => setContact(e.target.value)}>
            <option value="">Sin asignar</option>
            {db.contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Título"><Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="p. ej. Visita pareja interesada" /></Field>
        <Field label="Fecha y hora *"><Input type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} /></Field>
        <Field label="Notas"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {err && <p className="rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{err}</p>}
      </div>
    </Modal>
  );
}
