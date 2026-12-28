"use client";

// Alquileres: los pisos de habitaciones (larga duración) con sus KPIs, avisos
// y cifras de ocupación. Cada KPI y cada chip filtra la tabla de abajo.

import { AlertTriangle, DoorOpen, Download, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { fichaUrl } from "@/components/domain";
import { Button, Card, cx, FilterChip, PageBanner } from "@/components/ui";
import { FILTROS_PISO, filasPisos, kpisAlquileres, type FilaPiso, type FiltroPiso } from "@/lib/alquileres";
import { downloadXLSX } from "@/lib/export";
import { eur0f, todayISO } from "@/lib/format";
import { useData } from "@/lib/store";

const norm = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

type Orden = "avisos" | "nombre" | "ciudad" | "ocupacion" | "renta";

export function Pisos() {
  const { db } = useData();
  const [filtro, setFiltro] = useState<FiltroPiso>("todos");
  const [q, setQ] = useState("");
  const [orden, setOrden] = useState<Orden>("avisos");
  const [asc, setAsc] = useState(false);

  const filas = useMemo(() => filasPisos(db), [db]);
  const kpis = useMemo(() => kpisAlquileres(filas), [filas]);

  const buscadas = filas.filter((f) => !q.trim() || norm(`${f.p.name} ${f.p.address} ${f.p.city}`).includes(norm(q)));
  const contar = (test: (f: FilaPiso) => boolean) => buscadas.filter(test).length;
  const lista = ordenar(buscadas.filter(FILTROS_PISO.find((x) => x.v === filtro)!.test), orden, asc);

  const owner = (f: FilaPiso) => db.contacts.find((c) => c.id === f.p.owner_id)?.name ?? "—";

  function exportar() {
    downloadXLSX(
      `alquileres-${todayISO()}`,
      "Alquileres",
      ["Piso", "Dirección", "Ciudad", "Propietario", "Habitaciones", "Alquiladas", "Libres", "Renta €/mes", "Potencial €/mes", "Deuda €", "Avisos"],
      lista.map((f) => [f.p.name, f.p.address, f.p.city, owner(f), f.hab.total, f.hab.alquiladas, f.hab.libres, f.hab.renta, f.hab.potencial, f.deuda, f.avisos.map((a) => a.texto).join(" · ")]),
    );
  }

  function clickKpi(v: FiltroPiso) {
    setFiltro(v);
    document.getElementById("tabla-pisos")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
      <PageBanner title="Alquileres" sub="Pisos de habitaciones: ocupación, cobros e incidencias de un vistazo">
        <Button variant="onDark" icon={<Download size={16} />} onClick={exportar} disabled={!lista.length}>Exportar</Button>
      </PageBanner>

      {/* KPIs clicables */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7">
        {kpis.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => clickKpi(k.filtro)}
            className={cx(
              "rounded-[var(--radius-card)] bg-card p-4 text-left shadow-[var(--shadow-card)] transition hover:ring-2 hover:ring-blue-brand/20",
              filtro === k.filtro && k.filtro !== "todos" && "ring-2 ring-blue-brand/40",
            )}
          >
            <p className="text-[13px] font-medium text-ink-2">{k.label}</p>
            <p className={cx("num mt-1.5 text-[22px] leading-tight font-bold tracking-tight", k.tone ?? "text-ink")}>{k.value}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted">{k.sub}</p>
          </button>
        ))}
      </div>

      <div id="tabla-pisos" className="scroll-mt-20" />
      <Card className="mt-5 !p-0">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative sm:w-72">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar piso, dirección o ciudad" className="h-10 w-full rounded-xl border border-line bg-page pr-3 pl-9 text-sm outline-none focus:border-blue-brand focus:bg-card" />
          </div>
          <div className="scroll-thin -mx-1 flex gap-2 overflow-x-auto px-1 sm:flex-1">
            {FILTROS_PISO.map((f) => (
              <FilterChip key={f.v} active={filtro === f.v} count={contar(f.test)} onClick={() => setFiltro(f.v)}>{f.label}</FilterChip>
            ))}
          </div>
        </div>

        <div className="scroll-thin overflow-x-auto border-t border-line">
          <table className="num w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <Th label="Piso" col="nombre" {...{ orden, asc, setOrden, setAsc }} />
                <th className="px-3 py-3 font-medium">Propietario</th>
                <Th label="Ciudad" col="ciudad" {...{ orden, asc, setOrden, setAsc }} />
                <Th label="Ocupación" col="ocupacion" {...{ orden, asc, setOrden, setAsc }} />
                <Th label="Renta / potencial" col="renta" align="right" {...{ orden, asc, setOrden, setAsc }} />
                <Th label="Avisos" col="avisos" align="center" {...{ orden, asc, setOrden, setAsc }} />
              </tr>
            </thead>
            <tbody>
              {lista.map((f) => {
                const libre = f.hab.alquiladas + f.hab.reservadas === 0;
                return (
                  <tr key={f.p.id} className="border-b border-line last:border-0 hover:bg-page/60">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-3">
                        <Foto url={f.p.photo_url} alt={f.p.name} />
                        <div className="min-w-0">
                          <Link href={fichaUrl(f.p.id, "habitaciones")} className="font-medium hover:text-blue-brand">{f.p.name}</Link>
                          {f.p.address && <p className="truncate text-xs text-muted">{f.p.address}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="max-w-44 truncate px-3 py-2.5 text-ink-2">{owner(f)}</td>
                    <td className="px-3 py-2.5 text-ink-2">{f.p.city ?? "—"}</td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        {f.p.rental_mode === "convencional" && (
                          <span className="inline-flex items-center rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-xs font-medium text-[#6D28D9]">Convencional</span>
                        )}
                        {libre ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-medium text-[#15803D]">Libre</span>
                        ) : f.p.rental_mode === "convencional" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DBEAFE] px-2.5 py-0.5 text-xs font-medium text-[#1D4ED8]">Alquilado</span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DBEAFE] px-2.5 py-0.5 text-xs font-medium text-[#1D4ED8]">
                            Ocupado {f.hab.alquiladas}/{f.hab.total}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <span className="font-semibold text-ingreso">{eur0f(f.hab.renta)}</span>
                      <span className="text-muted"> de {eur0f(f.hab.potencial)}</span>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {f.avisos.length ? (
                        <span
                          title={f.avisos.map((a) => a.texto).join(" · ")}
                          className="inline-flex cursor-help items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-xs font-semibold text-[#b54848]"
                        >
                          <AlertTriangle size={12} /> {f.avisos.length}
                        </span>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!lista.length && <p className="px-4 py-10 text-center text-sm text-muted">No hay pisos que cumplan este filtro.</p>}
        </div>
      </Card>
    </>
  );
}

function ordenar(filas: FilaPiso[], orden: Orden, asc: boolean): FilaPiso[] {
  const val = (f: FilaPiso): number | string =>
    orden === "nombre" ? f.p.name
    : orden === "ciudad" ? f.p.city ?? ""
    : orden === "ocupacion" ? (f.hab.total ? f.hab.alquiladas / f.hab.total : -1)
    : orden === "renta" ? f.hab.renta
    : f.avisos.length;
  const dir = asc ? 1 : -1;
  return [...filas].sort((a, b) => {
    const va = val(a), vb = val(b);
    const cmp = typeof va === "string" ? va.localeCompare(vb as string, "es") : (va as number) - (vb as number);
    return cmp * dir || a.p.name.localeCompare(b.p.name, "es");
  });
}

function Th({ label, col, orden, asc, setOrden, setAsc, align }: { label: string; col: Orden; orden: Orden; asc: boolean; setOrden: (o: Orden) => void; setAsc: (a: boolean) => void; align?: "right" | "center" }) {
  const activo = orden === col;
  return (
    <th className={cx("px-3 py-3 font-medium", align === "right" && "text-right", align === "center" && "text-center")}>
      <button
        type="button"
        onClick={() => (activo ? setAsc(!asc) : (setOrden(col), setAsc(false)))}
        className={cx("inline-flex items-center gap-1 hover:text-ink", activo && "text-ink")}
      >
        {label}
        <span className="text-[10px]">{activo ? (asc ? "▲" : "▼") : ""}</span>
      </button>
    </th>
  );
}

function Foto({ url, alt }: { url: string | null; alt: string }) {
  if (url) return <img src={url} alt={alt} className="size-10 shrink-0 rounded-lg object-cover" />;
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#EDE9FE] text-[#6D28D9]">
      <DoorOpen size={18} />
    </span>
  );
}
