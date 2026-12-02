-- =============================================================================
-- AVISOS PUSH AL CELULAR DE CADA PROFESIONAL (Mi Agenda)
-- Correr DESPUÉS de las migraciones de push (push_suscripciones, trg_reserva_push).
--
-- · push_suscripciones.barbero_id: null = equipo del dueño/recepción (panel);
--   con valor = el celular de ese profesional (Mi Agenda).
-- · registrar_push_profesional(): la llama Mi Agenda al activar los avisos.
-- · Trigger AFTER UPDATE en reservas: cuando una reserva se CANCELA o se
--   MODIFICA (día, hora, servicio o profesional) llama a la edge function
--   push-reserva, que vuelve a leer la reserva y avisa al profesional (y al
--   anterior, si cambió de profesional). También llama a
--   /api/avisar-cancelacion-reserva para el correo de la cancelación.
-- · Cada aviso se reclama una sola vez (push_cancelada_at en reservas,
--   push_at en reserva_cambios): repetir la llamada no manda nada de nuevo.
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

alter table public.push_suscripciones add column if not exists barbero_id uuid references public.barberos(id) on delete cascade;
create index if not exists push_suscripciones_barbero_idx on public.push_suscripciones (barbero_id) where barbero_id is not null;
alter table public.reservas add column if not exists push_cancelada_at timestamptz;
alter table public.reservas add column if not exists cancelacion_avisada_at timestamptz;
alter table public.reserva_cambios add column if not exists push_at timestamptz;

-- El panel: el equipo queda como "del dueño" (barbero_id null).
create or replace function public.registrar_push(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or auth_barberia_id() is null or auth_rol() not in ('dueno','recepcion') then
    raise exception 'No autorizado';
  end if;
  if coalesce(p_endpoint,'') = '' or coalesce(p_p256dh,'') = '' or coalesce(p_auth,'') = '' then
    raise exception 'Suscripción incompleta';
  end if;
  insert into push_suscripciones (barberia_id, user_id, endpoint, p256dh, auth, barbero_id)
  values (auth_barberia_id(), auth.uid(), p_endpoint, p_p256dh, p_auth, null)
  on conflict (endpoint) do update
    set barberia_id = excluded.barberia_id, user_id = excluded.user_id,
        p256dh = excluded.p256dh, auth = excluded.auth, barbero_id = null;
end $$;

-- Mi Agenda: el celular queda asociado al profesional que inició sesión.
create or replace function public.registrar_push_profesional(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_barbero uuid := auth_barbero_id(); v_barberia uuid := auth_barberia_id();
begin
  if auth.uid() is null or v_barbero is null or v_barberia is null then raise exception 'No autorizado'; end if;
  if coalesce(p_endpoint,'') = '' or coalesce(p_p256dh,'') = '' or coalesce(p_auth,'') = '' then
    raise exception 'Suscripción incompleta';
  end if;
  insert into push_suscripciones (barberia_id, user_id, endpoint, p256dh, auth, barbero_id)
  values (v_barberia, auth.uid(), p_endpoint, p_p256dh, p_auth, v_barbero)
  on conflict (endpoint) do update
    set barberia_id = excluded.barberia_id, user_id = excluded.user_id,
        p256dh = excluded.p256dh, auth = excluded.auth, barbero_id = excluded.barbero_id;
end $$;
grant execute on function public.registrar_push_profesional(text, text, text) to authenticated;

-- Cancelación o modificación → aviso push (y correo de cancelación).
create or replace function public.trg_reserva_push_cambio()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_evento text;
begin
  if coalesce(new.estado,'') = 'Cancelada' and coalesce(old.estado,'') <> 'Cancelada' and not coalesce(new.procesado,false) then
    v_evento := 'cancelada';
  elsif (new.fecha is distinct from old.fecha or new.hora is distinct from old.hora
         or new.servicio is distinct from old.servicio or new.barbero_nombre is distinct from old.barbero_nombre)
        and coalesce(new.estado,'') <> 'Cancelada' and not coalesce(new.procesado,false) then
    v_evento := 'modificada';
  else
    return new;
  end if;
  begin
    perform net.http_post(
      url := 'https://dqoqykngmtxtvbokxbzp.supabase.co/functions/v1/push-reserva',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('reserva_id', new.id, 'evento', v_evento));
    if v_evento = 'cancelada' then
      perform net.http_post(
        url := 'https://mireservia.cl/api/avisar-cancelacion-reserva',
        headers := '{"Content-Type":"application/json"}'::jsonb,
        body := jsonb_build_object('reservaId', new.id));
    end if;
  exception when others then null;
  end;
  return new;
end $$;

drop trigger if exists reservas_push_cambio on public.reservas;
create trigger reservas_push_cambio after update on public.reservas
  for each row execute function public.trg_reserva_push_cambio();
