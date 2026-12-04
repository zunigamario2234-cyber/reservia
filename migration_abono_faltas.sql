-- =============================================================================
-- ABONO OBLIGATORIO PARA QUIEN NO ASISTIÓ
--
-- Si un cliente tiene una reserva marcada "No asistió" y no ha vuelto a
-- atenderse desde entonces, su próxima reserva por la web o el Club pide abono
-- (por defecto 50% del servicio), aunque el negocio no pida abono a todos.
-- Se reconoce por WhatsApp (últimos 8 dígitos) o correo. El nombre solo no
-- basta: habría falsos positivos entre personas que se llaman igual.
-- Cuando vuelve a atenderse, todo vuelve a la normalidad.
-- Requiere tener cargados los datos para transferir (abono_config).
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

alter table public.abono_config add column if not exists faltas_activo boolean not null default true;
alter table public.abono_config add column if not exists faltas_pct numeric not null default 50;
alter table public.reservas add column if not exists abono_motivo text;

create or replace function public._wsp8(t text)
returns text language sql immutable as $$
  select case when length(regexp_replace(coalesce(t, ''), '\D', '', 'g')) >= 8
              then right(regexp_replace(t, '\D', '', 'g'), 8) end
$$;

-- ¿Tiene una inasistencia sin haber vuelto a atenderse después?
create or replace function public.cliente_falto_sin_volver(p_barberia uuid, p_whatsapp text, p_email text)
returns boolean language plpgsql stable security definer set search_path to 'public' as $$
declare w text := _wsp8(p_whatsapp); e text := nullif(lower(btrim(coalesce(p_email, ''))), ''); ult date;
begin
  if w is null and e is null then return false; end if;
  select max(r.fecha) into ult from reservas r
   where r.barberia_id = p_barberia and r.estado = 'No asistió'
     and ((w is not null and _wsp8(r.whatsapp_cliente) = w) or (e is not null and lower(btrim(r.email_cliente)) = e));
  if ult is null then return false; end if;
  if exists (select 1 from reservas a
              where a.barberia_id = p_barberia and a.fecha > ult and a.estado = 'Atendida'
                and ((w is not null and _wsp8(a.whatsapp_cliente) = w) or (e is not null and lower(btrim(a.email_cliente)) = e))) then
    return false;
  end if;
  if exists (select 1 from visitas v join clientes c on c.id = v.cliente_id
              where v.barberia_id = p_barberia and v.fecha > ult
                and coalesce(v.estado, 'Atendida') not in ('Cancelada', 'No asistió')
                and ((w is not null and _wsp8(c.whatsapp) = w) or (e is not null and lower(btrim(c.email)) = e))) then
    return false;
  end if;
  return true;
end $$;
revoke all on function public.cliente_falto_sin_volver(uuid, text, text) from public, anon, authenticated;

