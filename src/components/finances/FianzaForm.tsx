"use client";

import { useState } from "react";
import { todayISO, uid } from "@/lib/format";
import { useData } from "@/lib/store";
import type { Deposit } from "@/lib/types";
import { Button, Field, Input, Modal, Select } from "../ui";

/** Alta y edición de una fianza (tabla deposits). Las devoluciones se hacen desde la lista. */
export function FianzaForm({ initial, onClose }: { initial?: Deposit; onClose: () => void }) {
  const { db, insert, update } = useData();
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [receivedDate, setReceivedDate] = useState(initial?.received_date ?? todayISO());
  const [propertyId, setPropertyId] = useState(initial?.property_id ?? "");
  const [depositedAt, setDepositedAt] = useState(initial?.deposited_at ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    const n = Number(amount);
    if (!amount || !isFinite(n) || n <= 0) return setErr("El importe debe ser mayor que 0.");
    if (!receivedDate) return setErr("Pon la fecha en que se recibió la fianza.");
    setSaving(true);
    setErr(null);
    try {
      const row: Deposit = {
        id: initial?.id ?? uid(),
        property_id: propertyId || null,
        contact_id: initial?.contact_id ?? null,
        amount: n,
        received_date: receivedDate,
        returned_date: initial?.returned_date ?? null,
        returned_amount: initial?.returned_amount ?? null,
        deposited_at: depositedAt.trim() || null,
        notes: notes.trim() || null,
      };
      if (initial) await update("deposits", initial.id, row);
      else await insert("deposits", row);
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
      onClose={onClose}
      title={initial ? "Editar fianza" : "Añadir fianza"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Importe (€) *"><Input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Recibida el *"><Input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} /></Field>
        <Field label="Propiedad" className="sm:col-span-2">
          <Select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
            <option value="">— Sin asignar —</option>
            {[...db.properties].sort((a, b) => a.name.localeCompare(b.name, "es")).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Depositada en" hint="Organismo o cuenta (opcional)"><Input value={depositedAt} onChange={(e) => setDepositedAt(e.target.value)} placeholder="Ej. IVIMA / cuenta ES…" /></Field>
        <Field label="Notas"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. Inquilino, nº contrato…" /></Field>
      </div>
      {err && <p className="mt-4 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{err}</p>}
    </Modal>
  );
}
