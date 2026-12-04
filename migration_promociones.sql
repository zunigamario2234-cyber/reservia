-- =============================================================================
-- PROMOCIONES (packs de varias visitas pagadas en la primera)
--
-- Ej.: "2 cortes por $24.990". Se vende la promo a un cliente, quedan agendadas
-- todas sus visitas (reservas normales) y en la PRIMERA se cobra el total por
-- el cobro de siempre: queda en la caja y sale su boleta (repartida con el
-- profesional como cualquier servicio). Las visitas siguientes se cobran en $0:
-- quedan como atendidas, sin boleta, porque ya se pagaron.
--
-- Se registra con qué medio se pagó y a qué cuenta del negocio llegó la plata
-- (barberias.cuentas_pago, nombres que define el dueño).
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

alter table public.barberias add column if not exists cuentas_pago jsonb not null default '[]'::jsonb;

create table if not exists public.promociones (
  id uuid primary key default gen_random_uuid(),
  barberia_id uuid not null references public.barberias(id) on delete cascade,
  nombre text not null,
  descripcion text,
  servicio text not null,                 -- servicio de cada visita (para la agenda)
  visitas integer not null default 2 check (visitas between 2 and 10),
  precio numeric not null check (precio > 0),   -- total de la promo, con IVA
  metodos text[] not null default array['Efectivo','Transferencia','Débito','Crédito'],
  activa boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.promocion_ventas (
  id uuid primary key default gen_random_uuid(),
  barberia_id uuid not null references public.barberias(id) on delete cascade,
  promocion_id uuid references public.promociones(id) on delete set null,
  promo_nombre text not null,
  precio numeric not null check (precio > 0),
  visitas integer not null,
  cliente_id uuid references public.clientes(id) on delete set null,
  cliente_nombre text not null,
  cliente_whatsapp text,
  metodo_pago text,
  cuenta text,                            -- a qué cuenta llegó la plata
  estado text not null default 'Por pagar' check (estado in ('Por pagar','Pagada','Completada','Anulada')),
  cobro_id uuid,
  pagada_at timestamptz,
  notas text,
  created_at timestamptz not null default now()
);
create index if not exists promocion_ventas_barberia_idx on public.promocion_ventas (barberia_id, created_at desc);

create table if not exists public.promocion_visitas (
  id uuid primary key default gen_random_uuid(),
  barberia_id uuid not null references public.barberias(id) on delete cascade,
  venta_id uuid not null references public.promocion_ventas(id) on delete cascade,
  numero integer not null,
  reserva_id uuid references public.reservas(id) on delete set null,
  estado text not null default 'Agendada' check (estado in ('Agendada','Atendida','Cancelada')),
  cobro_id uuid,
  atendida_at timestamptz,
  unique (venta_id, numero)
);
create index if not exists promocion_visitas_reserva_idx on public.promocion_visitas (reserva_id);

alter table public.promociones enable row level security;
alter table public.promocion_ventas enable row level security;
alter table public.promocion_visitas enable row level security;

drop policy if exists promociones_own on public.promociones;
create policy promociones_own on public.promociones for all
  using (barberia_id = auth_barberia_id() and auth_rol() = 'dueno')
  with check (barberia_id = auth_barberia_id() and auth_rol() = 'dueno');
drop policy if exists promociones_recepcion_select on public.promociones;
create policy promociones_recepcion_select on public.promociones for select
  using (barberia_id = auth_barberia_id() and auth_rol() = 'recepcion');

-- Recepción cobra en la agenda: necesita ver las ventas y marcar pago/visitas.
drop policy if exists promocion_ventas_own on public.promocion_ventas;
create policy promocion_ventas_own on public.promocion_ventas for all
  using (barberia_id = auth_barberia_id() and auth_rol() in ('dueno','recepcion'))
  with check (barberia_id = auth_barberia_id() and auth_rol() in ('dueno','recepcion'));
drop policy if exists promocion_visitas_own on public.promocion_visitas;
create policy promocion_visitas_own on public.promocion_visitas for all
  using (barberia_id = auth_barberia_id() and auth_rol() in ('dueno','recepcion'))
  with check (barberia_id = auth_barberia_id() and auth_rol() in ('dueno','recepcion'));

-- ── Después del cobro: marca la venta pagada y las visitas atendidas ─────────
-- La llama el panel con el cobro recién registrado y las reservas que llevaba.
-- Visita 1 cobrada → venta Pagada (con el medio de pago del cobro); visitas
-- siguientes → Atendida; sin visitas pendientes → Completada.
create or replace function public.promo_tras_cobro(p_cobro_id uuid, p_reservas uuid[])
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_barberia uuid := auth_barberia_id(); pv record; n int := 0; v_metodo text;
begin
  if v_barberia is null or auth_rol() not in ('dueno','recepcion') then raise exception 'No autorizado'; end if;
  select metodo_pago into v_metodo from visitas where cobro_id = p_cobro_id and barberia_id = v_barberia limit 1;
  if not found then return jsonb_build_object('ok', true, 'visitas', 0); end if;
  for pv in
    select p.id, p.venta_id, p.numero
      from promocion_visitas p
      join reservas r on r.id = p.reserva_id and r.barberia_id = v_barberia and r.procesado
     where p.barberia_id = v_barberia and p.estado = 'Agendada' and p.reserva_id = any(p_reservas)
  loop
    update promocion_visitas set estado = 'Atendida', cobro_id = p_cobro_id, atendida_at = now() where id = pv.id;
    if pv.numero = 1 then
      update promocion_ventas set estado = 'Pagada', cobro_id = p_cobro_id, pagada_at = now(),
             metodo_pago = coalesce(v_metodo, metodo_pago)
       where id = pv.venta_id and estado = 'Por pagar';
    end if;
    update promocion_ventas s set estado = 'Completada'
     where s.id = pv.venta_id and s.estado = 'Pagada'
       and not exists (select 1 from promocion_visitas x where x.venta_id = s.id and x.estado = 'Agendada');
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'visitas', n);
end $$;
grant execute on function public.promo_tras_cobro(uuid, uuid[]) to authenticated;

-- ── Mi Agenda: el profesional que cobra una visita de promo ──────────────────
-- mi_agenda_procesar_pago se actualizó en la base (migración
-- promociones_mi_agenda): si la reserva es visita de una promoción, la 1ª se
-- cobra por el total de la promo y las demás en $0 (método "Promoción"), y
-- marca la venta Pagada/Completada igual que promo_tras_cobro. No acepta gift
-- card en una visita de promo.

-- ── Promoción grupal (migración promo_grupal) ────────────────────────────────
-- modo 'visitas': una persona, varias visitas (lo de siempre).
-- modo 'grupo'  : varias personas, una visita cada una (ej. "2 amigos por
--                 $22.000"). Paga uno (la visita 1) y cada visita queda a
--                 nombre de su persona: al cobrarla, cae en su propia ficha.
alter table public.promociones add column if not exists modo text not null default 'visitas';
alter table public.promociones drop constraint if exists promociones_modo_chk;
alter table public.promociones add constraint promociones_modo_chk check (modo in ('visitas','grupo'));
alter table public.promocion_visitas add column if not exists cliente_id uuid references public.clientes(id) on delete set null;
alter table public.promocion_visitas add column if not exists cliente_nombre text;
alter table public.promocion_visitas add column if not exists cliente_whatsapp text;
