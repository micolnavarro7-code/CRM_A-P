"use client";

// Estadísticas de alquileres (habitaciones): KPIs del año, gráfico mensual de
// cobrado frente a facturado y tabla por habitación con costes repartidos por m².

import { AlertTriangle, Download } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Card, cx, PageBanner, YearNav } from "@/components/ui";
import { estadisticasAlquileres } from "@/lib/estadisticas";
import { downloadXLSX } from "@/lib/export";
import { eur0f, eurf, MESES_CORTOS, pctf, todayISO, yearOf } from "@/lib/format";
import { useData } from "@/lib/store";

export default function Estadisticas() {
  const { db } = useData();
  const [year, setYear] = useState(yearOf(todayISO()));
  const { kpis, filas, serie } = useMemo(() => estadisticasAlquileres(db, year), [db, year]);

  const cards: { label: string; value: string; tone?: string; sub?: string }[] = [
    { label: "Ingresos del año", value: eur0f(kpis.ingresos), tone: "text-ingreso", sub: "Rentas cobradas" },
    { label: "Costes", value: eur0f(kpis.costes), tone: "text-gasto", sub: "Suministros y fijos" },
    { label: "Beneficio", value: eur0f(kpis.beneficio), tone: kpis.beneficio < 0 ? "text-gasto" : "text-beneficio", sub: "Ingresos − costes" },
    { label: "Renta contratada", value: eur0f(kpis.rentaContratada), sub: "€ /mes alquilado" },
    { label: "Ocupación", value: pctf(kpis.ocupacion), tone: "text-ocupacion", sub: `${kpis.habitaciones} habitaciones` },
    { label: "% de cobro", value: pctf(kpis.pctCobro), sub: "Cobrado ÷ esperado" },
    { label: "Impagado", value: eur0f(kpis.impagado), tone: kpis.impagado ? "text-gasto" : undefined, sub: "Rentas vencidas sin cobrar" },
    { label: "Renta media", value: eur0f(kpis.rentaMedia), sub: "Por habitación y mes" },
  ];

  const maxSerie = Math.max(1, ...serie.map((s) => Math.max(s.cobrado, s.facturado)));

  function exportar() {
    downloadXLSX(
      `estadisticas-alquileres-${year}`,
      `Alquileres ${year}`,
      ["Habitación", "Piso", "Renta", "Cobrado", "Impagado", "Costes", "Beneficio", "% Ocupación"],
      filas.map((f) => [f.room.name, f.piso, f.renta, f.cobrado, f.impagado, f.costes, f.beneficio, f.ocupacion]),
      { pctCols: [7] },
    );
  }

  return (
    <>
      <PageBanner title="Estadísticas de alquileres" sub="Habitaciones: ingresos, cobro y rentabilidad del año">
        <Button variant="onDark" icon={<Download size={16} />} onClick={exportar} disabled={!filas.length}>Exportar</Button>
        <div className="rounded-xl bg-blue-brand/25 p-0.5 backdrop-blur"><YearNav year={year} onChange={setYear} /></div>
      </PageBanner>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {cards.map((k) => (
          <div key={k.label} className="rounded-[var(--radius-card)] bg-card p-4 shadow-[var(--shadow-card)]">
            <p className="text-[13px] font-medium text-ink-2">{k.label}</p>
            <p className={cx("num mt-1.5 text-[22px] leading-tight font-bold tracking-tight", k.tone ?? "text-ink")}>{k.value}</p>
            {k.sub && <p className="mt-0.5 truncate text-[11px] text-muted">{k.sub}</p>}
          </div>
        ))}
      </div>

      {kpis.sinCostes && (
        <p className="mt-4 flex items-start gap-2 rounded-[var(--radius-card)] bg-[#FEF3C7] px-4 py-3 text-sm text-[#92400E]">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          El beneficio es solo el ingreso porque no hay gastos registrados. Añade suministros (gastos fijos del piso) o costes fijos (IBI, comunidad, seguro) en la ficha de cada piso.
        </p>
      )}

      {/* Gráfico mensual: cobrado vs facturado */}
      <Card className="mt-5" title="Cobrado frente a facturado" action={<Leyenda />}>
        <div className="flex items-end gap-1.5 sm:gap-3" style={{ height: 180 }}>
          {serie.map((s) => (
            <div key={s.mes} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex w-full items-end justify-center gap-0.5" style={{ height: 150 }}>
                <span
                  title={`Cobrado ${MESES_CORTOS[s.mes]}: ${eurf(s.cobrado)}`}
                  className="w-1/2 max-w-5 rounded-t bg-ingreso/80 transition hover:bg-ingreso"
                  style={{ height: `${(s.cobrado / maxSerie) * 100}%` }}
                />
                <span
                  title={`Facturado ${MESES_CORTOS[s.mes]}: ${eurf(s.facturado)}`}
                  className="w-1/2 max-w-5 rounded-t bg-blue-brand/40 transition hover:bg-blue-brand/60"
                  style={{ height: `${(s.facturado / maxSerie) * 100}%` }}
                />
              </div>
              <span className="text-[10px] text-muted">{MESES_CORTOS[s.mes]}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Tabla por habitación */}
      <Card className="mt-5 !p-0">
        <div className="scroll-thin overflow-x-auto">
          <table className="num w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="px-3 py-3 font-medium">Habitación · Piso</th>
                <th className="px-3 py-3 text-right font-medium">Renta</th>
                <th className="px-3 py-3 text-right font-medium">Cobrado</th>
                <th className="px-3 py-3 text-right font-medium">Impagado</th>
                <th className="px-3 py-3 text-right font-medium">Costes</th>
                <th className="px-3 py-3 text-right font-medium">Beneficio</th>
                <th className="px-3 py-3 text-right font-medium">Ocupación</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.room.id} className="border-b border-line last:border-0 hover:bg-page/60">
                  <td className="px-3 py-2.5"><span className="font-medium">{f.room.name}</span><span className="text-muted"> · {f.piso}</span></td>
                  <td className="px-3 py-2.5 text-right">{eur0f(f.renta)}</td>
                  <td className="px-3 py-2.5 text-right text-ingreso">{eur0f(f.cobrado)}</td>
                  <td className={cx("px-3 py-2.5 text-right", f.impagado ? "font-medium text-[#b54848]" : "text-muted")}>{f.impagado ? eur0f(f.impagado) : "—"}</td>
                  <td className="px-3 py-2.5 text-right text-ink-2">{f.costes ? eur0f(f.costes) : "—"}</td>
                  <td className={cx("px-3 py-2.5 text-right font-semibold", f.beneficio < 0 ? "text-gasto" : "text-beneficio")}>{eur0f(f.beneficio)}</td>
                  <td className="px-3 py-2.5 text-right text-ocupacion">{pctf(f.ocupacion)}</td>
                </tr>
              ))}
              {!filas.length && <tr><td className="px-4 py-10 text-center text-muted" colSpan={7}>No hay habitaciones todavía.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function Leyenda() {
  return (
    <div className="flex gap-4 text-xs text-muted">
      <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-ingreso/80" /> Cobrado</span>
      <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-blue-brand/40" /> Facturado</span>
    </div>
  );
}
