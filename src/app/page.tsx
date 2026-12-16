"use client";

// Panel: resumen del negocio. KPIs arriba, tarjetas de cada área (cada una
// enlaza a su sección) y un gráfico del año. El detalle vive en cada sección.

import { AlertTriangle, ArrowRight, BarChart3, KeyRound, Receipt, Wallet, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Card, cx, PageBanner, StatStrip, type Stat } from "@/components/ui";
import { filasPisos } from "@/lib/alquileres";
import { estadisticasAlquileres } from "@/lib/estadisticas";
import { contadorInc, incidenciasVisibles } from "@/lib/incidencias";
import { datef, eur0f, eurf, MESES, MESES_CORTOS, month0Of, monthOf, pctf, r2, todayISO, yearOf } from "@/lib/format";
import { liquidacionesMes, resumenLiquidaciones } from "@/lib/liquidacion";
import { pendientes } from "@/lib/pendientes";
import { useData } from "@/lib/store";

export default function Panel() {
  const { db } = useData();
  const hoy = todayISO();
  const mes = monthOf(hoy);
  const year = yearOf(hoy);
  const mesLabel = `${MESES[month0Of(mes)]} ${year}`;

  const d = useMemo(() => {
    const filas = filasPisos(db);
    const habTotal = filas.reduce((a, f) => a + f.hab.total, 0);
    const alquiladas = filas.reduce((a, f) => a + f.hab.alquiladas, 0);
    const renta = r2(filas.reduce((a, f) => a + f.hab.renta, 0));
    const avisos = filas.reduce((a, f) => a + f.avisos.length, 0);
    const libres = filas.reduce((a, f) => a + f.libres, 0);

    const alquiladasRooms = db.rooms.filter((r) => r.status === "alquilada" && db.properties.some((p) => p.id === r.property_id && p.category === "habitaciones"));
    const pagadas = alquiladasRooms.filter((r) => r.rent_paid.includes(mes));
    const cobradoMes = r2(pagadas.reduce((a, r) => a + r.rent, 0));
    const pendienteMes = r2(alquiladasRooms.filter((r) => !r.rent_paid.includes(mes)).reduce((a, r) => a + r.rent, 0));

    const inc = contadorInc(incidenciasVisibles(db, { piso: "", responsable: "", categoria: "" }, false));
    const pend = pendientes(db);
    const rl = resumenLiquidaciones(liquidacionesMes(db, mes));
    const serie = estadisticasAlquileres(db, year).serie;
    return { filas, habTotal, alquiladas, renta, avisos, libres, alquiladasRooms, pagadas, cobradoMes, pendienteMes, inc, pend, rl, serie };
  }, [db, mes, year]);

  const kpis: Stat[] = [
    { label: "Propiedades", value: db.properties.length, sub: "En cartera" },
    { label: "Ocupación", value: pctf(d.habTotal ? d.alquiladas / d.habTotal : null), tone: "text-ocupacion", sub: `${d.alquiladas}/${d.habTotal} habitaciones` },
    { label: "Renta contratada", value: eur0f(d.renta), tone: "text-ingreso", sub: "€ /mes alquilado" },
    { label: `Resultado ${MESES[month0Of(mes)].toLowerCase()}`, value: eur0f(d.rl.resultado), tone: d.rl.resultado < 0 ? "text-gasto" : "text-beneficio", sub: "Cobrado − pagos − gastos" },
  ];

  const maxSerie = Math.max(1, ...d.serie.map((s) => Math.max(s.cobrado, s.facturado)));

  return (
    <>
      <PageBanner title="Panel" sub={`Resumen de A&P Real Estate · ${datef(hoy)}`} />

      <StatStrip items={kpis} />

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <ResumenCard title="Alquileres" icon={KeyRound} href="/alquileres" cta="Ver pisos">
          <Dato label="Ocupadas" valor={`${d.alquiladas}/${d.habTotal}`} />
          <Dato label="Libres" valor={String(d.libres)} tone={d.libres ? "text-[#15803D]" : undefined} />
          <Dato label="Avisos" valor={String(d.avisos)} tone={d.avisos ? "text-[#b54848]" : undefined} icon={d.avisos ? <AlertTriangle size={13} /> : undefined} />
        </ResumenCard>

        <ResumenCard title={`Cobros de ${mesLabel.toLowerCase()}`} icon={Wallet} href="/alquileres?t=inquilinos" cta="Marcar pagos">
          <Dato label="Al corriente" valor={`${d.pagadas.length}/${d.alquiladasRooms.length}`} tone="text-beneficio" />
          <Dato label="Cobrado" valor={eur0f(d.cobradoMes)} tone="text-ingreso" />
          <Dato label="Pendiente" valor={eur0f(d.pendienteMes)} tone={d.pendienteMes ? "text-gasto" : undefined} />
        </ResumenCard>

        <ResumenCard title="Incidencias" icon={Wrench} href="/contabilidad?t=incidencias" cta="Ver tablero">
          <Dato label="Sin resolver" valor={String(d.inc.sinResolver)} tone={d.inc.sinResolver ? "text-ink" : undefined} />
          <Dato label="Paradas +5 días" valor={String(d.inc.paradas)} tone={d.inc.paradas ? "text-[#b54848]" : undefined} icon={d.inc.paradas ? <AlertTriangle size={13} /> : undefined} />
        </ResumenCard>

        <ResumenCard title="Pendientes" icon={Receipt} href="/contabilidad?t=pendientes" cta="Ver y gestionar">
          <Dato label="Por cobrar" valor={eur0f(d.pend.porCobrar)} tone="text-ingreso" />
          <Dato label="Por pagar" valor={eur0f(d.pend.porPagar)} tone="text-gasto" />
          <Dato label="Vencidos" valor={String(d.pend.vencidos)} tone={d.pend.vencidos ? "text-[#b54848]" : undefined} />
        </ResumenCard>
      </div>

      {/* Gráfico del año: cobrado vs facturado */}
      <Card
        className="mt-4"
        title={<span className="inline-flex items-center gap-2"><BarChart3 size={18} className="text-muted" /> Cobrado frente a facturado · {year}</span>}
        action={<Link href="/contabilidad?t=estadisticas" className="inline-flex items-center gap-1 text-[13px] font-medium text-blue-brand hover:underline">Estadísticas <ArrowRight size={14} /></Link>}
      >
        <div className="flex items-end gap-1.5 sm:gap-3" style={{ height: 150 }}>
          {d.serie.map((s) => (
            <div key={s.mes} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex w-full items-end justify-center gap-0.5" style={{ height: 120 }}>
                <span title={`Cobrado ${MESES_CORTOS[s.mes]}: ${eurf(s.cobrado)}`} className="w-1/2 max-w-5 rounded-t bg-ingreso/80" style={{ height: `${(s.cobrado / maxSerie) * 100}%` }} />
                <span title={`Facturado ${MESES_CORTOS[s.mes]}: ${eurf(s.facturado)}`} className="w-1/2 max-w-5 rounded-t bg-blue-brand/40" style={{ height: `${(s.facturado / maxSerie) * 100}%` }} />
              </div>
              <span className="text-[10px] text-muted">{MESES_CORTOS[s.mes]}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-4 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-ingreso/80" /> Cobrado</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-blue-brand/40" /> Facturado</span>
        </div>
      </Card>
    </>
  );
}

function ResumenCard({ title, icon: Icon, href, cta, children }: { title: string; icon: LucideIcon; href: string; cta: string; children: ReactNode }) {
  return (
    <Link href={href} className="group rounded-[var(--radius-card)] bg-card p-4 shadow-[var(--shadow-card)] transition hover:ring-2 hover:ring-blue-brand/20 md:p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="grid size-9 place-items-center rounded-lg bg-page text-ink-2"><Icon size={18} /></span>
        <h2 className="flex-1 text-base font-semibold">{title}</h2>
        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-blue-brand">{cta} <ArrowRight size={14} className="transition group-hover:translate-x-0.5" /></span>
      </div>
      <div className="grid grid-cols-3 gap-2">{children}</div>
    </Link>
  );
}

function Dato({ label, valor, tone, icon }: { label: string; valor: string; tone?: string; icon?: ReactNode }) {
  return (
    <div className="rounded-xl bg-page px-3 py-2">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={cx("num mt-0.5 inline-flex items-center gap-1 text-lg font-bold", tone ?? "text-ink")}>{icon}{valor}</p>
    </div>
  );
}
