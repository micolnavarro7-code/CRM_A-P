"use client";

import { RotateCcw } from "lucide-react";
import { Fragment, useState } from "react";
import { beneficioReserva, CANALES, desgloseVacio, diasDelMes, totalesDesglose } from "@/lib/calc";
import { eurf, monthOf, nights, r2, todayISO, uid } from "@/lib/format";
import { useData } from "@/lib/store";
import type { Booking, BookingKind, CanalSimple, Channel } from "@/lib/types";
import { CHANNEL, ChannelChip, KIND } from "../domain";
import { Button, Checkbox, Field, Input, Modal, Select } from "../ui";

function blank(propertyId: string, cleaning: number): Booking {
  const t = todayISO();
  return {
    id: uid(), property_id: propertyId, kind: "reserva", guest_id: null, guest_name: "", channel: "booking", booking_ref: "",
    check_in: t, check_out: t, month: monthOf(t), price: 0, payout: 0, platform_fee: 0, cleaning, vat: 0,
    net_profit: 0, invoiced: false, notes: null, bookings_count: null, nights_occupied: null, channel_split: null,
  };
}

export function BookingForm({ onClose, initial, propertyId }: { onClose: () => void; initial?: Booking; propertyId?: string }) {
  const { db, insert, update } = useData();
  // Las propiedades en venta no tienen reservas.
  const alquileres = db.properties.filter((p) => p.category !== "venta" || p.id === initial?.property_id);
  const first = alquileres.find((p) => p.id === propertyId) ?? alquileres[0];
  const [b, setB] = useState<Booking>(() => initial ?? blank(first?.id ?? "", first?.default_cleaning ?? 0));
  // Si el usuario escribe a mano ingreso o beneficio, dejamos de recalcularlos.
  const [payoutManual, setPayoutManual] = useState(!!initial && r2(initial.price - initial.platform_fee) !== initial.payout);
  const [netManual, setNetManual] = useState(!!initial && beneficioReserva(initial) !== initial.net_profit);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const resumen = b.kind === "resumen";
  // Con desglose, precio, comisión e ingreso de la fila son su suma.
  const desglosado = b.channel === "mixto" && !!b.channel_split;

  function patch(p: Partial<Booking>, opts: { payoutManual?: boolean; netManual?: boolean } = {}) {
    const pm = opts.payoutManual ?? payoutManual;
    const nm = opts.netManual ?? netManual;
    setB((x) => {
      const n = { ...x, ...p };
      if (p.check_in && (!x.month || (x.check_in && x.month === monthOf(x.check_in)))) n.month = monthOf(p.check_in);
      if (n.channel === "mixto" && n.channel_split) Object.assign(n, totalesDesglose(n.channel_split));
      else if (!pm) n.payout = r2(n.price - n.platform_fee);
      if (!nm) n.net_profit = beneficioReserva(n);
      return n;
    });
  }
  const num = (v: string) => (v === "" ? 0 : Number(v));
  const entero = (v: string) => (v === "" ? null : Math.max(0, Math.round(Number(v))));

  function patchKind(kind: BookingKind) {
    if (kind === "resumen")
      // Un resumen nuevo empieza sin fechas: el periodo es el mes.
      return patch({ kind, ...(initial ? {} : { check_in: null, check_out: null }) });
    patch({
      kind, bookings_count: null, nights_occupied: null,
      ...(b.channel === "mixto" ? { channel: "booking" as Channel, channel_split: null } : {}),
    });
  }

  /** Cambia un importe del desglose; el ingreso de ese canal sigue a precio − comisión salvo que se edite. */
  function patchSplit(c: CanalSimple, k: "price" | "platform_fee" | "payout", v: number) {
    const cur = b.channel_split ?? desgloseVacio();
    const fila = { ...cur[c], [k]: v };
    if (k !== "payout") fila.payout = r2(fila.price - fila.platform_fee);
    const split = { ...cur, [c]: fila };
    const usado = CANALES.some((x) => split[x].price || split[x].platform_fee || split[x].payout);
    patch({ channel_split: usado ? split : null });
  }

  async function save() {
    if (!b.property_id) return setErr("Elige una propiedad.");
    if (!resumen && (!b.check_in || !b.check_out)) return setErr("Indica la entrada y la salida.");
    if (resumen && !b.check_in !== !b.check_out) return setErr("En un resumen, pon entrada y salida o deja las dos vacías.");
    if (b.check_in && b.check_out && b.check_out < b.check_in) return setErr("La salida no puede ser anterior a la entrada.");
    if (resumen && b.nights_occupied != null && b.nights_occupied > diasDelMes(b.month))
      return setErr(`Las noches ocupadas no pueden superar los días del mes (${diasDelMes(b.month)}).`);
    setSaving(true);
    setErr(null);
    try {
      const row = {
        ...b,
        booking_ref: b.booking_ref?.trim() || null,
        guest_name: b.guest_name?.trim() || null,
        channel_split: b.channel === "mixto" ? b.channel_split : null,
      };
      if (initial) await update("bookings", b.id, row);
      else await insert("bookings", row);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const noches = b.check_in && b.check_out ? nights(b.check_in, b.check_out) : null;
  // «Mixto» solo en los resúmenes.
  const canales = (Object.keys(CHANNEL) as Channel[]).filter((c) => resumen || c !== "mixto");

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={initial ? (resumen ? "Editar resumen mensual" : "Editar reserva") : resumen ? "Nuevo resumen mensual" : "Nueva reserva"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Guardando…" : resumen ? "Guardar resumen" : "Guardar reserva"}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Propiedad">
          <Select
            value={b.property_id}
            onChange={(e) => {
              const p = alquileres.find((x) => x.id === e.target.value);
              patch({ property_id: e.target.value, ...(initial ? {} : { cleaning: p?.default_cleaning ?? b.cleaning }) });
            }}
          >
            {alquileres.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Tipo">
          <Select value={b.kind} onChange={(e) => patchKind(e.target.value as BookingKind)}>
            {(Object.keys(KIND) as BookingKind[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}
          </Select>
        </Field>
        <Field label="Canal">
          <Select
            value={b.channel}
            onChange={(e) => {
              const channel = e.target.value as Channel;
              patch({ channel, ...(channel === "propia" ? { platform_fee: 0 } : {}), ...(channel !== "mixto" ? { channel_split: null } : {}) });
            }}
          >
            {canales.map((c) => <option key={c} value={c}>{CHANNEL[c].label}</option>)}
          </Select>
        </Field>
        <Field label="Entrada" hint={resumen ? "Opcional" : undefined}>
          <Input type="date" value={b.check_in ?? ""} onChange={(e) => patch({ check_in: e.target.value || null })} />
        </Field>
        <Field label="Salida" hint={noches != null && noches >= 0 ? `${noches} noche${noches === 1 ? "" : "s"}` : resumen ? "Opcional: sin fechas, el periodo es el mes" : undefined}>
          <Input type="date" value={b.check_out ?? ""} onChange={(e) => patch({ check_out: e.target.value || null })} />
        </Field>
        <Field label={resumen ? "Mes del resumen" : "Mes contable"} hint={resumen ? undefined : "Por defecto, el mes de entrada"}>
          <Input type="month" value={b.month.slice(0, 7)} onChange={(e) => e.target.value && patch({ month: `${e.target.value}-01` })} />
        </Field>
        <Field label="Nº de reserva" hint={b.channel === "propia" ? "Opcional en reservas propias" : undefined}>
          <Input value={b.booking_ref ?? ""} onChange={(e) => patch({ booking_ref: e.target.value })} />
        </Field>
        <Field label="Huésped" className="sm:col-span-2"><Input value={b.guest_name ?? ""} onChange={(e) => patch({ guest_name: e.target.value })} /></Field>
        {resumen && (
          <>
            <Field label="Nº de reservas" hint="Cuántas reservas incluye (opcional)">
              <Input type="number" min={0} step={1} value={b.bookings_count ?? ""} onChange={(e) => patch({ bookings_count: entero(e.target.value) })} />
            </Field>
            <Field label="Noches ocupadas" hint={`De ${diasDelMes(b.month)} noches del mes (opcional)`}>
              <Input type="number" min={0} step={1} value={b.nights_occupied ?? ""} onChange={(e) => patch({ nights_occupied: entero(e.target.value) })} />
            </Field>
          </>
        )}
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-page/50 p-4">
        <p className="mb-3 text-sm font-semibold">Importes</p>
        {b.channel === "mixto" && (
          <div className="mb-4 border-b border-line pb-4">
            <p className="mb-2 text-xs text-muted">Desglose por canal (opcional). Si lo rellenas, precio, comisión e ingreso de la fila son la suma.</p>
            <div className="grid grid-cols-[5rem_repeat(3,minmax(0,1fr))] items-center gap-2">
              <span />
              <span className="text-[13px] font-medium text-ink-2">Precio</span>
              <span className="text-[13px] font-medium text-ink-2">Comisión</span>
              <span className="text-[13px] font-medium text-ink-2">Ingreso</span>
              {CANALES.map((c) => {
                const v = b.channel_split?.[c];
                return (
                  <Fragment key={c}>
                    <span><ChannelChip channel={c} /></span>
                    <Input type="number" step="0.01" aria-label={`Precio ${CHANNEL[c].label}`} value={v?.price || ""} onChange={(e) => patchSplit(c, "price", num(e.target.value))} />
                    {/* Las reservas propias no pagan comisión. */}
                    {c === "propia" ? (
                      <span className="px-3 text-sm text-muted">—</span>
                    ) : (
                      <Input type="number" step="0.01" aria-label={`Comisión ${CHANNEL[c].label}`} value={v?.platform_fee || ""} onChange={(e) => patchSplit(c, "platform_fee", num(e.target.value))} />
                    )}
                    <Input type="number" step="0.01" aria-label={`Ingreso ${CHANNEL[c].label}`} value={v?.payout || ""} onChange={(e) => patchSplit(c, "payout", num(e.target.value))} />
                  </Fragment>
                );
              })}
            </div>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Precio (paga el huésped)" hint={desglosado ? "Suma del desglose" : undefined}>
            <Input type="number" step="0.01" disabled={desglosado} className="disabled:bg-page disabled:text-ink-2" value={b.price || ""} onChange={(e) => patch({ price: num(e.target.value) })} />
          </Field>
          <Field label="Comisión plataforma" hint={desglosado ? "Suma del desglose" : undefined}>
            <Input type="number" step="0.01" disabled={desglosado} className="disabled:bg-page disabled:text-ink-2" value={b.platform_fee || ""} onChange={(e) => patch({ platform_fee: num(e.target.value) })} />
          </Field>
          <Field label="Ingreso (liquida la plataforma)" hint={desglosado ? "Suma del desglose" : payoutManual ? "Editado a mano" : "= precio − comisión"}>
            <div className="flex gap-1">
              <Input type="number" step="0.01" disabled={desglosado} className="disabled:bg-page disabled:text-ink-2" value={b.payout || ""} onChange={(e) => { setPayoutManual(true); patch({ payout: num(e.target.value) }, { payoutManual: true }); }} />
              {payoutManual && !desglosado && <Recalc onClick={() => { setPayoutManual(false); patch({}, { payoutManual: false }); }} />}
            </div>
          </Field>
          <Field label="Limpieza"><Input type="number" step="0.01" value={b.cleaning || ""} onChange={(e) => patch({ cleaning: num(e.target.value) })} /></Field>
          <Field label="IVA (si aplica)"><Input type="number" step="0.01" value={b.vat || ""} onChange={(e) => patch({ vat: num(e.target.value) })} /></Field>
          <Field label="Beneficio neto" hint={netManual ? "Editado a mano" : "= ingreso − limpieza"}>
            <div className="flex gap-1">
              <Input type="number" step="0.01" value={b.net_profit || ""} className="font-semibold text-beneficio" onChange={(e) => { setNetManual(true); patch({ net_profit: num(e.target.value) }, { netManual: true }); }} />
              {netManual && <Recalc onClick={() => { setNetManual(false); patch({}, { netManual: false }); }} />}
            </div>
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Checkbox label="Facturado" checked={b.invoiced} onChange={(v) => patch({ invoiced: v })} />
          <p className="text-sm text-ink-2">
            Beneficio: <span className="num font-bold text-beneficio">{eurf(b.net_profit)}</span>
          </p>
        </div>
      </div>
      {err && <p className="mt-4 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{err}</p>}
    </Modal>
  );
}

function Recalc({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} title="Volver a calcular automáticamente" className="grid size-10 shrink-0 place-items-center rounded-xl border border-line text-muted hover:text-blue-brand">
      <RotateCcw size={15} />
    </button>
  );
}
