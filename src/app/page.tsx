"use client";

// Panel (portada): las propiedades agrupadas en sus tres líneas de negocio.

import { ArrowRight, BellRing, Check, FileBarChart, FileSignature, Phone, Plus, Receipt, Wallet } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { IngresosPorCanal } from "@/components/bookings/IngresosPorCanal";
import { AvisoSinDesglose, CATEGORIES, CATEGORY, fichaUrl, MODEL, STATUS } from "@/components/domain";
import { PropertyCard } from "@/components/properties/PropertyCard";
import { PropertyForm } from "@/components/properties/PropertyForm";
import { ContractsTable, statsContratos, Vence } from "@/components/rooms/Contracts";
import { Button, Card, cx, PageBanner, SectionHeader, StatStrip, type Stat } from "@/components/ui";
import { contarReservas } from "@/lib/calc";
import { downloadCSV } from "@/lib/export";
import { datef, eur0f, eurf, MESES, month0Of, monthOf, pctf, r2, rangoMeses, todayISO, toggleMes, yearOf } from "@/lib/format";
import { pendientes } from "@/lib/pendientes";
import { contratos, resumenContratos, resumenHabitaciones, statsPropiedad, TAREA_RENOVACION_DIAS, tareasRenovacion, type StatsPropiedad } from "@/lib/stats";
import { useData } from "@/lib/store";
import type { Category, DB, Property } from "@/lib/types";

export default function Panel() {
  const { db } = useData();
  const [form, setForm] = useState<Category | null>(null);
  const stats = useMemo(() => new Map(db.properties.map((p) => [p.id, statsPropiedad(p, db)])), [db]);

  // Al entrar con /#venta desde fuera, el navegador busca el ancla antes de que haya datos.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  function exportar() {
    const year = yearOf(todayISO());
    downloadCSV(
      `propiedades-${todayISO()}`,
      ["Categoría", "Código", "Nombre", "Dirección", "Ciudad", "Tipo", "Estado", "Precio", "Modelo", "% agencia", "Propietario", `Ingresos ${year}`, "Ocupación"],
      db.properties.map((p) => {
        const s = stats.get(p.id)!;
        const venta = p.category === "venta";
        return [
          CATEGORY[p.category].label, p.code, p.name, p.address, p.city, p.type, STATUS[p.status].label, p.price,
          venta ? null : MODEL[p.business_model],
          !venta && p.business_model === "gestion" ? p.agency_pct : null,
          db.contacts.find((c) => c.id === p.owner_id)?.name ?? null,
          venta ? null : s.ingresos,
          p.category === "turistico" && s.ocupacion != null ? r2(s.ocupacion) : null,
        ];
      }),
    );
  }

  return (
    <>
      <PageBanner title="Panel" sub={`${db.properties.length} propiedades en cartera`}>
        <Button variant="onDark" icon={<FileBarChart size={16} />} onClick={exportar}>Exportar</Button>
        <Button icon={<Plus size={16} />} onClick={() => setForm("turistico")}>Agregar propiedad</Button>
      </PageBanner>

      <div className="flex flex-col gap-10">
        {CATEGORIES.map((c) => {
          const order = CATEGORY[c].statuses;
          const props = db.properties.filter((p) => p.category === c).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
          return (
            <Fragment key={c}>
              <Seccion
                cat={c}
                props={props}
                stats={stats}
                resumen={resumen(c, props, stats, db)}
                extra={c === "turistico" && <IngresosPorCanal bookings={registrosDelAnio(db, props)} titulo={`Ingresos ${yearOf(todayISO())} por canal`} />}
                onAdd={() => setForm(c)}
              />
              {/* Los contratos, las tareas de Pedro y los cobros son de las habitaciones: van justo después. */}
              {c === "habitaciones" && (
                <>
                  <SeccionContratos />
                  <SeccionTareasPedro />
                  <SeccionCobros />
                </>
              )}
            </Fragment>
          );
        })}
        <SeccionPendientes />
      </div>

      {form && <PropertyForm open category={form} onClose={() => setForm(null)} />}
    </>
  );
}

