"use client";

// Almacén de datos de la app. Carga todas las tablas al inicio (el volumen de
// una gestora cabe de sobra en memoria) y expone CRUD genérico por tabla.
//   · Con Supabase configurado → lee/escribe en Postgres.
//   · Sin credenciales         → modo local: datos de ejemplo en localStorage.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { buildSeed, ejemplosHabitaciones } from "./seed";
import { supabase } from "./supabase";
import { TABLES, type DB, type Property, type TableName, type Tables } from "./types";

const LS_KEY = "ap-crm-db-v1";

const empty = (): DB => Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as DB;

function loadLocal(): DB {
  return readLocal() ?? buildSeed();
}

/** Añade una fila a los datos locales (lo usa el enlace público sin DataProvider). */
export function appendLocalRow<T extends TableName>(table: T, row: Tables[T]) {
  const db = loadLocal();
  (db[table] as Tables[T][]).push(row);
  saveLocal(db);
}

/** Actualiza una fila de los datos locales (lo usa la firma remota sin DataProvider). */
export function updateLocalRow<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) {
  const db = loadLocal();
  db[table] = (db[table] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...patch } : r)) as DB[T];
  saveLocal(db);
}

/** Datos guardados en este navegador (modo local), ya migrados al formato actual; null si no hay. */
export function readLocal(): DB | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      const db: DB = { ...empty(), ...saved };
      // Datos guardados antes de la simplificación (portafolios, operación alquiler/venta).
      delete (db as Partial<Record<string, unknown>>).portfolios;
      db.properties = db.properties.map(migrarPropiedad);
      // Datos anteriores a las habitaciones: se añaden una vez los pisos de ejemplo.
      if (!("rooms" in saved)) {
        const ej = ejemplosHabitaciones();
        const ids = new Set(db.properties.map((p) => p.id));
        db.properties.push(...ej.properties.filter((p) => !ids.has(p.id)));
        db.rooms = ej.rooms.filter((r) => !ids.has(r.property_id));
        saveLocal(db);
      }
      // Habitaciones anteriores a los contratos: las de ejemplo toman su valor, el resto queda pendiente.
      if (db.rooms.some((r) => r.contract_done === undefined)) {
        const ej = new Map(ejemplosHabitaciones().rooms.map((r) => [`${r.property_id}|${r.name}`, r.contract_done]));
        db.rooms = db.rooms.map((r) => (r.contract_done === undefined ? { ...r, contract_done: ej.get(`${r.property_id}|${r.name}`) ?? false } : r));
        saveLocal(db);
      }
      // Reservas anteriores a los resúmenes mensuales: todas son reservas sueltas.
      if (db.bookings.some((b) => b.kind === undefined)) {
        db.bookings = db.bookings.map((b) => (b.kind === undefined ? { ...b, kind: "reserva", bookings_count: null, nights_occupied: null, channel_split: null } : b));
        saveLocal(db);
      }
      // Movimientos anteriores a la contabilidad interna (forma de pago, empresa/personal…).
      if (db.transactions.some((t) => (t as { payment_method?: unknown }).payment_method === undefined)) {
        db.transactions = db.transactions.map((t) => conContabilidad(t as unknown as Record<string, unknown>) as unknown as (typeof db.transactions)[number]);
        saveLocal(db);
      }
      // Habitaciones anteriores al teléfono, los pagos de renta y la tarea de renovación.
      if (db.rooms.some((r) => r.rent_paid === undefined || r.tenant_phone === undefined || r.renewal_done_for === undefined)) {
        db.rooms = db.rooms.map((r) => ({ ...r, tenant_phone: r.tenant_phone ?? null, rent_paid: r.rent_paid ?? [], renewal_done_for: r.renewal_done_for ?? null }));
        saveLocal(db);
      }
      // Habitaciones anteriores a Fase 1 (estado de contrato, datos del inquilino, IPC, facturado).
      if (db.rooms.some((r) => r.contract_status === undefined)) {
        db.rooms = db.rooms.map(conFase1);
        db.properties = db.properties.map(conCostesFijos);
        saveLocal(db);
      }
      // Incidencias anteriores a Fase 2 (categoría, habitación, responsable, origen, fotos).
      if (db.maintenance_tickets.some((t) => t.category === undefined)) {
        db.maintenance_tickets = db.maintenance_tickets.map(conIncidencia);
        saveLocal(db);
      }
      // Alquiler convencional (migración 0011): modo del piso y campos de la unidad.
      if (db.rooms.some((r) => (r as { utilities?: unknown }).utilities === undefined) || db.properties.some((p) => (p as { rental_mode?: unknown }).rental_mode === undefined)) {
        db.rooms = db.rooms.map(conConvencional);
        db.properties = db.properties.map((p) => ({ ...p, rental_mode: p.rental_mode ?? "habitaciones" }));
        saveLocal(db);
      }
      return db;
    }
  } catch {}
  return null;
}

