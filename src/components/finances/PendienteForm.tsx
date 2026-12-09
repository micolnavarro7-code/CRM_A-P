"use client";

import { useState } from "react";
import { todayISO, uid } from "@/lib/format";
import { TIPO, TIPOS, tipoDe, type TipoPendiente } from "@/lib/pendientes";
import { useData } from "@/lib/store";
import type { Transaction } from "@/lib/types";
import { Button, cx, Field, Input, Modal, Select } from "../ui";

/** Alta y edición de un pendiente (factura por cobrar, gasto por pagar o impuesto). */
export function PendienteForm({ initial, tipoInicial, onClose }: { initial?: Transaction; tipoInicial?: TipoPendiente; onClose: () => void }) {
  const { db, insert, update } = useData();
  const [tipo, setTipo] = useState<TipoPendiente>(initial ? tipoDe(initial) : tipoInicial ?? "gasto");
  const [concept, setConcept] = useState(initial?.concept ?? "");
  const [category, setCategory] = useState(initial?.category ?? "");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [propertyId, setPropertyId] = useState(initial?.property_id ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!concept.trim()) return setErr("Escribe un concepto.");
    const n = Number(amount);
    if (!amount || !isFinite(n) || n <= 0) return setErr("El importe debe ser mayor que 0.");
    if (!date) return setErr("Pon una fecha de vencimiento.");
    setSaving(true);
    setErr(null);
    try {
      const t = TIPO[tipo];
      const row: Transaction = {
        id: initial?.id ?? uid(),
        property_id: propertyId || null,
        contact_id: initial?.contact_id ?? null,
        kind: t.kind,
        // En impuestos la categoría es fija; en gastos se puede matizar.
        category: tipo === "gasto" ? category.trim() || t.category : t.category,
        concept: concept.trim(),
        amount: n,
        date,
        status: "pendiente",
        source: initial?.source ?? "manual",
        // Campos de contabilidad (0008): un pendiente nace como movimiento de
        // empresa por banco; se detalla luego desde Contabilidad.
        payment_method: initial?.payment_method ?? "banco",
        scope: initial?.scope ?? "empresa",
        partner_id: initial?.partner_id ?? null,
        partner_entry: initial?.partner_entry ?? null,
        has_receipt: initial?.has_receipt ?? false,
        invoice_ref: initial?.invoice_ref ?? null,
      };
      if (initial) await update("transactions", initial.id, row);
      else await insert("transactions", row);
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
      title={initial ? "Editar pendiente" : "Añadir pendiente"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <span className="text-[13px] font-medium text-ink-2">Tipo</span>
          <div className="mt-1.5 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo de pendiente">
            {TIPOS.map((t) => (
              <button
                key={t.v}
                type="button"
                role="radio"
                aria-checked={tipo === t.v}
                onClick={() => setTipo(t.v)}
                className={cx(
                  "flex h-10 items-center justify-center rounded-xl border px-2 text-center text-[13px] font-medium transition",
                  tipo === t.v ? "border-blue-brand bg-blue-brand/5 text-ink ring-2 ring-blue-brand/15" : "border-line text-ink-2 hover:border-blue-brand/40",
                )}
              >
                {t.corto}
              </button>
            ))}
          </div>
        </div>

        <Field label="Concepto *" className="sm:col-span-2">
          <Input value={concept} onChange={(e) => setConcept(e.target.value)} placeholder={tipo === "impuesto" ? "Ej. IVA 4T 2026" : tipo === "factura" ? "Ej. Comisión octubre Huertas" : "Ej. Fontanero Malasaña"} />
        </Field>

        <Field label="Importe (€) *"><Input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Vence el *"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>

        {tipo === "gasto" && (
          <Field label="Categoría" hint="Opcional: fontanería, suministros, seguro…"><Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Gasto" /></Field>
        )}
        <Field label="Propiedad" className={tipo === "gasto" ? "" : "sm:col-span-2"}>
          <Select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
            <option value="">— Sin asignar —</option>
            {[...db.properties].sort((a, b) => a.name.localeCompare(b.name, "es")).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
      </div>
      {err && <p className="mt-4 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{err}</p>}
    </Modal>
  );
}