function Seccion({ cat, props, stats, resumen, extra, onAdd }: { cat: Category; props: Property[]; stats: Map<string, StatsPropiedad>; resumen: Stat[]; extra?: ReactNode; onAdd: () => void }) {
  const c = CATEGORY[cat];
  const Icon = c.icon;
  return (
    // scroll-mt: que el título no quede bajo la barra superior al saltar al ancla
    <section id={cat} className="scroll-mt-20">
      <SectionHeader
        icon={<Icon size={20} />}
        iconCls={c.cls}
        title={c.label}
        count={props.length}
        sub={c.sub}
        action={<Button variant="secondary" size="sm" icon={<Plus size={14} />} onClick={onAdd}>Agregar</Button>}
      />

      {props.length === 0 ? (
        <button
          type="button"
          onClick={onAdd}
          className="flex w-full flex-col items-center gap-2 rounded-[var(--radius-card)] border-2 border-dashed border-line px-4 py-10 text-center text-sm text-muted transition hover:border-blue-brand/40 hover:text-ink-2"
        >
          <Icon size={28} strokeWidth={1.5} />
          <span>Aún no hay propiedades de {c.label.toLowerCase()}.</span>
          <span className="font-medium text-blue-brand">Agregar la primera</span>
        </button>
      ) : (
        <>
          <StatStrip items={resumen} />
          {extra}
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {props.map((p) => <PropertyCard key={p.id} p={p} s={stats.get(p.id)!} />)}
          </div>
        </>
      )}
    </section>
  );
}

function SeccionContratos() {
  const { db } = useData();
  const cs = contratos(db);
  return (
    <section id="contratos" className="scroll-mt-20">
      <SectionHeader
        icon={<FileSignature size={20} />}
        iconCls="bg-[#DCFCE7] text-[#15803D]"
        title="Contratos"
        count={cs.length}
        sub="Uno por cada habitación alquilada o reservada"
        action={<Link href="/contratos" className="inline-flex h-8 items-center gap-1 rounded-xl px-3 text-[13px] font-medium text-blue-brand hover:bg-blue-brand/10">Ver todos <ArrowRight size={14} /></Link>}
      />
      {cs.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border-2 border-dashed border-line px-4 py-8 text-center text-sm text-muted">Al alquilar o reservar una habitación aparece aquí su contrato.</p>
      ) : (
        <>
          <StatStrip items={statsContratos(resumenContratos(cs))} />
          <Card className="mt-4 !p-0">
            <ContractsTable items={cs} limit={6} />
          </Card>
        </>
      )}
    </section>
  );
}

/** Resumen de pendientes (facturas, gastos, impuestos y fianzas) con enlace a la página. */
function SeccionPendientes() {
  const { db } = useData();
  const p = pendientes(db);
  const stats: Stat[] = [
    { label: "Por cobrar", value: eur0f(p.porCobrar), tone: "text-ingreso", sub: `${p.facturas.length} ${p.facturas.length === 1 ? "factura" : "facturas"}` },
    { label: "Por pagar", value: eur0f(p.porPagar), tone: "text-gasto", sub: `${p.gastos.length} gastos · ${p.impuestos.length} impuestos` },
    { label: "Impuestos", value: eur0f(p.totalImpuestos), tone: p.impuestos.length ? "text-gasto" : undefined, sub: `${p.impuestos.length} pendientes` },
    { label: "Fianzas", value: eur0f(p.totalFianzas), tone: "text-ocupacion", sub: `${p.fianzas.length} en depósito` },
  ];
  return (
    <section id="pendientes" className="scroll-mt-20">
      <SectionHeader
        icon={<Receipt size={20} />}
        iconCls="bg-[#FEE2E2] text-[#b54848]"
        title="Pendientes"
        sub={p.vencidos ? `${p.vencidos} ${p.vencidos === 1 ? "vencido" : "vencidos"} pasados de fecha` : "Facturas, gastos, impuestos y fianzas"}
        action={<Link href="/pendientes" className="inline-flex h-8 items-center gap-1 rounded-xl px-3 text-[13px] font-medium text-blue-brand hover:bg-blue-brand/10">Ver y gestionar <ArrowRight size={14} /></Link>}
      />
      <StatStrip items={stats} />
    </section>
  );
}