/** Pasa una propiedad del formato antiguo (operation + 7 estados) al de categorías. */
function migrarPropiedad(old: Property & { operation?: string; portfolio_id?: string | null }): Property {
  const p = { ...old };
  const operation = p.operation;
  delete p.operation;
  delete p.portfolio_id;
  const status = (p.status as string) === "disponible_alquiler" || (p.status as string) === "disponible_venta" ? "disponible" : p.status;
  const category = p.category ?? (operation === "venta" ? "venta" : p.type === "Habitación" ? "habitaciones" : "turistico");
  const type = p.type === "Piso turístico" || p.type === "Habitación" ? "Piso" : p.type;
  // En habitaciones la ocupación va por habitación: el piso solo está disponible o en remodelación.
  return { ...p, category, status: category === "habitaciones" && status === "alquilada" ? "disponible" : status, type, commission_paid: p.commission_paid ?? [] };
}
function saveLocal(db: DB) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(db));
  } catch {}
}

type Store = {
  db: DB;
  ready: boolean;
  mode: "local" | "supabase";
  error: string | null;
  insert: <T extends TableName>(table: T, rows: Tables[T] | Tables[T][]) => Promise<void>;
  update: <T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) => Promise<void>;
  remove: <T extends TableName>(table: T, id: string) => Promise<void>;
  /** Solo modo local: vuelve a los datos de ejemplo. */
  resetLocal: () => void;
  /** Sube los datos de ejemplo a Supabase (tablas vacías). */
  seedRemote: () => Promise<void>;
  /** Sube a Supabase los datos guardados en este navegador en modo local (tablas vacías). */
  uploadLocal: () => Promise<void>;
};

// Supabase devuelve como mucho 1000 filas por consulta: se piden por páginas.
const PAGE = 1000;
// Tablas con created_at: se cargan en orden de alta, como en modo local.
const CON_ALTA = new Set<TableName>([
  "contacts", "properties", "rooms", "bookings", "transactions", "partners",
  "citas", "plantillas_hoja_visita", "hojas_visita", "hojas_visita_firmantes",
]);

/** Campos de Fase 1 (migración 0009) con sus valores por defecto, para habitaciones previas. */
function conFase1<T>(r: T): T {
  const x = r as Record<string, unknown>;
  return {
    ...x,
    contract_status: x.contract_status ?? (x.contract_done ? "firmado" : "sin_firmar"),
    tenant_email: x.tenant_email ?? null,
    tenant_document: x.tenant_document ?? null,
    co_tenants: x.co_tenants ?? [],
    ipc_update: x.ipc_update ?? false,
    ipc_date: x.ipc_date ?? null,
    rent_invoiced: x.rent_invoiced ?? [],
  } as T;
}

/** Costes fijos del piso (migración 0009) con sus valores por defecto, para propiedades previas. */
function conCostesFijos<T>(p: T): T {
  const x = p as Record<string, unknown>;
  return { ...x, ibi: x.ibi ?? null, comunidad: x.comunidad ?? null, seguro: x.seguro ?? null } as T;
}

