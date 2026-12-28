"use client";

import { useRef, useState } from "react";
import { todayISO, uid } from "@/lib/format";
import { useData } from "@/lib/store";
import type { Category, Property, RentalMode } from "@/lib/types";
import { CATEGORIES, CATEGORY, MODEL, PROPERTY_TYPES, RENTAL_MODE, RENTAL_MODES, STATUS } from "../domain";
import { Button, Checkbox, cx, Field, Input, Modal, Select } from "../ui";

const NEW_OWNER = "__nuevo__";

function blank(category: Category, rentalMode: RentalMode = "habitaciones"): Property {
  return {
    id: uid(), category, code: "", name: "", address: "", city: "", type: "Piso",
    status: "disponible", price: null, bedrooms: null, bathrooms: null,
    built_m2: null, useful_m2: null, owner_id: null, business_model: "gestion", rental_mode: rentalMode, agency_pct: 0.25,
    cleaning_by_owner: false, default_cleaning: 0, ibi: null, comunidad: null, seguro: null, photo_url: null, tags: [], commission_paid: [], updated_at: todayISO(),
  };
}

const numOrNull = (v: string) => (v === "" ? null : Number(v));

// Lee la foto elegida y la reduce (máx. 1280 px, JPEG) para guardarla sin que pese demasiado.
function fileToPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la foto."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("El archivo no es una imagen válida."));
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("No se pudo procesar la foto."));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

// En habitaciones no hay precio del piso: la renta es la suma de sus habitaciones.
const PRICE: Partial<Record<Category, { label: string; hint?: string }>> = {
  turistico: { label: "Precio (€ /mes)", hint: "Si lo dejas vacío se muestra la media mensual de reservas." },
  venta: { label: "Precio de venta (€)" },
};

