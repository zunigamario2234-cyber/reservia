-- =============================================================================
-- RESERVAS PARA LA FAMILIA (hijos, nietos, pareja…)
--
-- Un papá reserva para sus hijos con su mismo WhatsApp y correo. Antes todas
-- las visitas caían en una sola ficha (la del papá). Ahora:
--   · reservas.para_nombre / para_parentesco: para quién es la hora.
--   · clientes.titular_id / parentesco: la ficha del hijo cuelga de la del
--     titular. El hijo no tiene WhatsApp propio (queda null): los avisos van
--     al titular y las búsquedas por WhatsApp siguen encontrando al titular.
--   · Al cobrar (panel o Mi Agenda) la visita va a la ficha del hijo, que se
--     crea sola la primera vez. Cada uno lleva su historial y su Club.
-- Lo anterior queda como está: las visitas viejas siguen en la ficha del papá.
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

alter table public.clientes add column if not exists titular_id uuid references public.clientes(id) on delete set null;
alter table public.clientes add column if not exists parentesco text;
create index if not exists clientes_titular_idx on public.clientes (titular_id) where titular_id is not null;
alter table public.reservas add column if not exists para_nombre text;
alter table public.reservas add column if not exists para_parentesco text;

create or replace function public._parentesco_ok(p text)
returns text language sql immutable as $$
  select case when p in ('Hijo','Hija','Nieto','Nieta','Pareja','Otro') then p else 'Otro' end
$$;