/** Campos del alquiler convencional (migración 0011) con sus valores por defecto, para habitaciones previas. */
function conConvencional<T>(r: T): T {
  const x = r as Record<string, unknown>;
  return {
    ...x,
    deposit: x.deposit ?? null,
    deposit_date: x.deposit_date ?? null,
    deposit_returned_date: x.deposit_returned_date ?? null,
    duration_months: x.duration_months ?? null,
    occupants: x.occupants ?? null,
    pets: x.pets ?? false,
    extra_charges: x.extra_charges ?? null,
    utilities: x.utilities ?? {},
  } as T;
}

/** Campos de incidencias (migración 0010) con sus valores por defecto, para tickets previos. */
function conIncidencia<T>(t: T): T {
  const x = t as Record<string, unknown>;
  return { ...x, room_id: x.room_id ?? null, category: x.category ?? "otros", assignee: x.assignee ?? null, origin: x.origin ?? "interno", photos: x.photos ?? [] } as T;
}

/** Campos de contabilidad (migración 0008) con sus valores por defecto, para datos previos. */
function conContabilidad(t: Record<string, unknown>) {
  return {
    ...t,
    payment_method: t.payment_method ?? "banco",
    scope: t.scope ?? "empresa",
    partner_id: t.partner_id ?? null,
    partner_entry: t.partner_entry ?? null,
    has_receipt: t.has_receipt ?? false,
    invoice_ref: t.invoice_ref ?? null,
  };
}

async function fetchAll(sb: SupabaseClient, t: TableName) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = sb.from(t).select("*");
    if (CON_ALTA.has(t)) q = q.order("created_at");
    const { data, error } = await q.order("id").range(from, from + PAGE - 1);
    if (error) throw new Error(`${t}: ${error.message}`);
    // numeric llega como string desde PostgREST
    rows.push(...data.map(numerify));
    if (data.length < PAGE) return rows;
  }
}

/** Sube un juego de datos completo respetando las claves foráneas. Con upsert, si
 *  algo falla a medias se puede reintentar sin duplicar filas. */
async function uploadAll(sb: SupabaseClient, source: DB) {
  for (const t of TABLES) {
    const rows = source[t] as Record<string, unknown>[];
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await sb.from(t).upsert(rows.slice(i, i + 500));
      if (error) throw new Error(`${t}: ${error.message}`);
    }
  }
}