/** Tareas de Pedro: avisar la renovación de los contratos que vencen en 30 días o menos. */
function SeccionTareasPedro() {
  const { db, update } = useData();
  const tareas = tareasRenovacion(db);

  const th = "px-3 py-3 font-medium whitespace-nowrap";
  const td = "px-3 py-2.5 whitespace-nowrap";
  return (
    <section id="tareas-pedro" className="scroll-mt-20">
      <SectionHeader
        icon={<BellRing size={20} />}
        iconCls="bg-[#FEF3C7] text-[#B45309]"
        title="Tareas de Pedro"
        count={tareas.length}
        sub={`Avisar de la renovación ${TAREA_RENOVACION_DIAS} días antes de que venza cada contrato`}
      />
      {tareas.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border-2 border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          Pedro está al día: ningún contrato vence en los próximos {TAREA_RENOVACION_DIAS} días.
        </p>
      ) : (
        <Card className="!p-0">
          <div className="scroll-thin overflow-x-auto">
            <table className="num w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className={th}>Piso · Habitación</th>
                  <th className={th}>Inquilino</th>
                  <th className={th}>Teléfono</th>
                  <th className={th}>Fin de contrato</th>
                  <th className={th}>Vence</th>
                  <th className={cx(th, "text-right")}>Tarea</th>
                </tr>
              </thead>
              <tbody>
                {tareas.map(({ room: r, property: p, dias }) => (
                  <tr key={r.id} className="border-b border-line last:border-0 hover:bg-page/60">
                    <td className={td}>
                      <Link href={fichaUrl(p.id, "habitaciones")} className="font-medium hover:text-blue-brand">{p.name}</Link>
                      <span className="text-ink-2"> · {r.name}</span>
                    </td>
                    <td className={cx(td, "max-w-44 truncate")}>{r.tenant_name || "—"}</td>
                    <td className={td}>
                      {r.tenant_phone ? (
                        <a href={`tel:${r.tenant_phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1.5 text-ink-2 hover:text-blue-brand">
                          <Phone size={13} className="text-muted" />{r.tenant_phone}
                        </a>
                      ) : <span className="text-muted">—</span>}
                    </td>
                    <td className={td}>{datef(r.end_date)}</td>
                    <td className={td}><Vence dias={dias} /></td>
                    <td className={cx(td, "text-right")}>
                      <button
                        type="button"
                        onClick={() => update("rooms", r.id, { renewal_done_for: r.end_date })}
                        title="Marcar que Pedro ya ha avisado de esta renovación. Si cambia el fin de contrato, la tarea volverá a aparecer."
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#DBEAFE] px-3 py-1 text-xs font-medium text-[#1D4ED8] transition hover:brightness-95"
                      >
                        <Check size={13} /> Marcar avisado
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </section>
  );
}

/** Cobros de renta del mes en curso: una fila por habitación alquilada, con su toggle de pagado. */
function SeccionCobros() {
  const { db, update } = useData();
  const mes = monthOf(todayISO());
  const mesLabel = `${MESES[month0Of(mes)]} ${yearOf(mes)}`;
  const props = new Map(db.properties.filter((p) => p.category === "habitaciones").map((p) => [p.id, p]));
  const filas = db.rooms
    .filter((r) => r.status === "alquilada" && props.has(r.property_id))
    .map((r) => ({ r, p: props.get(r.property_id)!, pagado: r.rent_paid.includes(mes) }))
    .sort((a, b) => Number(a.pagado) - Number(b.pagado) || a.p.name.localeCompare(b.p.name, "es") || a.r.name.localeCompare(b.r.name, "es", { numeric: true }));

  const pagadas = filas.filter((f) => f.pagado);
  const totalRenta = r2(filas.reduce((a, f) => a + f.r.rent, 0));
  const cobrado = r2(pagadas.reduce((a, f) => a + f.r.rent, 0));
  const stats: Stat[] = [
    { label: `Cobros de ${mesLabel}`, value: `${pagadas.length}/${filas.length}`, tone: "text-beneficio", sub: "Habitaciones al corriente" },
    { label: "Cobrado", value: eur0f(cobrado), tone: "text-ingreso", sub: `De ${eur0f(totalRenta)} de renta` },
    { label: "Pendiente", value: eur0f(r2(totalRenta - cobrado)), tone: totalRenta - cobrado > 0 ? "text-gasto" : undefined, sub: `${filas.length - pagadas.length} sin cobrar` },
    { label: "Inquilinos", value: filas.length, sub: "Con habitación alquilada" },
  ];

  const th = "px-3 py-3 font-medium whitespace-nowrap";
  const td = "px-3 py-2.5 whitespace-nowrap";
  return (
    <section id="cobros" className="scroll-mt-20">
      <SectionHeader
        icon={<Wallet size={20} />}
        iconCls="bg-[#DCFCE7] text-[#15803D]"
        title="Cobros de renta"
        count={filas.length}
        sub={`Marca si cada inquilino ha pagado la renta de ${mesLabel.toLowerCase()}`}
      />
      {filas.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border-2 border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          Cuando una habitación esté alquilada aparece aquí para marcar su pago mensual.
        </p>
      ) : (
        <>
          <StatStrip items={stats} />
          <Card className="mt-4 !p-0">
            <div className="scroll-thin overflow-x-auto">
              <table className="num w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className={th}>Piso · Habitación</th>
                    <th className={th}>Inquilino</th>
                    <th className={th}>Teléfono</th>
                    <th className={cx(th, "text-right")}>Renta</th>
                    <th className={cx(th, "text-center")}>{mesLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map(({ r, p, pagado }) => (
                    <tr key={r.id} className="border-b border-line last:border-0 hover:bg-page/60">
                      <td className={td}>
                        <Link href={fichaUrl(p.id, "habitaciones")} className="font-medium hover:text-blue-brand">{p.name}</Link>
                        <span className="text-ink-2"> · {r.name}</span>
                      </td>
                      <td className={cx(td, "max-w-44 truncate")}>{r.tenant_name || "—"}</td>
                      <td className={td}>
                        {r.tenant_phone ? (
                          <a href={`tel:${r.tenant_phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1.5 text-ink-2 hover:text-blue-brand">
                            <Phone size={13} className="text-muted" />{r.tenant_phone}
                          </a>
                        ) : <span className="text-muted">—</span>}
                      </td>
                      <td className={cx(td, "text-right font-semibold")}>{eur0f(r.rent)}<span className="font-normal text-muted"> /mes</span></td>
                      <td className={cx(td, "text-center")}>
                        <button
                          type="button"
                          onClick={() => update("rooms", r.id, { rent_paid: toggleMes(r.rent_paid, mes) })}
                          title={pagado ? `Pagado en ${mesLabel}. Pulsa para desmarcar.` : `Sin pagar. Pulsa cuando cobres ${mesLabel}.`}
                          className={cx(
                            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition hover:brightness-95",
                            pagado ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#FEF3C7] text-[#B45309]",
                          )}
                        >
                          {pagado ? <><Check size={13} /> Pagado</> : "Sin pagar"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </section>
  );
}

/** Cifras de la cabecera de cada sección (año en curso, hasta hoy). */
function resumen(cat: Category, props: Property[], stats: Map<string, StatsPropiedad>, db: DB): Stat[] {
  if (cat === "venta") {
    const valor = (ps: Property[]) => eur0f(ps.reduce((a, p) => a + (p.price ?? 0), 0));
    const enVenta = props.filter((p) => p.status === "disponible");
    const reservadas = props.filter((p) => p.status === "reservado" || p.status === "arras");
    const vendidas = props.filter((p) => p.status === "vendida");
    return [
      { label: "En venta", value: enVenta.length, sub: valor(enVenta) },
      { label: "Reservadas o en arras", value: reservadas.length, sub: valor(reservadas) },
      { label: "Vendidas", value: vendidas.length, sub: valor(vendidas) },
      { label: "Valor en cartera", value: valor(props.filter((p) => p.status !== "vendida")), tone: "text-ingreso", sub: "Sin contar las vendidas" },
    ];
  }

  const ids = new Set(props.map((p) => p.id));

  if (cat === "habitaciones") {
    const h = resumenHabitaciones(db.rooms.filter((r) => ids.has(r.property_id)));
    const ocup = pctf(h.total ? h.alquiladas / h.total : null);
    return [
      { label: "Habitaciones", value: h.total, sub: `En ${props.length} ${props.length === 1 ? "piso" : "pisos"}` },
      { label: "Alquiladas", value: h.alquiladas, tone: "text-beneficio", sub: h.reservadas ? `${ocup} · ${h.reservadas} ${h.reservadas === 1 ? "reservada" : "reservadas"}` : `${ocup} de ocupación` },
      { label: "Libres", value: h.libres, tone: h.libres ? "text-[#15803D]" : undefined, sub: h.libres ? `${eur0f(h.porAlquilar)} /mes por alquilar` : "Todo ocupado" },
      { label: "Renta mensual", value: eur0f(h.renta), tone: "text-ingreso", sub: `De ${eur0f(h.potencial)} con todas alquiladas` },
    ];
  }

  const hoy = todayISO();
  const year = yearOf(hoy);
  const st = props.map((p) => stats.get(p.id)!);
  const registros = registrosDelAnio(db, props);
  const n = contarReservas(registros);
  const ingresos = r2(st.reduce((a, s) => a + s.ingresos, 0));
  const margen = r2(st.reduce((a, s) => a + s.margen, 0));
  // Media de las propiedades con datos de noches; las que no tienen ninguno no cuentan.
  const conOcupacion = st.filter((s) => s.ocupacion != null);
  const media = conOcupacion.length ? conOcupacion.reduce((a, s) => a + s.ocupacion!, 0) / conOcupacion.length : null;
  // Resúmenes y reservas sin facturar cuentan uno a uno.
  const sinFacturar = registros.filter((b) => !b.invoiced);
  return [
    { label: `Ingresos ${year}`, value: eurf(ingresos), tone: "text-ingreso", sub: <>{n.reservas} {n.reservas === 1 ? "reserva" : "reservas"}<AvisoSinDesglose n={n.sinDesglose} /></> },
    { label: "Margen agencia", value: eurf(margen), tone: margen < 0 ? "text-gasto" : "text-beneficio", sub: "Gestión y subarriendo" },
    { label: "Ocupación media", value: pctf(media), tone: "text-ocupacion", sub: periodoOcupacion(props, stats, hoy) },
    { label: "Sin facturar", value: sinFacturar.length, sub: sinFacturar.some((b) => b.kind === "resumen") ? `Reservas y resúmenes de ${year}` : `Reservas de ${year}` },
  ];
}

/** «Del 1 ene al 20/10/2026», más los meses que no cuentan por venir de resúmenes sin noches. */
function periodoOcupacion(props: Property[], stats: Map<string, StatsPropiedad>, hoy: string) {
  const base = `Del 1 ene al ${datef(hoy)}`;
  const sin = props.map((p) => ({ p, ex: stats.get(p.id)!.ocupacionExcluye })).filter((x) => x.ex.length);
  if (!sin.length) return base;
  const iguales = sin.length === props.length && sin.every((x) => rangoMeses(x.ex) === rangoMeses(sin[0].ex));
  const linea = iguales ? `Sin ${rangoMeses(sin[0].ex)}: resúmenes sin noches` : `Sin noches: ${sin.map(({ p, ex }) => `${p.name} ${rangoMeses(ex)}`).join(" · ")}`;
  // Segunda línea; si no cabe, completa al pasar el ratón.
  return <span title={`${base}. ${linea}. Esos meses no cuentan en la ocupación.`}>{base}<br />{linea}</span>;
}

/** Reservas y resúmenes del año en curso de unas propiedades. */
function registrosDelAnio(db: DB, props: Property[]) {
  const ids = new Set(props.map((p) => p.id));
  const year = yearOf(todayISO());
  return db.bookings.filter((b) => ids.has(b.property_id) && yearOf(b.month) === year);
}
