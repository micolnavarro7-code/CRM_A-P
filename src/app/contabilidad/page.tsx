"use client";

import { Building2, Calculator, Download, Receipt, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { fichaUrl } from "@/components/domain";
import { Badge, Button, Card, cx, Empty, FilterChip, PageBanner, SectionHeader, StatStrip, YearNav, type Stat } from "@/components/ui";
import {
  aniosConMovimientos,
  cajaPorSocio,
  cuentasSocios,
  enPeriodo,
  firmado,
  PAGO,
  resumenPorInmueble,
  serieDe,
  totales,
  totalesEfectivo,
  type Periodo,
} from "@/lib/contabilidad";
import { downloadCSV } from "@/lib/export";
import { datef, eur0f, eurf } from "@/lib/format";
import { useData } from "@/lib/store";

const TRIMS = [1, 2, 3, 4] as const;
const td = "px-3 py-2.5 whitespace-nowrap";

export default function Contabilidad() {
  const { db } = useData();
  const anios = useMemo(() => aniosConMovimientos(db), [db]);
  // Abre en el año en curso si tiene movimientos; si no, en el más reciente.
  const [year, setYear] = useState(() => {
    const now = new Date().getFullYear();
    return anios.includes(now) ? now : anios[0] ?? now;
  });
  const [quarter, setQuarter] = useState<number | undefined>(undefined);
  const periodo: Periodo = useMemo(() => ({ year, quarter }), [year, quarter]);

  const nombre = useMemo(() => new Map(db.properties.map((p) => [p.id, p.name])), [db.properties]);
  const socioNombre = useMemo(() => new Map(db.partners.map((s) => [s.id, s.name])), [db.partners]);

  const movs = useMemo(
    () => db.transactions.filter((t) => enPeriodo(t, periodo)).sort((a, b) => b.date.localeCompare(a.date)),
    [db.transactions, periodo],
  );
  const { filas, total } = useMemo(() => resumenPorInmueble(db, periodo), [db, periodo]);
  const caja = useMemo(() => cajaPorSocio(db, periodo), [db, periodo]);
  const socios = useMemo(() => cuentasSocios(db, periodo), [db, periodo]);
  const tot = useMemo(() => totales(db, periodo), [db, periodo]);
  const efe = useMemo(() => totalesEfectivo(db, periodo), [db, periodo]);

  const stats: Stat[] = [
    { label: "Ingresos", value: eur0f(tot.ingresos), tone: "text-ingreso", sub: total.comisionAP ? `${eur0f(total.comisionAP)} comisión A&P` : undefined },
    { label: "Gastos (empresa)", value: eur0f(tot.gastos), tone: "text-gasto", sub: "deducibles" },
    { label: "Margen", value: eur0f(tot.margen), tone: tot.margen < 0 ? "text-gasto" : "text-beneficio" },
    { label: "Efectivo neto", value: eur0f(efe.neto), tone: efe.neto < 0 ? "text-gasto" : undefined, sub: `${efe.n} ${efe.n === 1 ? "movimiento" : "movimientos"} en efectivo` },
  ];

  const periodoTxt = quarter ? `${quarter}T ${year}` : String(year);

  function exportar() {
    const rows = movs.map((t) => [
      datef(t.date),
      t.concept,
      t.category,
      t.property_id ? nombre.get(t.property_id) ?? null : null,
      PAGO[t.payment_method].label,
      t.scope === "personal" ? `Personal · ${socioNombre.get(t.partner_id ?? "") ?? "socio"}` : "Empresa",
      t.invoice_ref ?? "",
      t.has_receipt ? "Sí" : "No",
      t.status,
      firmado(t),
    ]);
    downloadCSV(`contabilidad-${periodoTxt.replace(" ", "-")}`, ["Fecha", "Concepto", "Categoría", "Inmueble", "Pago", "Ámbito", "Factura", "Justificante", "Estado", "Importe €"], rows);
  }

  return (
    <>
      <PageBanner title="Contabilidad" sub="Dinero real que entra y sale de la gestión: ingresos, gastos de empresa y cuentas con los socios">
        <Button variant="onDark" icon={<Download size={16} />} onClick={exportar} disabled={!movs.length}>Exportar</Button>
      </PageBanner>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <YearNav year={year} onChange={setYear} />
        <div className="flex flex-wrap gap-1.5">
          <FilterChip active={quarter === undefined} onClick={() => setQuarter(undefined)}>Todo el año</FilterChip>
          {TRIMS.map((q) => (
            <FilterChip key={q} active={quarter === q} onClick={() => setQuarter(q)}>{q}T</FilterChip>
          ))}
        </div>
      </div>

      <StatStrip items={stats} />

      {movs.length === 0 ? (
        <Card className="mt-8">
          <Empty icon={<Calculator size={32} />} title={`Sin movimientos en ${periodoTxt}`}>
            Los ingresos y gastos que registres aparecerán aquí, con su resumen por inmueble y las cuentas con los socios.
          </Empty>
        </Card>
      ) : (
        <div className="mt-8 flex flex-col gap-8">
          {/* Resumen por inmueble */}
          <section>
            <SectionHeader icon={<Building2 size={20} />} iconCls="bg-[#DBEAFE] text-[#1D4ED8]" title="Resumen por inmueble" count={filas.length} sub="Gastos personales de socios aparte" />
            <Card className="!p-0">
              <div className="scroll-thin overflow-x-auto">
                <table className="num w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className={td}>Inmueble</th>
                      <th className={cx(td, "text-right")}>Ingresos</th>
                      <th className={cx(td, "text-right")}>Gastos</th>
                      <th className={cx(td, "text-right")}>Comisión A&P</th>
                      <th className={cx(td, "text-right")}>Margen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((f) => (
                      <tr key={f.property_id ?? "sin"} className="border-b border-line last:border-0 hover:bg-page/60">
                        <td className={cx(td, "font-medium")}>
                          {f.property_id ? (
                            <Link href={fichaUrl(f.property_id)} className="hover:text-blue-brand">{nombre.get(f.property_id) ?? "—"}</Link>
                          ) : (
                            <span className="text-ink-2">Sin inmueble</span>
                          )}
                        </td>
                        <td className={cx(td, "text-right text-ingreso")}>{f.ingresos ? eurf(f.ingresos) : "—"}</td>
                        <td className={cx(td, "text-right text-gasto")}>{f.gastos ? eurf(f.gastos) : "—"}</td>
                        <td className={cx(td, "text-right text-ink-2")}>{f.comisionAP ? eurf(f.comisionAP) : "—"}</td>
                        <td className={cx(td, "text-right font-semibold", f.margen < 0 ? "text-gasto" : "text-beneficio")}>{eurf(f.margen)}</td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-line bg-page/40 font-semibold">
                      <td className={td}>Total</td>
                      <td className={cx(td, "text-right text-ingreso")}>{eurf(total.ingresos)}</td>
                      <td className={cx(td, "text-right text-gasto")}>{eurf(total.gastos)}</td>
                      <td className={cx(td, "text-right text-ink-2")}>{eurf(total.comisionAP)}</td>
                      <td className={cx(td, "text-right", total.margen < 0 ? "text-gasto" : "text-beneficio")}>{eurf(total.margen)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Card>
          </section>

          {/* Caja por socio: lo que ha movido cada uno (hoja Pedro/Alex) */}
          {caja.length > 0 && (
            <section>
              <SectionHeader icon={<Wallet size={20} />} iconCls="bg-[#DBEAFE] text-[#1D4ED8]" title="Caja por socio" count={caja.length} sub="Neto que ha movido cada socio en el periodo" />
              <Card className="!p-0">
                <div className="scroll-thin overflow-x-auto">
                  <table className="num w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-line text-left text-xs text-muted">
                        <th className={td}>Socio</th>
                        <th className={cx(td, "text-right")}>Entradas</th>
                        <th className={cx(td, "text-right")}>Salidas</th>
                        <th className={cx(td, "text-right")}>Neto</th>
                        <th className={cx(td, "text-right")}>Movs.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {caja.map((c) => (
                        <tr key={c.partner_id} className="border-b border-line last:border-0 hover:bg-page/60">
                          <td className={cx(td, "font-medium")}>{socioNombre.get(c.partner_id) ?? "—"}</td>
                          <td className={cx(td, "text-right text-ingreso")}>{c.ingresos ? eurf(c.ingresos) : "—"}</td>
                          <td className={cx(td, "text-right text-gasto")}>{c.gastos ? eurf(c.gastos) : "—"}</td>
                          <td className={cx(td, "text-right font-semibold", c.neto < 0 ? "text-gasto" : "text-beneficio")}>{eurf(c.neto)}</td>
                          <td className={cx(td, "text-right text-ink-2")}>{c.n}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </section>
          )}

          {/* Cuentas con los socios (gastos personales pagados por la empresa) */}
          {socios.length > 0 && (
            <section>
              <SectionHeader icon={<Users size={20} />} iconCls="bg-[#EDE9FE] text-[#6D28D9]" title="Cuentas con los socios" count={socios.length} sub="Gastos personales pagados por la empresa (no deducibles)" />
              <Card className="!p-0">
                <div className="scroll-thin overflow-x-auto">
                  <table className="num w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="border-b border-line text-left text-xs text-muted">
                        <th className={td}>Socio</th>
                        <th className={cx(td, "text-right")}>Anticipos</th>
                        <th className={cx(td, "text-right")}>Retribuciones</th>
                        <th className={cx(td, "text-right")}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {socios.map((c) => (
                        <tr key={c.partner_id} className="border-b border-line last:border-0 hover:bg-page/60">
                          <td className={cx(td, "font-medium")}>{socioNombre.get(c.partner_id) ?? "—"}</td>
                          <td className={cx(td, "text-right text-ink-2")}>{c.anticipos ? eurf(c.anticipos) : "—"}</td>
                          <td className={cx(td, "text-right text-ink-2")}>{c.retribuciones ? eurf(c.retribuciones) : "—"}</td>
                          <td className={cx(td, "text-right font-semibold")}>{eurf(c.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </section>
          )}

          {/* Movimientos */}
          <section>
            <SectionHeader icon={<Receipt size={20} />} iconCls="bg-[#DCFCE7] text-[#15803D]" title="Movimientos" count={movs.length} sub={periodoTxt} />
            <Card className="!p-0">
              <div className="scroll-thin overflow-x-auto">
                <table className="num w-full min-w-[820px] text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className={td}>Concepto</th>
                      <th className={td}>Fecha</th>
                      <th className={td}>Pago</th>
                      <th className={td}>Factura</th>
                      <th className={cx(td, "text-right")}>Importe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movs.map((t) => {
                      const pago = PAGO[t.payment_method];
                      const Icon = pago.icon;
                      const serie = serieDe(t.invoice_ref);
                      return (
                        <tr key={t.id} className="border-b border-line last:border-0 hover:bg-page/60">
                          <td className={td}>
                            <span className="font-medium">{t.concept}</span>
                            {t.property_id && <Link href={fichaUrl(t.property_id)} className="ml-2 text-xs text-muted hover:text-blue-brand">{nombre.get(t.property_id)}</Link>}
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span className="text-xs text-muted">{t.category}</span>
                              {t.partner_id && (
                                <Badge className="bg-[#DBEAFE] text-[#1D4ED8]">{socioNombre.get(t.partner_id) ?? "socio"}</Badge>
                              )}
                              {t.scope === "personal" && (
                                <Badge className="bg-[#EDE9FE] text-[#6D28D9]">personal{t.partner_entry ? ` · ${t.partner_entry}` : ""}</Badge>
                              )}
                              {t.status === "pendiente" && <Badge className="bg-[#FEF3C7] text-[#B45309]">Pendiente</Badge>}
                            </div>
                          </td>
                          <td className={cx(td, "text-ink-2")}>{datef(t.date)}</td>
                          <td className={td}>
                            <Badge className={pago.cls}><Icon size={12} /> {pago.label}</Badge>
                          </td>
                          <td className={cx(td, "text-ink-2")}>
                            {t.invoice_ref ? (
                              <span className="inline-flex items-center gap-1.5">
                                {serie && <Badge className="bg-page text-muted">{serie}</Badge>}
                                <span className="text-xs">{t.invoice_ref}</span>
                              </span>
                            ) : t.has_receipt ? (
                              <span className="inline-flex items-center gap-1 text-xs text-muted"><Receipt size={13} /> justificante</span>
                            ) : (
                              <span className="text-xs text-muted">—</span>
                            )}
                          </td>
                          <td className={cx(td, "text-right font-semibold", t.kind === "ingreso" ? "text-ingreso" : "text-gasto")}>{eurf(firmado(t))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </section>
        </div>
      )}
    </>
  );
}