export function PropertyForm({ open, onClose, initial, category = "turistico", rentalMode }: { open: boolean; onClose: () => void; initial?: Property; category?: Category; rentalMode?: RentalMode }) {
  const { db, insert, update } = useData();
  const [p, setP] = useState<Property>(() => initial ?? blank(category, rentalMode));
  const [ownerName, setOwnerName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Property>(k: K, v: Property[K]) => setP((x) => ({ ...x, [k]: v }));
  const owners = db.contacts.filter((c) => c.type === "propietario");
  const venta = p.category === "venta";

  // Cada categoría tiene sus estados; si el actual no existe en la nueva, vuelve a «Disponible».
  const setCategory = (c: Category) =>
    setP((x) => ({ ...x, category: c, status: CATEGORY[c].statuses.includes(x.status) ? x.status : "disponible" }));

  async function onPickPhoto(file: File | undefined) {
    if (!file) return;
    setLoadingPhoto(true);
    setErr(null);
    try {
      set("photo_url", await fileToPhoto(file));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoadingPhoto(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function save() {
    if (!p.name.trim()) return setErr("El nombre es obligatorio.");
    setSaving(true);
    setErr(null);
    try {
      let owner_id = p.owner_id;
      if (owner_id === NEW_OWNER) {
        if (!ownerName.trim()) throw new Error("Escribe el nombre del nuevo propietario.");
        owner_id = uid();
        await insert("contacts", { id: owner_id, type: "propietario", name: ownerName.trim(), email: null, phone: null, nif: null, iban: null, category: null, notes: null });
      }
      const row = { ...p, owner_id, code: p.code || null, updated_at: todayISO() };
      if (initial) await update("properties", p.id, row);
      else await insert("properties", row);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const ownerSelect = (
    <Field label="Propietario">
      <Select value={p.owner_id ?? ""} onChange={(e) => set("owner_id", e.target.value || null)}>
        <option value="">— Sin asignar —</option>
        {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        <option value={NEW_OWNER}>+ Nuevo propietario…</option>
      </Select>
    </Field>
  );
  const ownerNew = p.owner_id === NEW_OWNER ? (
    <Field label="Nombre del nuevo propietario"><Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} /></Field>
  ) : <div className="hidden sm:block" />;

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={initial ? `Editar ${initial.name}` : "Agregar propiedad"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
        </>
      }
    >
      <div className="mb-5 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Categoría">
        {CATEGORIES.map((c) => {
          const Icon = CATEGORY[c].icon;
          const on = p.category === c;
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setCategory(c)}
              className={cx(
                "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition",
                on ? "border-blue-brand bg-blue-brand/5 text-ink ring-2 ring-blue-brand/15" : "border-line text-ink-2 hover:border-blue-brand/40",
              )}
            >
              <span className={cx("grid size-8 shrink-0 place-items-center rounded-lg", CATEGORY[c].cls)}><Icon size={16} /></span>
              {CATEGORY[c].label}
            </button>
          );
        })}
      </div>

      {p.category === "habitaciones" && (
        <div className="mb-5">
          <span className="text-[13px] font-medium text-ink-2">¿Cómo se alquila el piso?</span>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Modo de alquiler">
            {RENTAL_MODES.map((m) => {
              const Icon = RENTAL_MODE[m].icon;
              const on = p.rental_mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set("rental_mode", m)}
                  className={cx(
                    "flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition",
                    on ? "border-blue-brand bg-blue-brand/5 ring-2 ring-blue-brand/15" : "border-line hover:border-blue-brand/40",
                  )}
                >
                  <span className={cx("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg", on ? "bg-blue-brand/10 text-blue-brand" : "bg-page text-ink-2")}><Icon size={16} /></span>
                  <span>
                    <span className="block text-sm font-medium text-ink">{RENTAL_MODE[m].label}</span>
                    <span className="block text-[12px] text-muted">{RENTAL_MODE[m].sub}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre *"><Input value={p.name} onChange={(e) => set("name", e.target.value)} placeholder="Ej. Laxe" /></Field>
        <Field label="Código"><Input value={p.code ?? ""} onChange={(e) => set("code", e.target.value)} placeholder="Ej. LAX-01" /></Field>
        <Field label="Dirección" className="sm:col-span-2"><Input value={p.address ?? ""} onChange={(e) => set("address", e.target.value)} /></Field>
        <Field label="Ciudad"><Input value={p.city ?? ""} onChange={(e) => set("city", e.target.value)} /></Field>
        <Field label="Tipo">
          <Select value={p.type} onChange={(e) => set("type", e.target.value)}>
            {/* Conserva tipos antiguos que ya no están en la lista. */}
            {[...new Set([...PROPERTY_TYPES, p.type])].map((t) => <option key={t}>{t}</option>)}
          </Select>
        </Field>
        <Field label="Estado">
          <Select value={p.status} onChange={(e) => set("status", e.target.value as Property["status"])}>
            {[...new Set([...CATEGORY[p.category].statuses, p.status])].map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
          </Select>
        </Field>
        {PRICE[p.category] ? (
          <Field label={PRICE[p.category]!.label} hint={PRICE[p.category]!.hint}>
            <Input type="number" step="0.01" min="0" value={p.price ?? ""} onChange={(e) => set("price", numOrNull(e.target.value))} />
          </Field>
        ) : (
          <p className="self-end pb-2 text-xs text-muted">
            {p.rental_mode === "convencional"
              ? "La renta y el contrato del piso se registran desde la ficha, en la pestaña «Contrato»."
              : "La renta se calcula con las habitaciones, que se agregan desde la ficha del piso."}
          </p>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Habitaciones"><Input type="number" min="0" value={p.bedrooms ?? ""} onChange={(e) => set("bedrooms", numOrNull(e.target.value))} /></Field>
          <Field label="Baños"><Input type="number" min="0" value={p.bathrooms ?? ""} onChange={(e) => set("bathrooms", numOrNull(e.target.value))} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="m² construidos"><Input type="number" min="0" value={p.built_m2 ?? ""} onChange={(e) => set("built_m2", numOrNull(e.target.value))} /></Field>
          <Field label="m² útiles"><Input type="number" min="0" value={p.useful_m2 ?? ""} onChange={(e) => set("useful_m2", numOrNull(e.target.value))} /></Field>
        </div>
        <Field label="Foto" className="sm:col-span-2">
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => onPickPhoto(e.target.files?.[0])}
          />
          <div className="flex items-center gap-3">
            {p.photo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.photo_url} alt="" className="size-16 shrink-0 rounded-lg border border-line object-cover" />
            )}
            <Button type="button" variant="ghost" onClick={() => fileInput.current?.click()} disabled={loadingPhoto}>
              {loadingPhoto ? "Cargando…" : p.photo_url ? "Cambiar foto" : "Subir foto"}
            </Button>
            {p.photo_url && !loadingPhoto && (
              <Button type="button" variant="ghost" onClick={() => set("photo_url", null)}>Quitar</Button>
            )}
          </div>
        </Field>

        <div className="rounded-2xl border border-line bg-page/50 p-4 sm:col-span-2">
          <p className="mb-3 text-sm font-semibold">{venta ? "Propietario" : "Propietario y modelo de negocio"}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {ownerSelect}
            {ownerNew}
            {!venta && (
              <>
                <Field label="Modelo de negocio">
                  <Select value={p.business_model} onChange={(e) => set("business_model", e.target.value as Property["business_model"])}>
                    {Object.entries(MODEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select>
                </Field>
                {p.business_model === "gestion" ? (
                  <Field label="% agencia sobre el beneficio" hint="Laxe 25 %, Cuéllar 50 %">
                    <Input type="number" min="0" max="100" step="0.5" value={Math.round(p.agency_pct * 1000) / 10} onChange={(e) => set("agency_pct", Number(e.target.value) / 100)} />
                  </Field>
                ) : <div className="hidden sm:block" />}
                <Field label="Limpieza por defecto (€)"><Input type="number" step="0.01" min="0" value={p.default_cleaning} onChange={(e) => set("default_cleaning", Number(e.target.value))} /></Field>
                {p.business_model === "gestion" && (
                  <div className="flex items-end pb-2">
                    <Checkbox label="La limpieza la hace el propietario (se le abona)" checked={p.cleaning_by_owner} onChange={(v) => set("cleaning_by_owner", v)} />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {err && <p className="mt-4 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{err}</p>}
    </Modal>
  );
}
