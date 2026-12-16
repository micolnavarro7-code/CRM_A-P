"use client";

// Enlace público (sin login): un inquilino elige su piso/habitación, describe
// la avería y sube fotos. Crea una incidencia «abierta» de origen público.
// Con Supabase usa el cliente anónimo (política ticket_public_insert); sin
// credenciales, escribe en los datos locales del navegador.

import { CheckCircle2, ImagePlus, Loader2, Wrench, X } from "lucide-react";
import { useEffect, useState } from "react";
import { TICKET_CATEGORIES, TICKET_CATEGORY } from "@/components/domain";
import { Button, Field, Input, Select } from "@/components/ui";
import { todayISO, uid } from "@/lib/format";
import { fileToPhoto } from "@/lib/photo";
import { appendLocalRow, readLocal } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import type { Ticket, TicketCategory } from "@/lib/types";

type PisoPublico = { id: string; name: string; city: string | null; rooms: { id: string; name: string }[] };

export default function Aviso() {
  const [pisos, setPisos] = useState<PisoPublico[] | null>(null);
  const [propertyId, setPropertyId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [categoria, setCategoria] = useState<TicketCategory>("otros");
  const [asunto, setAsunto] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [fotos, setFotos] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Carga de pisos (vista anónima en Supabase o datos locales).
  useEffect(() => {
    (async () => {
      if (supabase) {
        const { data, error } = await supabase.from("v_pisos_publicos").select("*");
        if (error) setErr("No se pudo cargar la lista de pisos.");
        setPisos((data as PisoPublico[]) ?? []);
      } else {
        const db = readLocal();
        const list = (db?.properties ?? [])
          .filter((p) => p.category === "habitaciones" || p.category === "turistico")
          .map((p) => ({ id: p.id, name: p.name, city: p.city, rooms: (db?.rooms ?? []).filter((r) => r.property_id === p.id).map((r) => ({ id: r.id, name: r.name })) }));
        setPisos(list);
      }
      const q = new URLSearchParams(window.location.search).get("piso");
      if (q) setPropertyId(q);
    })();
  }, []);

  const piso = pisos?.find((p) => p.id === propertyId);

  async function addFotos(files: FileList | null) {
    if (!files?.length) return;
    try {
      const nuevas = await Promise.all([...files].slice(0, 4).map(fileToPhoto));
      setFotos((f) => [...f, ...nuevas].slice(0, 4));
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function enviar() {
    if (!propertyId) return setErr("Elige tu piso.");
    if (!asunto.trim()) return setErr("Escribe brevemente qué pasa.");
    setEnviando(true);
    setErr(null);
    const quien = [nombre.trim() && `Avisa: ${nombre.trim()}`, telefono.trim() && `Tel: ${telefono.trim()}`].filter(Boolean).join(" · ");
    const row: Ticket = {
      id: uid(), property_id: propertyId, room_id: roomId || null, provider_id: null,
      title: asunto.trim(), description: [descripcion.trim(), quien].filter(Boolean).join("\n\n") || null,
      category: categoria, status: "abierta", priority: "media", assignee: null, origin: "enlace_publico",
      photos: fotos, cost: null, opened_at: todayISO(), closed_at: null, transaction_id: null,
    };
    try {
      if (supabase) {
        const { error } = await supabase.from("maintenance_tickets").insert(row);
        if (error) throw new Error(error.message);
      } else {
        appendLocalRow("maintenance_tickets", row);
      }
      setEnviado(true);
    } catch (e) {
      setErr(`No se pudo enviar el aviso: ${(e as Error).message}`);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col px-4 py-8">
      <header className="mb-6 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-brand text-white"><Wrench size={20} /></span>
        <div>
          <h1 className="text-xl font-bold">Avisar de una avería</h1>
          <p className="text-sm text-muted">A&P Real Estate · gestión de incidencias</p>
        </div>
      </header>

      {enviado ? (
        <div className="rounded-[var(--radius-card)] bg-card p-8 text-center shadow-[var(--shadow-card)]">
          <CheckCircle2 size={48} className="mx-auto text-[#15803D]" />
          <h2 className="mt-3 text-lg font-semibold">¡Aviso enviado!</h2>
          <p className="mt-1 text-sm text-muted">Lo hemos recibido y nos pondremos con ello lo antes posible. Gracias.</p>
          <Button className="mt-5" onClick={() => { setEnviado(false); setAsunto(""); setDescripcion(""); setFotos([]); setRoomId(""); setCategoria("otros"); }}>Enviar otro aviso</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-[var(--radius-card)] bg-card p-5 shadow-[var(--shadow-card)]">
          {pisos === null ? (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted"><Loader2 size={16} className="animate-spin" /> Cargando…</p>
          ) : (
            <>
              <Field label="Tu piso *">
                <Select value={propertyId} onChange={(e) => { setPropertyId(e.target.value); setRoomId(""); }}>
                  <option value="">Elige tu piso</option>
                  {pisos.map((p) => <option key={p.id} value={p.id}>{p.name}{p.city ? ` · ${p.city}` : ""}</option>)}
                </Select>
              </Field>
              {!!piso?.rooms.length && (
                <Field label="Tu habitación (si aplica)">
                  <Select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                    <option value="">— No lo sé / todo el piso —</option>
                    {piso.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </Select>
                </Field>
              )}
              <Field label="Tipo de avería">
                <Select value={categoria} onChange={(e) => setCategoria(e.target.value as TicketCategory)}>
                  {TICKET_CATEGORIES.map((c) => <option key={c} value={c}>{TICKET_CATEGORY[c].label}</option>)}
                </Select>
              </Field>
              <Field label="¿Qué pasa? *"><Input value={asunto} onChange={(e) => setAsunto(e.target.value)} placeholder="Ej. No sale agua caliente" /></Field>
              <Field label="Cuéntanos más (opcional)">
                <textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)} rows={3} className="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm outline-none focus:border-blue-brand focus:ring-2 focus:ring-blue-brand/15" placeholder="Desde cuándo, en qué estancia…" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tu nombre"><Input value={nombre} onChange={(e) => setNombre(e.target.value)} /></Field>
                <Field label="Tu teléfono"><Input type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} /></Field>
              </div>

              <div>
                <span className="text-[13px] font-medium text-ink-2">Fotos (opcional)</span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {fotos.map((src, i) => (
                    <div key={i} className="relative size-20">
                      <img src={src} alt={`Foto ${i + 1}`} className="size-20 rounded-lg object-cover" />
                      <button type="button" onClick={() => setFotos((f) => f.filter((_, j) => j !== i))} className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-[#1f2430] text-white" aria-label="Quitar foto"><X size={12} /></button>
                    </div>
                  ))}
                  {fotos.length < 4 && (
                    <label className="grid size-20 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-line text-muted hover:border-blue-brand/40 hover:text-blue-brand">
                      <ImagePlus size={20} />
                      <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFotos(e.target.files)} />
                    </label>
                  )}
                </div>
              </div>

              {err && <p className="rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{err}</p>}
              <Button onClick={enviar} disabled={enviando} className="mt-1">{enviando ? "Enviando…" : "Enviar aviso"}</Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
