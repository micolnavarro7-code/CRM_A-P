"use client";

// Cartera de propiedades agrupada en sus tres líneas de negocio.

import { FileBarChart, Plus } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { IngresosPorCanal } from "@/components/bookings/IngresosPorCanal";
import { AvisoSinDesglose, CATEGORIES, CATEGORY, MODEL, STATUS } from "@/components/domain";
import { PropertyCard } from "@/components/properties/PropertyCard";
import { PropertyForm } from "@/components/properties/PropertyForm";
import { Button, Card, PageBanner, SectionHeader, StatStrip, type Stat } from "@/components/ui";
import { contarReservas } from "@/lib/calc";
import { downloadCSV } from "@/lib/export";
import { datef, eur0f, eurf, pctf, r2, rangoMeses, todayISO, yearOf } from "@/lib/format";
import { resumenHabitaciones, statsPropiedad, type StatsPropiedad } from "@/lib/stats";
import { useData } from "@/lib/store";
import type { Category, DB, Property } from "@/lib/types";

export function Propiedades() {
  const { db } = useData();
  const [form, setForm] = useState<Category | null>(null);
  const stats = useMemo(() => new Map(db.properties.map((p) => [p.id, statsPropiedad(p, db)])), [db]);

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
      <PageBanner title="Propiedades" sub={`${db.properties.length} propiedades en cartera`}>
        <Button variant="onDark" icon={<FileBarChart size={16} />} onClick={exportar}>Exportar</Button>
        <Button icon={<Plus size={16} />} onClick={() => setForm("turistico")}>Agregar propiedad</Button>
      </PageBanner>

      <div className="flex flex-col gap-10">
        {CATEGORIES.map((c) => {
          const order = CATEGORY[c].statuses;
          const props = db.properties.filter((p) => p.category === c).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
          return (
            <Seccion
              key={c}
              cat={c}
              props={props}
              stats={stats}
              resumen={resumen(c, props, stats, db)}
              extra={c === "turistico" && <IngresosPorCanal bookings={registrosDelAnio(db, props)} titulo={`Ingresos ${yearOf(todayISO())} por canal`} />}
              onAdd={() => setForm(c)}
            />
          );
        })}
      </div>

      {form && <PropertyForm open category={form} onClose={() => setForm(null)} />}
    </>
  );
}

function Seccion({ cat, props, stats, resumen, extra, onAdd }: { cat: Category; props: Property[]; stats: Map<string, StatsPropiedad>; resumen: Stat[]; extra?: ReactNode; onAdd: () => void }) {
  const c = CATEGORY[cat];
  const Icon = c.icon;
  return (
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
  const conOcupacion = st.filter((s) => s.ocupacion != null);
  const media = conOcupacion.length ? conOcupacion.reduce((a, s) => a + s.ocupacion!, 0) / conOcupacion.length : null;
  const sinFacturar = registros.filter((b) => !b.invoiced);
  return [
    { label: `Ingresos ${year}`, value: eurf(ingresos), tone: "text-ingreso", sub: <>{n.reservas} {n.reservas === 1 ? "reserva" : "reservas"}<AvisoSinDesglose n={n.sinDesglose} /></> },
    { label: "Margen agencia", value: eurf(margen), tone: margen < 0 ? "text-gasto" : "text-beneficio", sub: "Gestión y subarriendo" },
    { label: "Ocupación media", value: pctf(media), tone: "text-ocupacion", sub: periodoOcupacion(props, stats, hoy) },
    { label: "Sin facturar", value: sinFacturar.length, sub: sinFacturar.some((b) => b.kind === "resumen") ? `Reservas y resúmenes de ${year}` : `Reservas de ${year}` },
  ];
}

function periodoOcupacion(props: Property[], stats: Map<string, StatsPropiedad>, hoy: string) {
  const base = `Del 1 ene al ${datef(hoy)}`;
  const sin = props.map((p) => ({ p, ex: stats.get(p.id)!.ocupacionExcluye })).filter((x) => x.ex.length);
  if (!sin.length) return base;
  const iguales = sin.length === props.length && sin.every((x) => rangoMeses(x.ex) === rangoMeses(sin[0].ex));
  const linea = iguales ? `Sin ${rangoMeses(sin[0].ex)}: resúmenes sin noches` : `Sin noches: ${sin.map(({ p, ex }) => `${p.name} ${rangoMeses(ex)}`).join(" · ")}`;
  return <span title={`${base}. ${linea}. Esos meses no cuentan en la ocupación.`}>{base}<br />{linea}</span>;
}

function registrosDelAnio(db: DB, props: Property[]) {
  const ids = new Set(props.map((p) => p.id));
  const year = yearOf(todayISO());
  return db.bookings.filter((b) => ids.has(b.property_id) && yearOf(b.month) === year);
}
