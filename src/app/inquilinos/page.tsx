"use client";

// Inquilinos: una fila por habitación ocupada, con su estado de cobro y de
// contrato en el mes elegido. Tres vistas (Lista / Por piso / Calendario),
// acciones en bloque y columnas configurables.

import { Check, Phone, Receipt, Settings2, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ContractStatusBadge, fichaUrl } from "@/components/domain";
import { Button, Card, cx, FilterChip, PageBanner, Tabs } from "@/components/ui";
import { FILTROS_INQ, filasInquilinos, type FilaInquilino, type FiltroInq } from "@/lib/alquileres";
import { eur0f, MESES, month0Of, monthISO, monthOf, todayISO, toggleMes, yearOf } from "@/lib/format";
import { useData } from "@/lib/store";

type Vista = "lista" | "piso" | "calendario";

// Columnas opcionales de la tabla (inquilino y ubicación van siempre).
const COLUMNAS = [
  { v: "renta", label: "Renta" },
  { v: "contrato", label: "Contrato" },
  { v: "pagos", label: "Deuda" },
  { v: "facturado", label: "Facturado" },
] as const;
type ColKey = (typeof COLUMNAS)[number]["v"];
const LS_COLS = "ap-inquilinos-cols";

export default function Inquilinos() {
  const { db, update } = useData();
  const [mes, setMes] = useState(() => monthOf(todayISO()));
  const [vista, setVista] = useState<Vista>("lista");
  const [filtro, setFiltro] = useState<FiltroInq>("todos");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [cols, setCols] = useState<Set<ColKey>>(new Set(COLUMNAS.map((c) => c.v)));
  const [menuCols, setMenuCols] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_COLS);
      if (raw) setCols(new Set(JSON.parse(raw)));
    } catch {}
  }, []);
  const toggleCol = (c: ColKey) =>
    setCols((prev) => {
      const next = new Set(prev);
      next.has(c) ? next.delete(c) : next.add(c);
      try { localStorage.setItem(LS_COLS, JSON.stringify([...next])); } catch {}
      return next;
    });

  const todas = useMemo(() => filasInquilinos(db, mes), [db, mes]);
  const contar = (test: (f: FilaInquilino) => boolean) => todas.filter(test).length;
  const lista = todas.filter(FILTROS_INQ.find((x) => x.v === filtro)!.test);

  const seleccionadas = lista.filter((f) => sel.has(f.room.id));
  const alternar = (id: string) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const todoSel = lista.length > 0 && seleccionadas.length === lista.length;
  const selTodo = () => setSel(todoSel ? new Set() : new Set(lista.map((f) => f.room.id)));

  async function marcarPagados() {
    await Promise.all(seleccionadas.filter((f) => !f.room.rent_paid.includes(mes)).map((f) => update("rooms", f.room.id, { rent_paid: toggleMes(f.room.rent_paid, mes) })));
    setSel(new Set());
  }
  async function facturar() {
    await Promise.all(seleccionadas.filter((f) => !f.room.rent_invoiced.includes(mes)).map((f) => update("rooms", f.room.id, { rent_invoiced: toggleMes(f.room.rent_invoiced, mes) })));
    setSel(new Set());
  }

  const mesLabel = `${MESES[month0Of(mes)]} ${yearOf(mes)}`;
  const pisos = [...new Map(lista.map((f) => [f.property.id, f.property])).values()];

  return (
    <>
      <PageBanner title="Inquilinos" sub={`Cobros y contratos de ${mesLabel.toLowerCase()}`}>
        <MonthNav mes={mes} onChange={setMes} />
      </PageBanner>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={vista} onChange={setVista} items={[{ value: "lista", label: "Lista" }, { value: "piso", label: "Por piso" }, { value: "calendario", label: "Calendario" }]} />
        {vista !== "calendario" && (
          <div className="relative">
            <Button variant="secondary" size="sm" icon={<Settings2 size={14} />} onClick={() => setMenuCols((v) => !v)}>Columnas</Button>
            {menuCols && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuCols(false)} />
                <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-line bg-card p-1 shadow-[var(--shadow-card)]">
                  {COLUMNAS.map((c) => (
                    <label key={c.v} className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm hover:bg-page">
                      <input type="checkbox" checked={cols.has(c.v)} onChange={() => toggleCol(c.v)} className="size-4 accent-[#3b82f6]" />
                      {c.label}
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {vista !== "calendario" && (
        <div className="scroll-thin -mx-1 mb-4 flex gap-2 overflow-x-auto px-1">
          {FILTROS_INQ.map((f) => (
            <FilterChip key={f.v} active={filtro === f.v} count={contar(f.test)} onClick={() => setFiltro(f.v)}>{f.label}</FilterChip>
          ))}
        </div>
      )}

      {/* Barra de acciones en bloque */}
      {vista !== "calendario" && seleccionadas.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-blue-brand/30 bg-blue-brand/5 px-4 py-3">
          <span className="text-sm font-medium">{seleccionadas.length} seleccionadas</span>
          <div className="flex-1" />
          <Button size="sm" icon={<Check size={14} />} onClick={marcarPagados}>Marcar pagados</Button>
          <Button size="sm" variant="secondary" icon={<Receipt size={14} />} onClick={facturar}>Facturar</Button>
        </div>
      )}

      {vista === "calendario" ? (
        <Calendario mes={mes} filas={todas} />
      ) : vista === "piso" ? (
        <div className="flex flex-col gap-5">
          {pisos.map((p) => (
            <Card key={p.id} className="!p-0" title={<Link href={fichaUrl(p.id, "habitaciones")} className="hover:text-blue-brand">{p.name}</Link>}>
              <Tabla filas={lista.filter((f) => f.property.id === p.id)} {...{ mes, cols, sel, alternar, update, sinPiso: true }} />
            </Card>
          ))}
          {!lista.length && <Card>No hay inquilinos que cumplan este filtro.</Card>}
        </div>
      ) : (
        <Card className="!p-0">
          <div className="flex items-center gap-3 border-b border-line px-4 py-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
              <input type="checkbox" checked={todoSel} onChange={selTodo} className="size-4 accent-[#3b82f6]" />
              Seleccionar todo
            </label>
            <span className="text-xs text-muted">· {lista.length} inquilinos</span>
          </div>
          <Tabla filas={lista} {...{ mes, cols, sel, alternar, update }} />
          {!lista.length && <p className="px-4 py-10 text-center text-sm text-muted">No hay inquilinos que cumplan este filtro.</p>}
        </Card>
      )}
    </>
  );
}

// ---------------------------------------------------------------------
// Tabla de inquilinos (compartida por Lista y Por piso).
// ---------------------------------------------------------------------
type UpdateFn = ReturnType<typeof useData>["update"];
function Tabla({ filas, mes, cols, sel, alternar, update, sinPiso }: { filas: FilaInquilino[]; mes: string; cols: Set<ColKey>; sel: Set<string>; alternar: (id: string) => void; update: UpdateFn; sinPiso?: boolean }) {
  if (!filas.length) return null;
  const th = "px-3 py-3 font-medium whitespace-nowrap";
  const td = "px-3 py-2.5 whitespace-nowrap";
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="num w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="w-9 px-3 py-3" />
            <th className={th}>Inquilino</th>
            {!sinPiso && <th className={th}>Habitación · Piso</th>}
            {sinPiso && <th className={th}>Habitación</th>}
            {cols.has("renta") && <th className={cx(th, "text-right")}>Renta</th>}
            {cols.has("contrato") && <th className={th}>Contrato</th>}
            {cols.has("pagos") && <th className={th}>Deuda</th>}
            <th className={cx(th, "text-center")}>Pagado</th>
            {cols.has("facturado") && <th className={cx(th, "text-center")}>Facturado</th>}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const r = f.room;
            const pagado = r.rent_paid.includes(mes);
            const facturado = r.rent_invoiced.includes(mes);
            const co = r.co_tenants?.[0]?.name;
            return (
              <tr key={r.id} className={cx("border-b border-line last:border-0 hover:bg-page/60", sel.has(r.id) && "bg-blue-brand/5")}>
                <td className="px-3 py-2.5">
                  <input type="checkbox" checked={sel.has(r.id)} onChange={() => alternar(r.id)} className="size-4 accent-[#3b82f6]" aria-label={`Seleccionar ${r.tenant_name ?? r.name}`} />
                </td>
                <td className={cx(td, "max-w-52")}>
                  <span className="block truncate font-medium">{r.tenant_name || "—"}</span>
                  <span className="flex items-center gap-2 text-xs text-muted">
                    {co && <span className="truncate">+ {co}</span>}
                    {r.tenant_phone && <a href={`tel:${r.tenant_phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1 hover:text-blue-brand"><Phone size={11} />{r.tenant_phone}</a>}
                  </span>
                </td>
                <td className={cx(td, "max-w-48 truncate")}>
                  {sinPiso ? r.name : <><span className="font-medium">{r.name}</span><Link href={fichaUrl(f.property.id, "habitaciones")} className="text-muted hover:text-blue-brand"> · {f.property.name}</Link></>}
                </td>
                {cols.has("renta") && <td className={cx(td, "text-right font-semibold")}>{eur0f(r.rent)}</td>}
                {cols.has("contrato") && <td className={td}><ContractStatusBadge status={r.contract_status} /></td>}
                {cols.has("pagos") && (
                  <td className={td}>
                    {f.deuda.importe > 0 ? (
                      <span className="font-medium text-[#b54848]">{f.deuda.meses.length} atrasados · {f.deuda.dias} d · Debe {eur0f(f.deuda.importe)}</span>
                    ) : pagado ? (
                      <span className="text-[#15803D]">Al día</span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                )}
                <td className={cx(td, "text-center")}>
                  <Toggle
                    on={pagado}
                    disabled={r.status !== "alquilada"}
                    onClick={() => update("rooms", r.id, { rent_paid: toggleMes(r.rent_paid, mes) })}
                    labelOn="Pagado"
                    labelOff="Sin pagar"
                  />
                </td>
                {cols.has("facturado") && (
                  <td className={cx(td, "text-center")}>
                    <Toggle
                      on={facturado}
                      disabled={r.status !== "alquilada"}
                      onClick={() => update("rooms", r.id, { rent_invoiced: toggleMes(r.rent_invoiced, mes) })}
                      labelOn="Facturado"
                      labelOff="Sin facturar"
                      neutral
                    />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Toggle({ on, disabled, onClick, labelOn, labelOff, neutral }: { on: boolean; disabled?: boolean; onClick: () => void; labelOn: string; labelOff: string; neutral?: boolean }) {
  if (disabled) return <span className="text-xs text-muted">—</span>;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition hover:brightness-95",
        on ? "bg-[#DCFCE7] text-[#15803D]" : neutral ? "bg-page text-muted" : "bg-[#FEF3C7] text-[#B45309]",
      )}
    >
      {on ? <><Check size={13} /> {labelOn}</> : labelOff}
    </button>
  );
}

// ---------------------------------------------------------------------
// Selector de mes « ‹ Diciembre 2026 › »
// ---------------------------------------------------------------------
function MonthNav({ mes, onChange }: { mes: string; onChange: (m: string) => void }) {
  const y = yearOf(mes), m = month0Of(mes);
  const btn = "grid size-9 place-items-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white";
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-white/30 bg-blue-brand/25 p-0.5 text-white backdrop-blur">
      <button type="button" className={btn} onClick={() => onChange(m === 0 ? monthISO(y - 1, 11) : monthISO(y, m - 1))} aria-label="Mes anterior">‹</button>
      <span className="num w-36 text-center text-sm font-semibold">{MESES[m]} {y}</span>
      <button type="button" className={btn} onClick={() => onChange(m === 11 ? monthISO(y + 1, 0) : monthISO(y, m + 1))} aria-label="Mes siguiente">›</button>
    </div>
  );
}

// ---------------------------------------------------------------------
// Calendario del mes: entradas (inicio de contrato) y salidas (fin).
// ---------------------------------------------------------------------
function Calendario({ mes, filas }: { mes: string; filas: FilaInquilino[] }) {
  const y = yearOf(mes), m = month0Of(mes);
  const diasMes = new Date(y, m + 1, 0).getDate();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7; // 0 = lunes
  const dd = (iso: string | null) => (iso && yearOf(iso) === y && month0Of(iso) === m ? Number(iso.slice(8, 10)) : null);
  const entradas = new Map<number, FilaInquilino[]>();
  const salidas = new Map<number, FilaInquilino[]>();
  for (const f of filas) {
    const e = dd(f.room.start_date); if (e) (entradas.get(e) ?? entradas.set(e, []).get(e)!).push(f);
    const s = dd(f.room.end_date); if (s) (salidas.get(s) ?? salidas.set(s, []).get(s)!).push(f);
  }
  const celdas = [...Array(offset).fill(null), ...Array.from({ length: diasMes }, (_, i) => i + 1)];

  return (
    <Card className="!p-3 md:!p-4">
      <div className="mb-3 flex gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#15803D]" /> Entrada</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#b54848]" /> Salida</span>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted">
        {["L", "M", "X", "J", "V", "S", "D"].map((d, i) => <div key={i} className="py-1">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {celdas.map((d, i) =>
          d == null ? (
            <div key={i} />
          ) : (
            <div key={i} className="min-h-20 rounded-lg border border-line bg-page/40 p-1.5 text-left">
              <span className="num text-xs font-semibold text-ink-2">{d}</span>
              <div className="mt-1 flex flex-col gap-0.5">
                {(entradas.get(d) ?? []).map((f) => <Chip key={`e${f.room.id}`} tone="in" texto={`${f.room.tenant_name ?? f.room.name}`} title={`Entrada · ${f.property.name} · ${f.room.name}`} />)}
                {(salidas.get(d) ?? []).map((f) => <Chip key={`s${f.room.id}`} tone="out" texto={`${f.room.tenant_name ?? f.room.name}`} title={`Salida · ${f.property.name} · ${f.room.name}`} />)}
              </div>
            </div>
          ),
        )}
      </div>
      {![...entradas.keys(), ...salidas.keys()].length && (
        <p className="mt-4 flex items-center justify-center gap-2 py-6 text-center text-sm text-muted"><Users size={16} /> Sin entradas ni salidas este mes.</p>
      )}
    </Card>
  );
}

function Chip({ tone, texto, title }: { tone: "in" | "out"; texto: string; title: string }) {
  return (
    <span title={title} className={cx("truncate rounded px-1.5 py-0.5 text-[10px] font-medium", tone === "in" ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#FEE2E2] text-[#b54848]")}>
      {texto}
    </span>
  );
}
