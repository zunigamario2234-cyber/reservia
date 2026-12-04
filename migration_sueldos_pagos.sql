-- =============================================================================
-- SUELDOS: registro de "Marcar pagado" por profesional y período.
-- Solo el dueño. El detalle guarda la foto de lo que se le pagó (comisiones,
-- propinas, anticipos, retención) para no depender de recalcular después.
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

create table if not exists public.sueldos_pagos (
  id uuid primary key default gen_random_uuid(),
  barberia_id uuid not null references public.barberias(id) on delete cascade,
  barbero_nombre text not null,
  desde date not null,
  hasta date not null,
  monto numeric not null,
  detalle jsonb not null default '{}'::jsonb,
  pagado_at timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  unique (barberia_id, barbero_nombre, desde, hasta)
);
alter table public.sueldos_pagos enable row level security;
drop policy if exists sueldos_pagos_dueno on public.sueldos_pagos;
create policy sueldos_pagos_dueno on public.sueldos_pagos for all
  using (barberia_id = auth_barberia_id() and auth_rol() = 'dueno')
  with check (barberia_id = auth_barberia_id() and auth_rol() = 'dueno');
