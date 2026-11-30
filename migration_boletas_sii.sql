-- =============================================================================
-- BOLETAS: EMISIÓN DIRECTA EN EL SII (robot) Y MODO ASISTIDO (a mano)
-- Correr DESPUÉS de migration_boletas.sql.
--
-- Proveedores nuevos:
--   · 'manual' → Reservia calcula las boletas de cada cobro y las deja
--                "por emitir": quien cobra las emite en la app/sitio del SII y
--                anota el folio. Es el respaldo si el robot falla.
--   · 'sii'    → el robot de Reservia entra al sitio del SII y emite:
--                  - boleta del local (39/41) en E-Boleta, con el usuario
--                    autorizado del local (Mario);
--                  - boleta de honorarios de cada profesional, con su RUT y su
--                    clave. Mientras el robot no esté activado, las boletas
--                    quedan "por emitir", igual que en 'manual'.
--
-- tipo_dte = 0 → BOLETA DE HONORARIOS ELECTRÓNICA (no tiene código DTE).
--   El monto es la comisión del profesional (sin IVA). La boleta del local
--   lleva el resto y los productos, con IVA solo sobre eso.
--
-- CLAVES DEL SII (bóveda)
--   Se guardan cifradas (AES-256-GCM) con una llave que vive solo en Vercel
--   (BOLETAS_BOVEDA_KEY). La tabla no se puede leer ni escribir desde el
--   navegador: solo el servidor. El navegador solo ve si hay clave guardada y
--   el RUT enmascarado, por la RPC boletas_credenciales_estado().
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

alter table public.barberias drop constraint if exists barberias_boletas_chk;
alter table public.barberias add constraint barberias_boletas_chk
  check (boletas_proveedor in ('ninguno','simulado','emisso','boleteados','manual','sii')
         and boletas_modo in ('una','dos')
         and boletas_tipo_dte in (39,41));

alter table public.barberos drop constraint if exists barberos_boletas_tipo_chk;
alter table public.barberos add constraint barberos_boletas_tipo_chk
  check (boletas_tipo_dte is null or boletas_tipo_dte in (0,39,41));

alter table public.boletas drop constraint if exists boletas_tipo_chk;
alter table public.boletas add constraint boletas_tipo_chk check (tipo_dte in (0,39,41));
alter table public.boletas drop constraint if exists boletas_estado_chk;
alter table public.boletas add constraint boletas_estado_chk
  check (estado in ('pendiente','enviando','en_proceso','emitida','rechazada','error','desconocido','por_emitir'));
alter table public.boletas
  add column if not exists cliente_rut text,
  add column if not exists emitida_por text,          -- 'proveedor' | 'robot' | 'manual'
  add column if not exists anotada_por uuid;          -- usuario que anotó el folio a mano

-- ── Bóveda de claves del SII ─────────────────────────────────────────────────
create table if not exists public.sii_credenciales (
  id uuid primary key default gen_random_uuid(),
  barberia_id uuid not null references public.barberias(id) on delete cascade,
  titular text not null,                     -- 'local' (usuario autorizado del local) | 'profesional'
  barbero_id uuid references public.barberos(id) on delete cascade,
  rut text not null,                         -- RUT de la persona que inicia sesión, ej. 12345678-9
  clave_cifrada text not null,               -- base64(iv|tag|texto) AES-256-GCM
  guardada_por uuid,
  updated_at timestamptz not null default now(),
  constraint sii_cred_titular_chk check (
    (titular = 'local' and barbero_id is null) or (titular = 'profesional' and barbero_id is not null))
);
create unique index if not exists sii_cred_local_uni on public.sii_credenciales (barberia_id) where titular = 'local';
create unique index if not exists sii_cred_prof_uni on public.sii_credenciales (barbero_id) where titular = 'profesional';

alter table public.sii_credenciales enable row level security;
revoke all on public.sii_credenciales from anon, authenticated;
-- Sin políticas: solo service_role (el servidor) la toca.

-- Estado de las claves para la pantalla: nunca devuelve la clave.
create or replace function public.boletas_credenciales_estado()
returns table (titular text, barbero_id uuid, rut_visible text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.titular, c.barbero_id,
         '•••' || right(split_part(c.rut, '-', 1), 3) || '-' || split_part(c.rut, '-', 2),
         c.updated_at
    from sii_credenciales c
   where c.barberia_id = auth_barberia_id()
     and (auth_rol() in ('dueno','recepcion')
          or (auth_rol() = 'profesional' and c.barbero_id = auth_barbero_id()));
$$;
revoke all on function public.boletas_credenciales_estado() from public, anon;
grant execute on function public.boletas_credenciales_estado() to authenticated;

-- ── VERIFICACIÓN ─────────────────────────────────────────────────────────────
-- select count(*) from public.sii_credenciales;           → 0
-- select * from public.boletas_credenciales_estado();     → vacío, sin error

-- ── Honorarios "por usuario autorizado" (30-11-2026) ────────────────────────
alter table public.barberias add column if not exists boletas_hon_modo text not null default 'clave_propia';
alter table public.barberias drop constraint if exists barberias_boletas_hon_modo_chk;
alter table public.barberias add constraint barberias_boletas_hon_modo_chk check (boletas_hon_modo in ('clave_propia','autorizado'));
drop function if exists public.boletas_credenciales_estado();
create function public.boletas_credenciales_estado()
returns table (titular text, barbero_id uuid, rut_visible text, rut_autorizado text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.titular, c.barbero_id,
         '•••' || right(split_part(c.rut, '-', 1), 3) || '-' || split_part(c.rut, '-', 2),
         case when c.titular = 'local' then c.rut end,
         c.updated_at
    from sii_credenciales c
   where c.barberia_id = auth_barberia_id()
     and (auth_rol() in ('dueno','recepcion')
          or (auth_rol() = 'profesional' and (c.barbero_id = auth_barbero_id() or c.titular = 'local')));
$$;
revoke all on function public.boletas_credenciales_estado() from public, anon;
grant execute on function public.boletas_credenciales_estado() to authenticated;
