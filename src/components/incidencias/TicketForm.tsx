"use client";

import { ImagePlus, X } from "lucide-react";
import { useState } from "react";
import { parcheEstado } from "@/lib/incidencias";
import { todayISO, uid } from "@/lib/format";
import { fileToPhoto } from "@/lib/photo";
import { useData } from "@/lib/store";
import type { Ticket, Transaction } from "@/lib/types";
import { TICKET_CATEGORIES, TICKET_CATEGORY, TICKET_STATUS, TICKET_STATUSES } from "../domain";
import { Button, Field, Input, Modal, Select } from "../ui";

const PRIORIDADES: Ticket["priority"][] = ["baja", "media", "alta"];
const PRIORIDAD_LABEL: Record<Ticket["priority"], string> = { baja: "Baja", media: "Media", alta: "Alta" };

/** Alta y edición de una incidencia. */
export function TicketForm({ initial, defaultPropertyId, onClose }: { initial?: Ticket; defaultPropertyId?: string; onClose: () => void }) {
  const { db, insert, update, remove } = useData();
  const pisos = db.properties;
  const proveedores = db.contacts.filter((c) => c.type === "proveedor");

  const [t, setT] = useState<Ticket>(() =>
    initial ?? {
      id: uid(), property_id: defaultPropertyId ?? pisos[0]?.id ?? "", room_id: null, provider_id: null,
      title: "", description: null, category: "otros", status: "abierta", priority: "media",
      assignee: null, origin: "interno", photos: [], cost: null, opened_at: todayISO(), closed_at: null, transaction_id: null,
    },
  );
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Ticket>(k: K, v: Ticket[K]) => setT((x) => ({ ...x, [k]: v }));
  const rooms = db.rooms.filter((r) => r.property_id === t.property_id);

  async function addFotos(files: FileList | null) {
    if (!files?.length) return;
    try {
      const nuevas = await Promise.all([...files].slice(0, 4).map(fileToPhoto));
      setT((x) => ({ ...x, photos: [...x.photos, ...nuevas].slice(0, 6) }));
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function save() {
    if (!t.property_id) return setErr("Elige el piso.");
    if (!t.title.trim()) return setErr("Ponle un título a la incidencia.");
    setSaving(true);
    setErr(null);
    try {
      const base: Ticket = {
        ...t,
        title: t.title.trim(),
        description: t.description?.trim() || null,
        assignee: t.assignee?.trim() || null,
        room_id: rooms.some((r) => r.id === t.room_id) ? t.room_id : null,
        ...parcheEstado(t.status, t.closed_at ?? todayISO()),
      };
      // Si tiene coste, repercute en la contabilidad como un gasto conciliado ligado a la incidencia.
      const quiereGasto = base.cost != null && base.cost > 0;
      const txId = t.transaction_id ?? uid();
      const row: Ticket = { ...base, transaction_id: quiereGasto ? txId : null };

      if (initial) await update("maintenance_tickets", t.id, row);
      else await insert("maintenance_tickets", row);

      if (quiereGasto) {
        const tx: Transaction = {
          id: txId, property_id: row.property_id, contact_id: row.provider_id,
          kind: "gasto", category: TICKET_CATEGORY[row.category].label, concept: `Incidencia · ${row.title}`,
          amount: row.cost!, date: row.closed_at ?? todayISO(), status: "conciliado", source: "mantenimiento",
          payment_method: "banco", scope: "empresa", partner_id: null, partner_entry: null, has_receipt: false, invoice_ref: null,
        };
        if (t.transaction_id) await update("transactions", txId, tx);
        else await insert("transactions", tx);
      } else if (t.transaction_id) {
        await remove("transactions", t.transaction_id);
      }
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={initial ? "Editar incidencia" : "Nueva incidencia"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Título *" className="sm:col-span-2"><Input value={t.title} onChange={(e) => set("title", e.target.value)} placeholder="Ej. Fuga bajo el fregadero" /></Field>

        <Field label="Piso *">
          <Select value={t.property_id} onChange={(e) => { set("property_id", e.target.value); set("room_id", null); }}>
            {pisos.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Habitación (opcional)">
          <Select value={t.room_id ?? ""} onChange={(e) => set("room_id", e.target.value || null)} disabled={!rooms.length}>
            <option value="">— Todo el piso —</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>

        <Field label="Categoría">
          <Select value={t.category} onChange={(e) => set("category", e.target.value as Ticket["category"])}>
            {TICKET_CATEGORIES.map((c) => <option key={c} value={c}>{TICKET_CATEGORY[c].label}</option>)}
          </Select>
        </Field>
        <Field label="Prioridad">
          <Select value={t.priority} onChange={(e) => set("priority", e.target.value as Ticket["priority"])}>
            {PRIORIDADES.map((p) => <option key={p} value={p}>{PRIORIDAD_LABEL[p]}</option>)}
          </Select>
        </Field>

        <Field label="Estado">
          <Select value={t.status} onChange={(e) => set("status", e.target.value as Ticket["status"])}>
            {TICKET_STATUSES.map((s) => <option key={s} value={s}>{TICKET_STATUS[s].columna}</option>)}
          </Select>
        </Field>
        <Field label="Responsable (interno)"><Input value={t.assignee ?? ""} onChange={(e) => set("assignee", e.target.value)} placeholder="Quién lo lleva" /></Field>

        <Field label="Proveedor asignado">
          <Select value={t.provider_id ?? ""} onChange={(e) => set("provider_id", e.target.value || null)}>
            <option value="">— Sin asignar —</option>
            {proveedores.map((c) => <option key={c.id} value={c.id}>{c.name}{c.category ? ` · ${c.category}` : ""}</option>)}
          </Select>
        </Field>
        {t.status === "resuelta" && (
          <Field label="Coste (€)"><Input type="number" step="0.01" min="0" value={t.cost ?? ""} onChange={(e) => set("cost", e.target.value === "" ? null : Number(e.target.value))} /></Field>
        )}

        <Field label="Descripción" className="sm:col-span-2">
          <textarea value={t.description ?? ""} onChange={(e) => set("description", e.target.value)} rows={3} className="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink outline-none transition placeholder:text-muted focus:border-blue-brand focus:ring-2 focus:ring-blue-brand/15" placeholder="Qué pasa y dónde" />
        </Field>

        <div className="sm:col-span-2">
          <span className="text-[13px] font-medium text-ink-2">Fotos</span>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {t.photos.map((src, i) => (
              <div key={i} className="relative size-20">
                <img src={src} alt={`Foto ${i + 1}`} className="size-20 rounded-lg object-cover" />
                <button type="button" onClick={() => setT((x) => ({ ...x, photos: x.photos.filter((_, j) => j !== i) }))} className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-[#1f2430] text-white" aria-label="Quitar foto"><X size={12} /></button>
              </div>
            ))}
            {t.photos.length < 6 && (
              <label className="grid size-20 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-line text-muted transition hover:border-blue-brand/40 hover:text-blue-brand">
                <ImagePlus size={20} />
                <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFotos(e.target.files)} />
              </label>
            )}
          </div>
        </div>
      </div>
      {err && <p className="mt-4 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{err}</p>}
    </Modal>
  );
}
