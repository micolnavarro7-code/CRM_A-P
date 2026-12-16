"use client";

// Panel del mes: liquidación de cada piso de habitaciones.
//   resultado = cobrado − pago al propietario − suministros − otros gastos
// Abajo, un bloque de los pisos vacacionales con los ingresos del mes.

import { Check, Download, KeyRound, Luggage } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { fichaUrl } from "@/components/domain";
import { Badge, Button, Card, cx, PageBanner, StatStrip, type Stat } from "@/components/ui";
import { downloadXLSX } from "@/lib/export";
import { datef, eur0f, eurf, MESES, month0Of, monthISO, yearOf } from "@/lib/format";
import { liquidacionesMes, mesActual, resumenLiquidaciones, vacacionalMes, type Liquidacion } from "@/lib/liquidacion";
import { useData } from "@/lib/store";

export default function PanelDelMes() {
  const { db } = useData();
  const [mes, setMes] = useState(mesActual);
  const liqs = useMemo(() => liquidacionesMes(db, mes), [db, mes]);
  const resumen = resumenLiquidaciones(liqs);
  const vac = useMemo(() => vacacionalMes(db, mes), [db, mes]);
  const mesLabel = `${MESES[month0Of(mes)]} ${yearOf(mes)}`;

  const stats: Stat[] = [
    { label: "Cobrado", value: eur0f(resumen.cobrado), tone: "text-ingreso", sub: mesLabel },
    { label: "Pago a propietarios", value: eur0f(resumen.pagoPropietario), tone: "text-gasto", sub: "Según el acuerdo de cada piso" },
    { label: "Gastos", value: eur0f(resumen.gastos), tone: "text-gasto", sub: "Suministros, fijos y otros" },
    { label: "Resultado", value: eur0f(resumen.resultado), tone: resumen.resultado < 0 ? "text-gasto" : "text-beneficio", sub: "Cobrado − pagos − gastos" },
  ];

  function exportar() {
    downloadXLSX(
      `liquidacion-${mes}`,
      `Liquidación ${mesLabel}`,
      ["Piso", "Acuerdo", "Cobrado", "Pago propietario", "Suministros", "Costes fijos", "Otros gastos", "Resultado"],
      [
        ...liqs.map((l) => [l.p.name, l.acuerdo.label, l.cobrado, l.pagoPropietario, l.suministros, l.costesFijos, l.otrosGastos, l.resultado]),
        ["TOTAL", "", resumen.cobrado, resumen.pagoPropietario, null, null, null, resumen.resultado],
      ],
      { totalRow: liqs.length },
    );
  }

  return (
    <>
      <PageBanner title="Panel del mes" sub={`Liquidación de ${mesLabel.toLowerCase()}`}>
        <Button variant="onDark" icon={<Download size={16} />} onClick={exportar} disabled={!liqs.length}>Exportar</Button>
        <MesNav mes={mes} onChange={setMes} dark />
      </PageBanner>

      <StatStrip items={stats} />

      <div className="mt-5 flex flex-col gap-4">
        {liqs.map((l) => <PisoLiquidacion key={l.p.id} l={l} />)}
        {!liqs.length && <Card>No hay pisos de habitaciones todavía.</Card>}
      </div>

      {/* Vacacional: ingresos del mes por reservas (importación de CSV en la ficha de cada piso). */}
      {vac.length > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-[#DBEAFE] text-[#1D4ED8]"><Luggage size={20} /></span>
            <div>
              <h2 className="text-lg font-bold">Vacacional</h2>
              <p className="text-[13px] text-muted">Ingresos del mes por reservas · importa Airbnb/Booking desde la ficha de cada piso</p>
            </div>
          </div>
          <Card className="!p-0">
            <div className="scroll-thin overflow-x-auto">
              <table className="num w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="px-3 py-3 font-medium">Piso</th>
                    <th className="px-3 py-3 text-right font-medium">Reservas</th>
                    <th className="px-3 py-3 text-right font-medium">Ingresos</th>
                    <th className="px-3 py-3 text-right font-medium">Comisión plataforma</th>
                    <th className="px-3 py-3 text-right font-medium">Beneficio</th>
                    <th className="px-3 py-3 text-right font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {vac.map((v) => (
                    <tr key={v.p.id} className="border-b border-line last:border-0 hover:bg-page/60">
                      <td className="px-3 py-2.5 font-medium">{v.p.name}</td>
                      <td className="px-3 py-2.5 text-right">{v.reservas}</td>
                      <td className="px-3 py-2.5 text-right text-ingreso">{eur0f(v.ingresos)}</td>
                      <td className="px-3 py-2.5 text-right text-muted">{eur0f(v.comision)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-beneficio">{eur0f(v.beneficio)}</td>
                      <td className="px-3 py-2.5 text-right"><Link href={fichaUrl(v.p.id, "reservas")} className="text-xs font-medium text-blue-brand hover:underline">Reservas →</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </section>
      )}
    </>
  );
}

function PisoLiquidacion({ l }: { l: Liquidacion }) {
  const sinAcuerdo = l.acuerdo.tipo === "sin_acuerdo";
  const th = "px-3 py-2.5 font-medium whitespace-nowrap";
  const td = "px-3 py-2 whitespace-nowrap";
  return (
    <Card className="!p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h3 className="flex items-center gap-2 font-semibold">
          <KeyRound size={16} className="text-muted" />
          <Link href={fichaUrl(l.p.id, "habitaciones")} className="hover:text-blue-brand">{l.p.name}</Link>
        </h3>
        <Badge className="bg-[#EDE9FE] text-[#6D28D9]">{l.acuerdo.label}</Badge>
      </div>

      <div className="grid gap-0 lg:grid-cols-[1fr_auto]">
        <div className="scroll-thin overflow-x-auto">
          <table className="num w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className={th}>Inquilino · Habitación</th>
                <th className={cx(th, "text-right")}>Importe</th>
                <th className={th}>Salida</th>
                <th className={cx(th, "text-center")}>Cobrado</th>
                <th className={cx(th, "text-center")}>Facturado</th>
              </tr>
            </thead>
            <tbody>
              {l.filas.map((f) => (
                <tr key={f.room.id} className="border-b border-line last:border-0">
                  <td className={td}><span className="font-medium">{f.room.tenant_name || "—"}</span><span className="text-muted"> · {f.room.name}</span></td>
                  <td className={cx(td, "text-right")}>{eur0f(f.importe)}</td>
                  <td className={cx(td, "text-ink-2")}>{datef(f.salida)}</td>
                  <td className={cx(td, "text-center")}>{f.cobrado ? <Check size={15} className="mx-auto text-[#15803D]" /> : <span className="text-muted">—</span>}</td>
                  <td className={cx(td, "text-center")}>{f.facturado ? <Check size={15} className="mx-auto text-[#15803D]" /> : <span className="text-muted">—</span>}</td>
                </tr>
              ))}
              {!l.filas.length && <tr><td className={cx(td, "text-muted")} colSpan={5}>Sin habitaciones ocupadas este mes.</td></tr>}
            </tbody>
          </table>
        </div>

        {/* Resultado del piso */}
        <div className="border-t border-line p-4 text-sm lg:w-72 lg:border-t-0 lg:border-l">
          <Linea label="Cobrado" valor={l.cobrado} tone="text-ingreso" />
          {sinAcuerdo ? (
            <p className="mt-1 text-xs text-muted">Sin acuerdo: no se resta pago al propietario.</p>
          ) : (
            <Linea label={`− Pago propietario (${l.acuerdo.label.toLowerCase()})`} valor={-l.pagoPropietario} />
          )}
          {l.suministros > 0 && <Linea label="− Suministros" valor={-l.suministros} />}
          {l.costesFijos + l.otrosGastos > 0 && <Linea label="− Otros gastos" valor={-(l.costesFijos + l.otrosGastos)} />}
          <div className="mt-2 flex items-center justify-between border-t border-line pt-2 font-semibold">
            <span>Resultado</span>
            <span className={l.resultado < 0 ? "text-gasto" : "text-beneficio"}>{eurf(l.resultado)}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

function Linea({ label, valor, tone }: { label: string; valor: number; tone?: string }) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className="text-ink-2">{label}</span>
      <span className={cx("num", tone)}>{eur0f(valor)}</span>
    </div>
  );
}

function MesNav({ mes, onChange, dark }: { mes: string; onChange: (m: string) => void; dark?: boolean }) {
  const y = yearOf(mes), m = month0Of(mes);
  const btn = dark ? "grid size-9 place-items-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white" : "grid size-8 place-items-center rounded-lg text-ink-2 hover:bg-page";
  return (
    <div className={cx("inline-flex items-center gap-1 rounded-xl p-0.5 text-sm", dark ? "border border-white/30 bg-blue-brand/25 text-white backdrop-blur" : "border border-line bg-card")}>
      <button type="button" className={btn} onClick={() => onChange(m === 0 ? monthISO(y - 1, 11) : monthISO(y, m - 1))} aria-label="Mes anterior">‹</button>
      <span className="num w-32 text-center font-semibold">{MESES[m]} {y}</span>
      <button type="button" className={btn} onClick={() => onChange(m === 11 ? monthISO(y + 1, 0) : monthISO(y, m + 1))} aria-label="Mes siguiente">›</button>
    </div>
  );
}