-- Abono que corresponde a una reserva: el general del negocio o, si el
-- cliente faltó, el % por inasistencia (el mayor de los dos).
create or replace function public.abono_para_reserva(p_barberia uuid, p_servicio text, p_whatsapp text, p_email text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare base numeric; c abono_config%rowtype; v_precio numeric; v numeric;
begin
  base := coalesce(abono_monto_para(p_barberia, p_servicio), 0);
  select * into c from abono_config where barberia_id = p_barberia;
  if found and c.faltas_activo and coalesce(btrim(c.numero_cuenta), '') <> ''
     and funcion_activa(p_barberia, 'abonos')
     and cliente_falto_sin_volver(p_barberia, p_whatsapp, p_email) then
    select s.precio into v_precio from servicios s
     where s.barberia_id = p_barberia
       and (s.id::text = p_servicio or lower(btrim(s.nombre)) = lower(btrim(coalesce(p_servicio, ''))))
     order by (s.id::text = p_servicio) desc limit 1;
    v := round(coalesce(v_precio, 0) * least(greatest(c.faltas_pct, 0), 100) / 100);
    if v > base then
      return jsonb_build_object('monto', v, 'motivo', 'falta', 'pct', c.faltas_pct, 'retencion_min', coalesce(c.retencion_min, 30));
    end if;
  end if;
  return jsonb_build_object('monto', base, 'motivo', case when base > 0 then 'general' end, 'retencion_min', coalesce(c.retencion_min, 30));
end $$;
grant execute on function public.abono_para_reserva(uuid, text, text, text) to anon, authenticated;

-- Retener: si el negocio no tenía abono general, igual hay un tiempo de retención.
do $$
declare d text;
begin
  d := pg_get_functiondef('public._abono_retener(uuid,numeric)'::regprocedure);
  if position('coalesce(c.retencion_min' in d) = 0 then
    d := replace(d, 'make_interval(mins => c.retencion_min)', 'make_interval(mins => coalesce(c.retencion_min, 30))');
    d := replace(d, '''retencion_min'', c.retencion_min', '''retencion_min'', coalesce(c.retencion_min, 30)');
    d := replace(d, '''exige_comprobante'', c.exige_comprobante', '''exige_comprobante'', coalesce(c.exige_comprobante, false)');
    execute d;
  end if;
  -- La pantalla de pago muestra por qué se pide.
  d := pg_get_functiondef('public.get_abono_publico(uuid,uuid)'::regprocedure);
  if position('abono_motivo' in d) = 0 then
    d := replace(d, '''negocio'', b.nombre', '''motivo'', r.abono_motivo, ''negocio'', b.nombre');
    if position('abono_motivo' in d) = 0 then raise exception 'no se pudo parchar get_abono_publico'; end if;
    execute d;
  end if;
end $$;

-- Reserva desde la página pública.
create or replace function public.crear_reserva_publica_abono(p_barberia_id uuid, p_nombre_cliente text, p_whatsapp_cliente text, p_fecha date, p_hora time without time zone, p_email_cliente text default null, p_cumpleanos_cliente date default null, p_servicio text default null, p_barbero_nombre text default null, p_notas text default null, p_para_nombre text default null, p_para_parentesco text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_ab jsonb; v_monto numeric;
begin
  perform liberar_abonos_vencidos();
  v_ab := abono_para_reserva(p_barberia_id, p_servicio, p_whatsapp_cliente, p_email_cliente);
  v_monto := coalesce((v_ab->>'monto')::numeric, 0);
  if v_monto > 0 and _abono_solapa(p_barberia_id, p_barbero_nombre, p_fecha, p_hora,
        _abono_duracion(p_barberia_id, p_servicio), null) then
    raise exception 'Esa hora acaba de ser tomada. Elige otra';
  end if;
  v_id := crear_reserva_publica(p_barberia_id, p_nombre_cliente, p_whatsapp_cliente, p_fecha,
    p_hora, p_email_cliente, p_cumpleanos_cliente, p_servicio, p_barbero_nombre, p_notas);
  if coalesce(btrim(p_para_nombre),'') <> '' then
    update reservas set para_nombre = left(btrim(p_para_nombre), 60), para_parentesco = _parentesco_ok(p_para_parentesco) where id = v_id;
  end if;
  if v_monto > 0 then
    update reservas set abono_motivo = v_ab->>'motivo' where id = v_id;
    return _abono_retener(v_id, v_monto) || jsonb_build_object('motivo', v_ab->>'motivo');
  end if;
  return jsonb_build_object('id', v_id, 'requiere_abono', false);
end $$;
grant execute on function public.crear_reserva_publica_abono(uuid,text,text,date,time without time zone,text,date,text,text,text,text,text) to anon, authenticated;

-- Reserva desde el Club: se identifica por la ficha.
create or replace function public.crear_reserva_club_abono(p_barberia_id uuid, p_cliente_id uuid, p_fecha date, p_hora time without time zone, p_servicio text default null, p_barbero_nombre text default null, p_notas text default null, p_para_nombre text default null, p_para_parentesco text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_ab jsonb; v_monto numeric; v_w text; v_e text;
begin
  perform liberar_abonos_vencidos();
  select whatsapp, email into v_w, v_e from clientes where id = p_cliente_id and barberia_id = p_barberia_id;
  v_ab := abono_para_reserva(p_barberia_id, p_servicio, v_w, v_e);
  v_monto := coalesce((v_ab->>'monto')::numeric, 0);
  if v_monto > 0 and _abono_solapa(p_barberia_id, p_barbero_nombre, p_fecha, p_hora,
        _abono_duracion(p_barberia_id, p_servicio), null) then
    raise exception 'Esa hora acaba de ser tomada. Elige otra';
  end if;
  v_id := crear_reserva_publica_club(p_barberia_id, p_cliente_id, p_fecha, p_hora,
    p_servicio, p_barbero_nombre, p_notas);
  if coalesce(btrim(p_para_nombre),'') <> '' then
    update reservas set para_nombre = left(btrim(p_para_nombre), 60), para_parentesco = _parentesco_ok(p_para_parentesco) where id = v_id;
  end if;
  if v_monto > 0 then
    update reservas set abono_motivo = v_ab->>'motivo' where id = v_id;
    return _abono_retener(v_id, v_monto) || jsonb_build_object('motivo', v_ab->>'motivo');
  end if;
  return jsonb_build_object('id', v_id, 'requiere_abono', false);
end $$;
grant execute on function public.crear_reserva_club_abono(uuid,uuid,date,time without time zone,text,text,text,text,text) to anon, authenticated;