-- Busca o crea la ficha del familiar bajo el titular.
create or replace function public.cliente_dependiente(p_barberia uuid, p_titular uuid, p_nombre text, p_parentesco text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_nombre text := left(btrim(coalesce(p_nombre,'')), 60);
begin
  if p_titular is null or v_nombre = '' then return p_titular; end if;
  select id into v_id from clientes
   where barberia_id = p_barberia and titular_id = p_titular and lower(btrim(nombre)) = lower(v_nombre)
   order by created_at limit 1;
  if v_id is null then
    insert into clientes (barberia_id, nombre, titular_id, parentesco, canal, fecha_registro)
    values (p_barberia, v_nombre, p_titular, _parentesco_ok(p_parentesco), 'Familia', (now() at time zone 'America/Santiago')::date)
    returning id into v_id;
  end if;
  return v_id;
end $$;
revoke all on function public.cliente_dependiente(uuid, uuid, text, text) from public, anon, authenticated;

-- Reserva desde la página pública: ahora acepta para quién es.
drop function if exists public.crear_reserva_publica_abono(uuid,text,text,date,time without time zone,text,date,text,text,text);
create or replace function public.crear_reserva_publica_abono(p_barberia_id uuid, p_nombre_cliente text, p_whatsapp_cliente text, p_fecha date, p_hora time without time zone, p_email_cliente text default null, p_cumpleanos_cliente date default null, p_servicio text default null, p_barbero_nombre text default null, p_notas text default null, p_para_nombre text default null, p_para_parentesco text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_monto numeric;
begin
  perform liberar_abonos_vencidos();
  v_monto := abono_monto_para(p_barberia_id, p_servicio);
  if v_monto > 0 and _abono_solapa(p_barberia_id, p_barbero_nombre, p_fecha, p_hora,
        _abono_duracion(p_barberia_id, p_servicio), null) then
    raise exception 'Esa hora acaba de ser tomada. Elige otra';
  end if;
  v_id := crear_reserva_publica(p_barberia_id, p_nombre_cliente, p_whatsapp_cliente, p_fecha,
    p_hora, p_email_cliente, p_cumpleanos_cliente, p_servicio, p_barbero_nombre, p_notas);
  if coalesce(btrim(p_para_nombre),'') <> '' then
    update reservas set para_nombre = left(btrim(p_para_nombre), 60), para_parentesco = _parentesco_ok(p_para_parentesco) where id = v_id;
  end if;
  if v_monto > 0 then return _abono_retener(v_id, v_monto); end if;
  return jsonb_build_object('id', v_id, 'requiere_abono', false);
end $$;
grant execute on function public.crear_reserva_publica_abono(uuid,text,text,date,time without time zone,text,date,text,text,text,text,text) to anon, authenticated;

-- Reserva desde el Club.
drop function if exists public.crear_reserva_club_abono(uuid,uuid,date,time without time zone,text,text,text);
create or replace function public.crear_reserva_club_abono(p_barberia_id uuid, p_cliente_id uuid, p_fecha date, p_hora time without time zone, p_servicio text default null, p_barbero_nombre text default null, p_notas text default null, p_para_nombre text default null, p_para_parentesco text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_monto numeric;
begin
  perform liberar_abonos_vencidos();
  v_monto := abono_monto_para(p_barberia_id, p_servicio);
  if v_monto > 0 and _abono_solapa(p_barberia_id, p_barbero_nombre, p_fecha, p_hora,
        _abono_duracion(p_barberia_id, p_servicio), null) then
    raise exception 'Esa hora acaba de ser tomada. Elige otra';
  end if;
  v_id := crear_reserva_publica_club(p_barberia_id, p_cliente_id, p_fecha, p_hora,
    p_servicio, p_barbero_nombre, p_notas);
  if coalesce(btrim(p_para_nombre),'') <> '' then
    update reservas set para_nombre = left(btrim(p_para_nombre), 60), para_parentesco = _parentesco_ok(p_para_parentesco) where id = v_id;
  end if;
  if v_monto > 0 then return _abono_retener(v_id, v_monto); end if;
  return jsonb_build_object('id', v_id, 'requiere_abono', false);
end $$;
grant execute on function public.crear_reserva_club_abono(uuid,uuid,date,time without time zone,text,text,text,text,text) to anon, authenticated;

-- Familia del cliente para el Club (nombre, parentesco y visitas; nada de contacto).
create or replace function public.club_familia(p_barberia_id uuid, p_cliente_id uuid)
returns table(id uuid, nombre text, parentesco text, visitas bigint)
language sql stable security definer set search_path to 'public' as $$
  select c.id, c.nombre, c.parentesco, (select count(*) from visitas v where v.cliente_id = c.id)
    from clientes c
   where c.barberia_id = p_barberia_id and c.titular_id = p_cliente_id
   order by c.created_at;
$$;
grant execute on function public.club_familia(uuid, uuid) to anon, authenticated;

-- Cobro (panel y Mi Agenda): la visita va a la ficha del familiar. Se agrega
-- una línea justo después de ubicar/crear al titular por su WhatsApp.
do $$
declare d text; f text;
begin
  foreach f in array array['public.registrar_cobro_conjunto(jsonb,text,numeric,text)','public.mi_agenda_procesar_pago(uuid,text,text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('cliente_dependiente' in d) = 0 then
      d := regexp_replace(d, '(email_para_ficha\(v_reserva\.email_cliente\) is not null;\s*end if;)',
        E'\\1\n  if coalesce(btrim(v_reserva.para_nombre), '''') <> '''' then\n    v_cliente_id := cliente_dependiente(v_barberia, v_cliente_id, v_reserva.para_nombre, v_reserva.para_parentesco);\n  end if;');
      if position('cliente_dependiente' in d) = 0 then raise exception 'No se pudo parchar %', f; end if;
      execute d;
    end if;
  end loop;
end $$;

-- Mi Agenda: la cita de un familiar se ve como "Tomás (hijo de Luis)".
-- (Aplicado en la base como migración mi_agenda_citas_familia.)
do $$
declare d text;
begin
  d := pg_get_functiondef('public.mi_agenda_citas(date)'::regprocedure);
  if position('para_nombre' in d) = 0 then
    d := replace(d, 'r.nombre_cliente, r.whatsapp_cliente, null::numeric',
      'case when coalesce(btrim(r.para_nombre), '''') <> '''' then r.para_nombre || '' ('' || lower(coalesce(r.para_parentesco, ''familia'')) || '' de '' || split_part(btrim(r.nombre_cliente), '' '', 1) || '')'' else r.nombre_cliente end, r.whatsapp_cliente, null::numeric');
    execute d;
  end if;
end $$;
