"use client";

import { Check, Download, Landmark, Pencil, Plus, Receipt, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { FianzaForm } from "@/components/finances/FianzaForm";
import { PendienteForm } from "@/components/finances/PendienteForm";
import { fichaUrl } from "@/components/domain";
import { Button, Card, cx, PageBanner, SectionHeader, StatStrip, type Stat } from "@/components/ui";
import { downloadCSV } from "@/lib/export";
import { datef, eur0f, eurf, todayISO } from "@/lib/format";
import { pendientes, TIPO, tipoDe, type TipoPendiente } from "@/lib/pendientes";
import { useData } from "@/lib/store";
import type { Deposit, Transaction } from "@/lib/types";

export default function Pendientes() {
  const { db, update, remove } = useData();
  const hoy = todayISO();
  const p = useMemo(() => pendientes(db, hoy), [db, hoy]);
  const nombre = useMemo(() => new Map(db.properties.map((x) => [x.id, x.name])), [db.properties]);

  const [form, setForm] = useState<{ tx?: Transaction; tipo?: TipoPendiente } | null>(null);
  const [fianza, setFianza] = useState<{ dep?: Deposit } | "nueva" | null>(null);
  const [del, setDel] = useState<string | null>(null);

  const stats: Stat[] = [
    { label: "Por cobrar", value: eur0f(p.porCobrar), tone: "text-ingreso", sub: `${p.facturas.length} ${p.facturas.length === 1 ? "factura" : "facturas"}` },
    { label: "Por pagar", value: eur0f(p.porPagar), tone: "text-gasto", sub: `${p.gastos.length} gastos · ${p.impuestos.length} impuestos` },
    { label: "Impuestos", value: eur0f(p.totalImpuestos), tone: p.impuestos.length ? "text-gasto" : undefined, sub: `${p.impuestos.length} pendientes` },
    { label: "Vencidos", value: p.vencidos, tone: p.vencidos ? "text-gasto" : undefined, sub: p.vencidos ? "Pasados de fecha" : "Todo en plazo" },
  ];

  function exportar() {
    const filas = [
      ...p.facturas.map((t) => ["Factura por cobrar", t] as const),
      ...p.gastos.map((t) => ["Gasto por pagar", t] as const),
      ...p.impuestos.map((t) => ["Impuesto", t] as const),
    ].map(([etq, t]) => [etq, t.concept, t.category, nombre.get(t.property_id ?? "") ?? null, datef(t.date), t.kind === "ingreso" ? t.amount : -t.amount]);
    const fianzas = p.fianzas.map((d) => ["Fianza en depósito", d.notes ?? "Fianza", d.deposited_at ?? "", nombre.get(d.property_id ?? "") ?? null, datef(d.received_date), d.amount]);
    downloadCSV(`pendientes-${hoy}`, ["Tipo", "Concepto", "Categoría", "Propiedad", "Fecha", "Importe €"], [...filas, ...fianzas]);
  }

  const total = p.facturas.length + p.gastos.length + p.impuestos.length + p.fianzas.length;

  return (
    <>
      <PageBanner title="Pendientes" sub="Facturas por cobrar, gastos e impuestos por pagar y fianzas en depósito">
        <Button variant="onDark" icon={<Download size={16} />} onClick={exportar} disabled={!total}>Exportar</Button>
        <Button icon={<Landmark size={16} />} variant="secondary" onClick={() => setFianza("nueva")}>Añadir fianza</Button>
        <Button icon={<Plus size={16} />} onClick={() => setForm({})}>Añadir pendiente</Button>
      </PageBanner>

      <StatStrip items={stats} />

      <div className="mt-8 flex flex-col gap-8">
        <Grupo
          titulo="Facturas por cobrar" tono="bg-[#DCFCE7] text-[#15803D]" items={p.facturas} total={p.porCobrar}
          vacío="No hay facturas pendientes de cobro."
          render={(t) => <TxFila key={t.id} t={t} nombre={nombre} vencido={p.vencido(t)} del={del} setDel={setDel}
            onEdit={() => setForm({ tx: t })} onDone={() => update("transactions", t.id, { status: "conciliado" })} onRemove={() => remove("transactions", t.id)} marca="Marcar cobrada" />}
        />
        <Grupo
          titulo="Gastos por pagar" tono="bg-[#FEE2E2] text-[#b54848]" items={p.gastos} total={p.gastos.reduce((a, t) => a + t.amount, 0)}
          vacío="No hay gastos pendientes de pago."
          render={(t) => <TxFila key={t.id} t={t} nombre={nombre} vencido={p.vencido(t)} del={del} setDel={setDel}
            onEdit={() => setForm({ tx: t })} onDone={() => update("transactions", t.id, { status: "conciliado" })} onRemove={() => remove("transactions", t.id)} marca="Marcar pagado" />}
        />
        <Grupo
          titulo="Impuestos" tono="bg-[#FEF3C7] text-[#B45309]" items={p.impuestos} total={p.totalImpuestos}
          vacío="No hay impuestos pendientes."
          render={(t) => <TxFila key={t.id} t={t} nombre={nombre} vencido={p.vencido(t)} del={del} setDel={setDel}
            onEdit={() => setForm({ tx: t })} onDone={() => update("transactions", t.id, { status: "conciliado" })} onRemove={() => remove("transactions", t.id)} marca="Marcar pagado" />}
        />
        <Grupo
          titulo="Fianzas en depósito" tono="bg-[#DBEAFE] text-[#1D4ED8]" items={p.fianzas} total={p.totalFianzas}
          vacío="No hay fianzas en depósito."
          render={(d) => (
            <DepFila key={d.id} d={d} nombre={nombre} del={del} setDel={setDel}
              onEdit={() => setFianza({ dep: d })}
              onReturn={() => update("deposits", d.id, { returned_date: hoy, returned_amount: d.amount })}
              onRemove={() => remove("deposits", d.id)} />
          )}
        />
      </div>

      {form && <PendienteForm initial={form.tx} tipoInicial={form.tipo} onClose={() => setForm(null)} />}
      {fianza && <FianzaForm initial={fianza === "nueva" ? undefined : fianza.dep} onClose={() => setFianza(null)} />}
    </>
  );
}

function Grupo<T>({ titulo, tono, items, total, vacío, render }: { titulo: string; tono: string; items: T[]; total: number; vacío: string; render: (item: T) => ReactNode }) {
  return (
    <section>
      <SectionHeader
        icon={<Receipt size={20} />}
        iconCls={tono}
        title={titulo}
        count={items.length}
        sub={items.length ? `${eurf(total)} en total` : undefined}
      />
      {items.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border-2 border-dashed border-line px-4 py-6 text-center text-sm text-muted">{vacío}</p>
      ) : (
        <Card className="!p-0">
          <div className="scroll-thin overflow-x-auto">
            <table className="num w-full min-w-[720px] text-sm">
              <tbody>{items.map(render)}</tbody>
            </table>
          </div>
        </Card>
      )}
    </section>
  );
}

