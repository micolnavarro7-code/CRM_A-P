"use client";

import { Bath, CalendarRange, DoorOpen, KeyRound, Maximize, PawPrint, Pencil, Phone, Plus, ShieldCheck, Trash2, User, Users } from "lucide-react";
import { useState } from "react";
import { datef, eur0f, numf, todayISO } from "@/lib/format";
import { AVISO_DIAS, diasFinContrato, habitacionesDe } from "@/lib/stats";
import { useData } from "@/lib/store";
import type { Property, Room, RoomStatus } from "@/lib/types";
import { RoomBadge, UTILITY_LABEL, UTILITY_PAYER_LABEL } from "../domain";
import { Button, cx, Empty } from "../ui";
import { ContractToggle } from "./Contracts";
import { RoomForm } from "./RoomForm";
import { RoomStrip } from "./RoomStrip";

/** Pestaña «Habitaciones»/«Contrato» de la ficha: una tarjeta por habitación (o por el piso entero, en convencional). */
export function RoomsGrid({ p }: { p: Property }) {
  const { db, remove } = useData();
  const rooms = habitacionesDe(db, p.id);
  const convencional = p.rental_mode === "convencional";
  const [form, setForm] = useState<{ room?: Room; status?: RoomStatus } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const hoy = todayISO();
  // En convencional solo hay una unidad: el piso entero. No se añade una segunda.
  const puedeAgregar = !convencional || rooms.length === 0;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-56 flex-1"><RoomStrip rooms={rooms} /></div>
        {puedeAgregar && (
          <Button size="sm" icon={<Plus size={14} />} onClick={() => setForm({})}>
            {convencional ? "Registrar alquiler" : "Agregar habitación"}
          </Button>
        )}
      </div>

      {rooms.length === 0 ? (
        <Empty icon={<DoorOpen size={32} />} title={convencional ? "Este piso aún no tiene contrato" : "Este piso aún no tiene habitaciones"}>
          {convencional
            ? "Registra el alquiler del piso completo: inquilino, renta, fianza y contrato."
            : "Agrega cada habitación con su renta para ver cuáles están alquiladas y cuáles libres."}
        </Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rooms.map((r) => {
            const libre = r.status === "libre";
            const dias = diasFinContrato(r, hoy);
            return (
              <article key={r.id} className={cx("flex flex-col rounded-2xl border p-4", libre ? "border-dashed border-[#86efac] bg-[#f0fdf4]/60" : "border-line bg-card")}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{r.name}</h3>
                  <RoomBadge status={r.status} />
                </div>
                <p className="num mt-2 text-xl font-bold">
                  {eur0f(r.rent)}
                  <span className="text-sm font-normal text-muted"> /mes</span>
                </p>
                <p className="num mt-1 flex flex-wrap gap-x-3 text-[12px] text-ink-2">
                  {r.size_m2 != null && <span className="inline-flex items-center gap-1"><Maximize size={13} className="text-muted" />{numf(r.size_m2)} m²</span>}
                  {r.private_bath && <span className="inline-flex items-center gap-1"><Bath size={13} className="text-muted" />Baño privado</span>}
                </p>

                <div className="mt-3 flex-1 border-t border-line pt-3 text-sm">
                  {libre ? (
                    <p className="text-[#15803D]">Disponible para alquilar</p>
                  ) : (
                    <>
                      <p className="flex items-center gap-1.5 font-medium"><User size={14} className="text-muted" />{r.tenant_name || "Sin nombre"}</p>
                      {r.tenant_phone && (
                        <a href={`tel:${r.tenant_phone.replace(/\s+/g, "")}`} className="num mt-1 flex items-center gap-1.5 text-[12px] text-ink-2 hover:text-blue-brand">
                          <Phone size={13} className="text-muted" />{r.tenant_phone}
                        </a>
                      )}
                      {(r.start_date || r.end_date) && (
                        <p className="num mt-1 flex items-center gap-1.5 text-[12px] text-ink-2">
                          <CalendarRange size={13} className="text-muted" />
                          {datef(r.start_date)} → {datef(r.end_date)}
                        </p>
                      )}
                      <ContractToggle room={r} className="mt-2" />
                      {convencional && <ConvencionalDetalle r={r} />}
                    </>
                  )}
                  {dias != null && dias <= AVISO_DIAS && (
                    <p className={cx("mt-2 rounded-lg px-2 py-1 text-[12px] font-medium", dias < 0 ? "bg-gasto/10 text-[#b54848]" : "bg-[#FEF3C7] text-[#B45309]")}>
                      {dias < 0 ? `Contrato vencido el ${datef(r.end_date)}` : dias === 0 ? "El contrato termina hoy" : `El contrato termina en ${dias} días`}
                    </p>
                  )}
                  {r.notes && <p className="mt-2 text-[12px] text-muted">{r.notes}</p>}
                </div>

                <div className="mt-3 flex items-center gap-1">
                  {confirm === r.id ? (
                    <>
                      <span className="mr-auto text-xs text-ink-2">{convencional ? "¿Eliminar contrato?" : "¿Eliminar habitación?"}</span>
                      <Button variant="danger" size="sm" onClick={() => remove("rooms", r.id)}>Eliminar</Button>
                      <Button variant="ghost" size="sm" onClick={() => setConfirm(null)}>No</Button>
                    </>
                  ) : (
                    <>
                      {libre && <Button variant="secondary" size="sm" icon={<KeyRound size={14} />} onClick={() => setForm({ room: r, status: "alquilada" })}>Alquilar</Button>}
                      <Button variant="ghost" size="sm" icon={<Pencil size={14} />} onClick={() => setForm({ room: r })}>Editar</Button>
                      <button type="button" onClick={() => setConfirm(r.id)} className="ml-auto rounded-lg p-1.5 text-muted hover:bg-page hover:text-gasto" aria-label={`Eliminar ${r.name}`}>
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {form && (
        <RoomForm
          key={form.room?.id ?? "nueva"}
          propertyId={p.id}
          initial={form.room}
          status={form.status}
          convencional={convencional}
          defaultName={convencional ? "Piso completo" : `Habitación ${rooms.length + 1}`}
          onClose={() => setForm(null)}
        />
      )}
    </>
  );
}

/** Datos propios del alquiler convencional en la tarjeta del contrato. */
function ConvencionalDetalle({ r }: { r: Room }) {
  const utils = Object.entries(r.utilities) as [keyof typeof UTILITY_LABEL, keyof typeof UTILITY_PAYER_LABEL][];
  return (
    <div className="mt-2 flex flex-col gap-1 border-t border-line pt-2 text-[12px] text-ink-2">
      {r.deposit != null && (
        <p className="flex items-center gap-1.5">
          <ShieldCheck size={13} className="text-muted" />
          Fianza {eur0f(r.deposit)}
          {r.deposit_returned_date ? ` · devuelta ${datef(r.deposit_returned_date)}` : r.deposit_date ? ` · entregada ${datef(r.deposit_date)}` : ""}
        </p>
      )}
      {(r.occupants != null || r.pets) && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {r.occupants != null && <span className="inline-flex items-center gap-1.5"><Users size={13} className="text-muted" />{numf(r.occupants)} ocupantes</span>}
          {r.pets && <span className="inline-flex items-center gap-1.5"><PawPrint size={13} className="text-muted" />Mascotas</span>}
        </p>
      )}
      {r.extra_charges != null && r.extra_charges > 0 && <p>Gastos aparte: {eur0f(r.extra_charges)} /mes</p>}
      {utils.length > 0 && (
        <p className="text-muted">{utils.map(([k, v]) => `${UTILITY_LABEL[k]}: ${UTILITY_PAYER_LABEL[v]}`).join(" · ")}</p>
      )}
    </div>
  );
}
