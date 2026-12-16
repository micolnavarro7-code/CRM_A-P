"use client";

import { Mail, Pencil, Phone, Plus, Trash2, Wrench } from "lucide-react";
import { useState } from "react";
import { uid } from "@/lib/format";
import { useData } from "@/lib/store";
import type { Contact } from "@/lib/types";
import { Button, Empty, Field, Input, Modal } from "../ui";

/** Agenda de proveedores: alta, edición y baja de contactos de tipo «proveedor». */
export function ProviderAgenda({ onClose }: { onClose: () => void }) {
  const { db, insert, update, remove } = useData();
  const proveedores = db.contacts.filter((c) => c.type === "proveedor").sort((a, b) => a.name.localeCompare(b.name, "es"));
  const [edit, setEdit] = useState<Contact | null>(null);
  const usados = (id: string) => db.maintenance_tickets.filter((t) => t.provider_id === id).length;

  return (
    <Modal open onClose={onClose} title="Agenda de proveedores" footer={<Button variant="secondary" icon={<Plus size={16} />} onClick={() => setEdit(nuevo())}>Nuevo proveedor</Button>}>
      {proveedores.length === 0 ? (
        <Empty icon={<Wrench size={32} />} title="Sin proveedores todavía">Añade fontaneros, electricistas y demás para asignarlos a las incidencias.</Empty>
      ) : (
        <ul className="flex flex-col gap-2">
          {proveedores.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-xl border border-line bg-card p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#DBEAFE] text-[#1D4ED8]"><Wrench size={16} /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{c.name}{c.category && <span className="text-sm font-normal text-muted"> · {c.category}</span>}</p>
                <div className="flex flex-wrap gap-x-3 text-xs text-muted">
                  {c.phone && <a href={`tel:${c.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1 hover:text-blue-brand"><Phone size={11} />{c.phone}</a>}
                  {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:text-blue-brand"><Mail size={11} />{c.email}</a>}
                </div>
              </div>
              <button type="button" onClick={() => setEdit(c)} className="rounded-lg p-1.5 text-muted hover:bg-page hover:text-blue-brand" aria-label={`Editar ${c.name}`}><Pencil size={15} /></button>
              <button
                type="button"
                onClick={() => { if (confirm(`¿Eliminar a ${c.name}?${usados(c.id) ? ` Está en ${usados(c.id)} incidencia(s); quedarán sin proveedor.` : ""}`)) remove("contacts", c.id); }}
                className="rounded-lg p-1.5 text-muted hover:bg-gasto/10 hover:text-[#b54848]"
                aria-label={`Eliminar ${c.name}`}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {edit && <ProviderForm initial={edit} onSave={async (c, isNew) => { isNew ? await insert("contacts", c) : await update("contacts", c.id, c); setEdit(null); }} onClose={() => setEdit(null)} />}
    </Modal>
  );
}

const nuevo = (): Contact => ({ id: uid(), type: "proveedor", name: "", email: null, phone: null, nif: null, iban: null, category: null, notes: null });

function ProviderForm({ initial, onSave, onClose }: { initial: Contact; onSave: (c: Contact, isNew: boolean) => void; onClose: () => void }) {
  const isNew = !initial.name;
  const [c, setC] = useState<Contact>(initial);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof Contact>(k: K, v: Contact[K]) => setC((x) => ({ ...x, [k]: v }));

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? "Nuevo proveedor" : `Editar ${initial.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => (c.name.trim() ? onSave({ ...c, name: c.name.trim(), category: c.category?.trim() || null, phone: c.phone?.trim() || null, email: c.email?.trim() || null }, isNew) : setErr("Escribe el nombre."))}>Guardar</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre *" className="sm:col-span-2"><Input value={c.name} onChange={(e) => set("name", e.target.value)} placeholder="Ej. Fontanería Rápida SL" /></Field>
        <Field label="Oficio" className="sm:col-span-2"><Input value={c.category ?? ""} onChange={(e) => set("category", e.target.value)} placeholder="Fontanería, Electricidad…" /></Field>
        <Field label="Teléfono"><Input type="tel" value={c.phone ?? ""} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="Email"><Input type="email" value={c.email ?? ""} onChange={(e) => set("email", e.target.value)} /></Field>
      </div>
      {err && <p className="mt-4 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{err}</p>}
    </Modal>
  );
}