const td = "px-3 py-2.5 whitespace-nowrap";

function Acciones({ del, id, setDel, onRemove, children }: { del: string | null; id: string; setDel: (v: string | null) => void; onRemove: () => void; children: ReactNode }) {
  if (del === id)
    return (
      <td className={cx(td, "text-right")}>
        <span className="mr-2 text-xs text-ink-2">¿Eliminar?</span>
        <Button variant="danger" size="sm" onClick={onRemove}>Sí</Button>
        <Button variant="ghost" size="sm" onClick={() => setDel(null)}>No</Button>
      </td>
    );
  return (
    <td className={cx(td, "text-right")}>
      <div className="inline-flex items-center gap-1">
        {children}
        <button type="button" onClick={() => setDel(id)} className="rounded-lg p-1.5 text-muted hover:bg-page hover:text-gasto" aria-label="Eliminar"><Trash2 size={15} /></button>
      </div>
    </td>
  );
}

function TxFila({ t, nombre, vencido, del, setDel, onEdit, onDone, onRemove, marca }: { t: Transaction; nombre: Map<string, string>; vencido: boolean; del: string | null; setDel: (v: string | null) => void; onEdit: () => void; onDone: () => void; onRemove: () => void; marca: string }) {
  const prop = t.property_id ? nombre.get(t.property_id) : null;
  return (
    <tr className="border-b border-line last:border-0 hover:bg-page/60">
      <td className={td}>
        <span className="font-medium">{t.concept}</span>
        {prop && <Link href={fichaUrl(t.property_id!)} className="ml-2 text-xs text-muted hover:text-blue-brand">{prop}</Link>}
        {tipoDe(t) === "gasto" && t.category && t.category !== "Gasto" && <span className="ml-2 text-xs text-muted">· {t.category}</span>}
      </td>
      <td className={cx(td, vencido ? "font-medium text-[#b54848]" : "text-ink-2")}>{datef(t.date)}{vencido && " · vencido"}</td>
      <td className={cx(td, "text-right font-semibold", TIPO[tipoDe(t)].tone)}>{eurf(t.amount)}</td>
      <Acciones del={del} id={t.id} setDel={setDel} onRemove={onRemove}>
        <button type="button" onClick={onDone} title={marca} className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-medium text-[#15803D] transition hover:brightness-95"><Check size={13} /> {marca}</button>
        <button type="button" onClick={onEdit} className="rounded-lg p-1.5 text-muted hover:bg-page hover:text-blue-brand" aria-label="Editar"><Pencil size={15} /></button>
      </Acciones>
    </tr>
  );
}

function DepFila({ d, nombre, del, setDel, onEdit, onReturn, onRemove }: { d: Deposit; nombre: Map<string, string>; del: string | null; setDel: (v: string | null) => void; onEdit: () => void; onReturn: () => void; onRemove: () => void }) {
  const prop = d.property_id ? nombre.get(d.property_id) : null;
  return (
    <tr className="border-b border-line last:border-0 hover:bg-page/60">
      <td className={td}>
        <span className="font-medium">{d.notes || "Fianza"}</span>
        {prop && <Link href={fichaUrl(d.property_id!)} className="ml-2 text-xs text-muted hover:text-blue-brand">{prop}</Link>}
        {d.deposited_at && <span className="ml-2 text-xs text-muted">· {d.deposited_at}</span>}
      </td>
      <td className={cx(td, "text-ink-2")}>Recibida {datef(d.received_date)}</td>
      <td className={cx(td, "text-right font-semibold text-blue-brand")}>{eurf(d.amount)}</td>
      <Acciones del={del} id={d.id} setDel={setDel} onRemove={onRemove}>
        <button type="button" onClick={onReturn} title="Marcar como devuelta al inquilino" className="inline-flex items-center gap-1.5 rounded-full bg-[#DBEAFE] px-3 py-1 text-xs font-medium text-[#1D4ED8] transition hover:brightness-95"><Undo2 size={13} /> Devolver</button>
        <button type="button" onClick={onEdit} className="rounded-lg p-1.5 text-muted hover:bg-page hover:text-blue-brand" aria-label="Editar"><Pencil size={15} /></button>
      </Acciones>
    </tr>
  );
}
