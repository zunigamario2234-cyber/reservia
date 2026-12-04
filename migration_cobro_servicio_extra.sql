-- =============================================================================
-- AGREGAR OTRO SERVICIO AL COBRO (mismo cliente, misma hora)
-- Ej.: reservó Corte Essentials y además se hizo la barba. Desde el cobro se
-- agrega "Essential Beard": se crea una reserva gemela de la original (mismo
-- cliente, fecha y hora; servicio y profesional elegidos) y entra al mismo
-- cobro por registrar_cobro_conjunto(), así cada servicio queda con su visita,
-- su comisión y su boleta como siempre.
--   · No choca con la reserva original (es el mismo cliente en la misma silla).
--   · No manda aviso de "Nueva reserva" (push_enviado_at ya marcado).
--   · Si el cobro se cancela, cobro_quitar_servicio_extra() la borra.
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

do $$
declare d text;
begin
  d := pg_get_functiondef('public.trg_reserva_sin_choque()'::regprocedure);
  if position('reservia.servicio_extra' in d) = 0 then
    d := replace(d, 'if coalesce(new.estado,'''') in (''Cancelada'',''No asistió'') then return new; end if;',
      'if coalesce(new.estado,'''') in (''Cancelada'',''No asistió'') then return new; end if;' || chr(10) ||
      '  if current_setting(''reservia.servicio_extra'', true) = ''1'' then return new; end if;');
    if position('reservia.servicio_extra' in d) = 0 then raise exception 'no se pudo parchar trg_reserva_sin_choque'; end if;
    execute d;
  end if;
end $$;

create or replace function public.cobro_agregar_servicio(p_reserva_base uuid, p_servicio text, p_barbero_nombre text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare b reservas%rowtype; v_id uuid; v_serv text;
begin
  if auth_rol() not in ('dueno', 'recepcion') then raise exception 'No autorizado'; end if;
  select * into b from reservas where id = p_reserva_base;
  if not found or b.barberia_id is distinct from auth_barberia_id() then raise exception 'Reserva no encontrada'; end if;
  if b.procesado then raise exception 'Esa reserva ya se cobró'; end if;
  select nombre into v_serv from servicios
   where barberia_id = b.barberia_id and activo
     and (id::text = p_servicio or lower(btrim(nombre)) = lower(btrim(coalesce(p_servicio, ''))))
   order by (id::text = p_servicio) desc limit 1;
  if v_serv is null then raise exception 'Servicio no encontrado'; end if;
  if coalesce(btrim(p_barbero_nombre), '') = '' then raise exception 'Elige quién hizo el servicio'; end if;
  perform set_config('reservia.servicio_extra', '1', true);
  insert into reservas (barberia_id, sucursal_id, nombre_cliente, whatsapp_cliente, email_cliente, fecha, hora,
                        servicio, barbero_nombre, estado, fuente, notas, para_nombre, para_parentesco, push_enviado_at)
  values (b.barberia_id, b.sucursal_id, b.nombre_cliente, b.whatsapp_cliente, b.email_cliente, b.fecha, b.hora,
          v_serv, btrim(p_barbero_nombre), 'Confirmada', 'Cobro', 'Agregado al cobro', b.para_nombre, b.para_parentesco, now())
  returning id into v_id;
  perform set_config('reservia.servicio_extra', '', true);
  return v_id;
end $$;
revoke all on function public.cobro_agregar_servicio(uuid, text, text) from public, anon;
grant execute on function public.cobro_agregar_servicio(uuid, text, text) to authenticated;

-- Si el cobro no se completa, se borran las gemelas que no alcanzaron a cobrarse.
create or replace function public.cobro_quitar_servicio_extra(p_ids uuid[])
returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if auth_rol() not in ('dueno', 'recepcion') then raise exception 'No autorizado'; end if;
  delete from reservas
   where id = any (p_ids) and barberia_id = auth_barberia_id()
     and fuente = 'Cobro' and not coalesce(procesado, false);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.cobro_quitar_servicio_extra(uuid[]) from public, anon;
grant execute on function public.cobro_quitar_servicio_extra(uuid[]) to authenticated;
