# Edge Functions · Hojas de visita

Funciones Deno para el trabajo de servidor de las hojas de visita (la web es
estática: `output: "export"`, sin rutas API de Next).

| Función | Qué hace |
| --- | --- |
| `generar-hoja` | Genera el PDF oficial (pdf-lib) de una hoja firmada en el dispositivo, lo guarda en el bucket privado `hojas-visita` y escribe `pdf_path` + `pdf_hash`. Autoriza con el JWT del agente (RLS). |
| `firma-remota` | Enlace público de firma. `crear-token` (el agente crea el enlace), `cargar` (el visitante recibe la hoja) y `firmar` (el visitante firma; genera PDF). Token de un solo uso, caducidad 48 h. |

Código compartido en `_shared/`: `clients.ts` (admin/user), `pdf.ts` (PDF +
SHA-256), `hoja.ts` (generar y guardar), `email.ts` (envío, **desactivado**).

## Desplegar

```bash
supabase functions deploy generar-hoja
supabase functions deploy firma-remota
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` los inyecta
Supabase automáticamente.

## Email (desactivado hasta tener credenciales)

Por defecto no se envía ningún correo (solo se registra y se omite). Para
activarlo cuando A&P facilite el proveedor (Resend) y el dominio verificado:

```bash
supabase secrets set EMAIL_ENABLED=true \
  RESEND_API_KEY=re_xxx \
  EMAIL_FROM="A&P Real Estate <hojas@tudominio.es>" \
  EMAIL_AGENCIA=info@ayprealestate.es
supabase functions deploy generar-hoja firma-remota
```

## Pendiente de A&P

- CIF real de la agencia en `_shared/pdf.ts` y en `src/lib/hojas.ts` (`AGENCIA`).
- Logo de A&P en la cabecera del PDF (ahora es la marca en texto).
