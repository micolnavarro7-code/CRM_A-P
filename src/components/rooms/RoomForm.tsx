"use client";

import { useState } from "react";
import { addMonths, eurf, toggleMes, todayISO, uid, yearOf } from "@/lib/format";
import { useData } from "@/lib/store";
import type { Room, RoomStatus, UtilityKey, UtilityPayer } from "@/lib/types";
import { CONTRACT_STATUS, CONTRACT_STATUSES, contratoHecho, ROOM_STATUS, ROOM_STATUSES, UTILITY_KEYS, UTILITY_LABEL, UTILITY_PAYER_LABEL, UTILITY_PAYERS } from "../domain";
import { MonthlyToggles } from "../payments/MonthlyToggles";
import { Button, Checkbox, cx, Field, Input, Modal, Select, YearNav } from "../ui";

const numOrNull = (v: string) => (v === "" ? null : Number(v));

/**
 * Alta y edición de una habitación (o del contrato del piso entero, en modo
 * `convencional`). `status` fuerza el estado inicial (p. ej. «Alquilar» sobre
 * una unidad libre).
 */
export function RoomForm({ propertyId, initial, status, defaultName, convencional = false, onClose }: { propertyId: string; initial?: Room; status?: RoomStatus; defaultName?: string; convencional?: boolean; onClose: () => void }) {
  const { insert, update } = useData();
  const [r, setR] = useState<Room>(() => ({
    ...(initial ?? {
      id: uid(), property_id: propertyId, name: defaultName ?? "", status: "libre", rent: 0, size_m2: null,
      private_bath: false, tenant_name: null, tenant_phone: null, tenant_email: null, tenant_document: null, co_tenants: [],
      contract_done: false, contract_status: "sin_firmar", start_date: null, end_date: null, ipc_update: false, ipc_date: null,
      rent_paid: [], rent_invoiced: [], renewal_done_for: null,
      deposit: null, deposit_date: null, deposit_returned_date: null, duration_months: null,
      occupants: null, pets: false, extra_charges: null, utilities: {}, notes: null,
    }),
    ...(status ? { status } : {}),
  }));
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [year, setYear] = useState(yearOf(todayISO()));
  const set = <K extends keyof Room>(k: K, v: Room[K]) => setR((x) => ({ ...x, [k]: v }));
  // En convencional, el fin de contrato se deriva de la entrada + la duración.
  const aplicarPlazo = (x: Room): Room =>
    convencional && x.start_date && x.duration_months && x.duration_months > 0 ? { ...x, end_date: addMonths(x.start_date, x.duration_months) } : x;
  const setInicio = (v: string | null) => setR((x) => aplicarPlazo({ ...x, start_date: v }));
  const setDuracion = (v: number | null) => setR((x) => aplicarPlazo({ ...x, duration_months: v }));
  const setUtility = (k: UtilityKey, v: UtilityPayer | "") =>
    setR((x) => {
      const u = { ...x.utilities };
      if (v === "") delete u[k];
      else u[k] = v;
      return { ...x, utilities: u };
    });
  const ocupada = r.status !== "libre";

  async function save() {
    const nombre = r.name.trim() || (convencional ? "Piso completo" : "");
    if (!nombre) return setErr("Ponle un nombre a la habitación.");
    if (r.status === "alquilada" && !r.tenant_name?.trim()) return setErr("Escribe el nombre del inquilino.");
    if (ocupada && r.start_date && r.end_date && r.end_date < r.start_date) return setErr("El fin de contrato no puede ser anterior a la entrada.");
    setSaving(true);
    setErr(null);
    try {
      // Al dejarla libre se borran los datos del inquilino, su contrato y sus pagos.
      const coNombre = r.co_tenants?.[0]?.name?.trim();
      const row: Room = ocupada
        ? {
            ...r,
            name: nombre,
            tenant_name: r.tenant_name?.trim() || null,
            tenant_phone: r.tenant_phone?.trim() || null,
            tenant_email: r.tenant_email?.trim() || null,
            tenant_document: r.tenant_document?.trim() || null,
            co_tenants: coNombre ? [{ name: coNombre, phone: r.co_tenants[0].phone?.trim() || null }] : [],
            // contract_done (hecho/pendiente) deriva siempre del estado del contrato.
            contract_done: contratoHecho(r.contract_status),
            ipc_date: r.ipc_update ? r.ipc_date : null,
            notes: r.notes?.trim() || null,
          }
        : {
            ...r, name: nombre, tenant_name: null, tenant_phone: null, tenant_email: null, tenant_document: null, co_tenants: [],
            contract_done: false, contract_status: "sin_firmar", start_date: null, end_date: null, ipc_update: false, ipc_date: null,
            rent_paid: [], rent_invoiced: [], renewal_done_for: null,
            deposit: null, deposit_date: null, deposit_returned_date: null, duration_months: null,
            occupants: null, pets: false, extra_charges: null, utilities: {}, notes: r.notes?.trim() || null,
          };
      if (initial) await update("rooms", r.id, row);
      else await insert("rooms", row);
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
      title={initial ? `Editar ${initial.name}` : convencional ? "Registrar alquiler convencional" : "Agregar habitación"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {convencional ? (
          <p className="rounded-xl bg-blue-brand/5 px-3 py-2 text-[13px] text-ink-2 sm:col-span-2">
            Alquiler del <strong>piso completo</strong> a un solo inquilino, con un único contrato.
          </p>
        ) : (
          <Field label="Nombre *" className="sm:col-span-2"><Input value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Ej. Habitación 1 · exterior" /></Field>
        )}

        <div className="sm:col-span-2">
          <span className="text-[13px] font-medium text-ink-2">Estado</span>
          <div className="mt-1.5 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Estado">
            {ROOM_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={r.status === s}
                onClick={() => set("status", s)}
                className={cx(
                  "flex h-10 items-center justify-center gap-2 rounded-xl border text-sm font-medium transition",
                  r.status === s ? "border-blue-brand bg-blue-brand/5 text-ink ring-2 ring-blue-brand/15" : "border-line text-ink-2 hover:border-blue-brand/40",
                )}
              >
                <span className="size-2.5 rounded-full" style={{ background: ROOM_STATUS[s].color }} />
                {ROOM_STATUS[s].label}
              </button>
            ))}
          </div>
        </div>

        <Field label="Renta (€ /mes)"><Input type="number" step="0.01" min="0" value={r.rent || ""} onChange={(e) => set("rent", Number(e.target.value || 0))} /></Field>
        <Field label={convencional ? "Superficie (m²)" : "Tamaño (m²)"}><Input type="number" step="0.5" min="0" value={r.size_m2 ?? ""} onChange={(e) => set("size_m2", numOrNull(e.target.value))} /></Field>
        {!convencional && (
          <div className="sm:col-span-2">
            <Checkbox label="Baño privado" checked={r.private_bath} onChange={(v) => set("private_bath", v)} />
          </div>
        )}

        {ocupada && (
          <div className="grid gap-4 rounded-2xl border border-line bg-page/50 p-4 sm:col-span-2 sm:grid-cols-2">
            <p className="text-sm font-semibold sm:col-span-2">Inquilino</p>
            <Field label={r.status === "alquilada" ? "Inquilino *" : "Inquilino"}>
              <Input value={r.tenant_name ?? ""} onChange={(e) => set("tenant_name", e.target.value)} />
            </Field>
            <Field label="Teléfono">
              <Input type="tel" value={r.tenant_phone ?? ""} onChange={(e) => set("tenant_phone", e.target.value)} placeholder="Ej. 612 345 678" />
            </Field>
            <Field label="Email"><Input type="email" value={r.tenant_email ?? ""} onChange={(e) => set("tenant_email", e.target.value)} placeholder="inquilino@correo.com" /></Field>
            <Field label="Documento (DNI/NIE)"><Input value={r.tenant_document ?? ""} onChange={(e) => set("tenant_document", e.target.value)} /></Field>
            <Field label="Co-titular (opcional)"><Input value={r.co_tenants?.[0]?.name ?? ""} onChange={(e) => set("co_tenants", e.target.value ? [{ name: e.target.value, phone: r.co_tenants?.[0]?.phone ?? null }] : [])} placeholder="Segundo firmante" /></Field>
            <Field label="Teléfono co-titular"><Input type="tel" value={r.co_tenants?.[0]?.phone ?? ""} onChange={(e) => set("co_tenants", r.co_tenants?.[0]?.name ? [{ name: r.co_tenants[0].name, phone: e.target.value || null }] : [])} /></Field>

            <p className="mt-1 text-sm font-semibold sm:col-span-2">Contrato</p>
            <Field label="Estado del contrato">
              <Select value={r.contract_status} onChange={(e) => set("contract_status", e.target.value as Room["contract_status"])}>
                {CONTRACT_STATUSES.map((s) => <option key={s} value={s}>{CONTRACT_STATUS[s].label}</option>)}
              </Select>
            </Field>
            <Field label="" className="justify-end">
              <p className="text-xs text-muted">La renta del contrato es la {convencional ? "del piso" : "de la habitación"} ({r.rent ? `${eurf(r.rent)} /mes` : "sin indicar"}).</p>
            </Field>
            <Field label="Inicio del contrato"><Input type="date" value={r.start_date ?? ""} onChange={(e) => setInicio(e.target.value || null)} /></Field>
            <Field label="Fin del contrato" hint={convencional ? "Se calcula con la duración; puedes ajustarlo." : undefined}>
              <Input type="date" value={r.end_date ?? ""} onChange={(e) => set("end_date", e.target.value || null)} />
            </Field>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Checkbox label="El contrato se actualiza por IPC" checked={r.ipc_update} onChange={(v) => set("ipc_update", v)} />
              {r.ipc_update && (
                <Field label="Próxima revisión de IPC" className="sm:max-w-xs"><Input type="date" value={r.ipc_date ?? ""} onChange={(e) => set("ipc_date", e.target.value || null)} /></Field>
              )}
            </div>

            {convencional && (
              <>
                <Field label="Duración del contrato (meses)" hint="LAU: 5 años = 60 meses">
                  <Input type="number" min="0" step="1" value={r.duration_months ?? ""} onChange={(e) => setDuracion(numOrNull(e.target.value))} placeholder="Ej. 60" />
                </Field>
                <Field label="Nº de ocupantes">
                  <Input type="number" min="0" step="1" value={r.occupants ?? ""} onChange={(e) => set("occupants", numOrNull(e.target.value))} placeholder="Ej. 3" />
                </Field>
                <div className="flex items-end pb-2 sm:col-span-2">
                  <Checkbox label="Se permiten mascotas" checked={r.pets} onChange={(v) => set("pets", v)} />
                </div>

                <p className="mt-1 text-sm font-semibold sm:col-span-2">Fianza</p>
                <Field label="Importe de la fianza (€)"><Input type="number" step="0.01" min="0" value={r.deposit ?? ""} onChange={(e) => set("deposit", numOrNull(e.target.value))} placeholder="Ej. 1 ó 2 meses" /></Field>
                <Field label="Fecha de entrega"><Input type="date" value={r.deposit_date ?? ""} onChange={(e) => set("deposit_date", e.target.value || null)} /></Field>
                <Field label="Fecha de devolución" hint="Déjalo vacío mientras no se devuelva" className="sm:col-span-2 sm:max-w-xs">
                  <Input type="date" value={r.deposit_returned_date ?? ""} onChange={(e) => set("deposit_returned_date", e.target.value || null)} />
                </Field>

                <p className="mt-1 text-sm font-semibold sm:col-span-2">Gastos y suministros</p>
                <Field label="Gastos repercutidos aparte de la renta (€ /mes)" hint="Comunidad, agua… que paga el inquilino además de la renta" className="sm:col-span-2 sm:max-w-xs">
                  <Input type="number" step="0.01" min="0" value={r.extra_charges ?? ""} onChange={(e) => set("extra_charges", numOrNull(e.target.value))} />
                </Field>
                <div className="sm:col-span-2">
                  <span className="mb-2 block text-[13px] font-medium text-ink-2">¿Quién paga cada suministro?</span>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {UTILITY_KEYS.map((k) => (
                      <label key={k} className="flex items-center gap-2 text-sm">
                        <span className="w-24 shrink-0 text-ink-2">{UTILITY_LABEL[k]}</span>
                        <Select value={r.utilities[k] ?? ""} onChange={(e) => setUtility(k, e.target.value as UtilityPayer | "")}>
                          <option value="">— Sin indicar —</option>
                          {UTILITY_PAYERS.map((pay) => <option key={pay} value={pay}>{UTILITY_PAYER_LABEL[pay]}</option>)}
                        </Select>
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-ink-2">
                  Pagos de renta · marca los meses cobrados
                  <span className="text-muted"> ({r.rent_paid.filter((m) => yearOf(m) === year).length}/12)</span>
                </span>
                <YearNav year={year} onChange={setYear} />
              </div>
              <MonthlyToggles year={year} marked={r.rent_paid} onToggle={(m) => set("rent_paid", toggleMes(r.rent_paid, m))} />
            </div>
            <div className="sm:col-span-2">
              <span className="mb-2 block text-[13px] font-medium text-ink-2">
                Facturación · marca los meses facturados
                <span className="text-muted"> ({r.rent_invoiced.filter((m) => yearOf(m) === year).length}/12)</span>
              </span>
              <MonthlyToggles year={year} marked={r.rent_invoiced} onToggle={(m) => set("rent_invoiced", toggleMes(r.rent_invoiced, m))} />
            </div>
          </div>
        )}

        <Field label="Notas" className="sm:col-span-2"><Input value={r.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
      </div>
      {err && <p className="mt-4 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{err}</p>}
    </Modal>
  );
}