const Ctx = createContext<Store | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(empty);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mode = supabase ? "supabase" : "local";

  useEffect(() => {
    let cancel = false;
    (async () => {
      if (!supabase) {
        const local = loadLocal();
        if (!cancel) {
          setDb(local);
          setReady(true);
        }
        return;
      }
      const next = empty();
      // Sin fila en team_members, RLS devuelve las tablas vacías: mejor decirlo.
      const yo = await supabase.from("team_members").select("user_id").limit(1);
      if (!yo.error && !yo.data.length) {
        setError("tu usuario no tiene acceso a los datos del CRM. Pide que te den de alta en el equipo (tabla team_members).");
      } else {
        const res = await Promise.allSettled(TABLES.map((t) => fetchAll(supabase!, t)));
        res.forEach((r, i) => {
          if (r.status === "fulfilled") (next[TABLES[i]] as unknown[]) = r.value;
          else setError((r.reason as Error).message);
        });
        // Columnas añadidas en migraciones posteriores: si la BD aún no las tiene,
        // damos valores por defecto para que la app no se rompa al leer.
        next.rooms = next.rooms.map((r) => conConvencional(conFase1({ ...r, tenant_phone: r.tenant_phone ?? null, rent_paid: r.rent_paid ?? [], renewal_done_for: r.renewal_done_for ?? null })));
        next.properties = next.properties.map((p) => conCostesFijos({ ...p, commission_paid: p.commission_paid ?? [], rental_mode: p.rental_mode ?? "habitaciones" }));
        next.maintenance_tickets = next.maintenance_tickets.map(conIncidencia);
        next.transactions = next.transactions.map((t) => conContabilidad(t as unknown as Record<string, unknown>) as unknown as (typeof next.transactions)[number]);
      }
      if (!cancel) {
        setDb(next);
        setReady(true);
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  const commit = useCallback(
    (fn: (d: DB) => DB) =>
      setDb((prev) => {
        const next = fn(prev);
        if (!supabase) saveLocal(next);
        return next;
      }),
    [],
  );

  const insert: Store["insert"] = useCallback(
    async (table, rows) => {
      const list = Array.isArray(rows) ? rows : [rows];
      if (supabase) {
        const { error } = await supabase.from(table).insert(list as Record<string, unknown>[]);
        if (error) throw new Error(error.message);
      }
      commit((d) => ({ ...d, [table]: [...d[table], ...list] }));
    },
    [commit],
  );

  const update: Store["update"] = useCallback(
    async (table, id, patch) => {
      if (supabase) {
        const { error } = await supabase.from(table).update(patch as Record<string, unknown>).eq("id", id);
        if (error) throw new Error(error.message);
      }
      commit((d) => ({ ...d, [table]: (d[table] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
    },
    [commit],
  );

  const remove: Store["remove"] = useCallback(
    async (table, id) => {
      if (supabase) {
        const { error } = await supabase.from(table).delete().eq("id", id);
        if (error) throw new Error(error.message);
      }
      commit((d) => {
        const next = { ...d, [table]: (d[table] as { id: string }[]).filter((r) => r.id !== id) } as DB;
        // Replica el "on delete cascade" del esquema.
        if (table === "properties") {
          next.rooms = d.rooms.filter((r) => r.property_id !== id);
          next.bookings = d.bookings.filter((b) => b.property_id !== id);
          next.monthly_costs = d.monthly_costs.filter((c) => c.property_id !== id);
          next.maintenance_tickets = d.maintenance_tickets.filter((t) => t.property_id !== id);
          next.documents = d.documents.filter((x) => x.property_id !== id);
        }
        // Al borrar una hoja de visita caen sus firmantes (on delete cascade).
        if (table === "hojas_visita") {
          next.hojas_visita_firmantes = d.hojas_visita_firmantes.filter((f) => f.hoja_id !== id);
        }
        return next;
      });
    },
    [commit],
  );

  const resetLocal = useCallback(() => {
    const seed = buildSeed();
    saveLocal(seed);
    setDb(seed);
  }, []);

  const seedRemote = useCallback(async () => {
    if (!supabase) return;
    const seed = buildSeed();
    // Las citas y hojas de ejemplo quedan a nombre de quien sube los datos: si
    // no, el RLS por agente (migración 0011) se las ocultaría a sí mismo.
    const { data } = await supabase.auth.getUser();
    const me = data.user?.id;
    if (me) {
      seed.citas = seed.citas.map((c) => ({ ...c, agente_id: me }));
      seed.hojas_visita = seed.hojas_visita.map((h) => ({ ...h, agente_id: me }));
    }
    await uploadAll(supabase, seed);
    setDb(seed);
  }, []);

  const uploadLocal = useCallback(async () => {
    const local = readLocal();
    if (!supabase || !local) return;
    await uploadAll(supabase, local);
    setDb(local);
  }, []);

  const value = useMemo(
    () => ({ db, ready, mode, error, insert, update, remove, resetLocal, seedRemote, uploadLocal }) as Store,
    [db, ready, mode, error, insert, update, remove, resetLocal, seedRemote, uploadLocal],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const NUMERIC = new Set([
  "price", "payout", "platform_fee", "cleaning", "vat", "net_profit", "rent", "electricity", "water", "internet",
  "amount", "returned_amount", "base", "total", "cost", "agency_pct", "default_cleaning", "built_m2", "useful_m2", "size", "size_m2",
  "ibi", "comunidad", "seguro", "deposit", "extra_charges",
]);
function numerify(row: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...row };
  for (const k in out) if (NUMERIC.has(k) && typeof out[k] === "string") out[k] = Number(out[k]);
  return out;
}

export function useData() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useData fuera de DataProvider");
  return s;
}
