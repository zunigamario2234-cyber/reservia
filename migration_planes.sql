-- =============================================================================
-- PLANES Y TODAS LAS FUNCIONES (admin.html)
--
-- Planes: free (prueba), basico, pro, personalizado.
--   · Límite de 1 profesional y 50 clientes solo en la prueba (free). Los planes
--     pagados no tienen tope.
--   · Elegir un plan desde la administración aplica sus funciones:
--       básico → apaga lo que es del Pro (Mi Agenda, avisos al celular, reseñas,
--                boletas, sueldos, Club VIP, gift cards, promociones)
--       pro / personalizado / prueba → todo encendido
--     Después cada función se puede prender o apagar una por una.
-- Funciones nuevas en los botones maestros: abonos, encuestas, sueldos,
-- costos, impuestos, mensajes, sucursales, recepcion, push, familia, resenas.
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

create or replace function public.funciones_validas()
returns text[] language sql immutable as $$
  select array['boletas','gift','promos','inventario','vip','point','mi_agenda','temporada',
               'abonos','encuestas','sueldos','costos','impuestos','mensajes','sucursales',
               'recepcion','push','familia','resenas']
$$;

create or replace function public.admin_set_funcion(p_barberia uuid, p_funcion text, p_activa boolean)
returns text[] language plpgsql security definer set search_path to 'public' as $$
declare v text[];
begin
  if not es_admin() then raise exception 'No autorizado'; end if;
  if not (p_funcion = any (funciones_validas())) then raise exception 'Función no válida'; end if;
  perform set_config('reservia.admin', '1', true);
  update barberias
     set funciones_off = case when p_activa then array_remove(funciones_off, p_funcion)
                              else array_append(array_remove(funciones_off, p_funcion), p_funcion) end
   where id = p_barberia
   returning funciones_off into v;
  if not found then raise exception 'Negocio no encontrado'; end if;
  return v;
end $$;

drop function if exists public.admin_set_plan(uuid, text);
create or replace function public.admin_set_plan(p_barberia uuid, p_plan text)
returns text[] language plpgsql security definer set search_path to 'public' as $$
declare v text[];
begin
  if not es_admin() then raise exception 'No autorizado'; end if;
  if p_plan not in ('free', 'basico', 'pro', 'personalizado') then raise exception 'Plan no válido'; end if;
  perform set_config('reservia.admin', '1', true);
  update barberias
     set plan = p_plan,
         funciones_off = case when p_plan = 'basico'
           then array['mi_agenda','push','resenas','boletas','sueldos','vip','gift','promos']
           else '{}'::text[] end
   where id = p_barberia
   returning funciones_off into v;
  if not found then raise exception 'Negocio no encontrado'; end if;
  if p_plan <> 'free' then
    update solicitudes_plan set estado = 'activada'
     where barberia_id = p_barberia and estado in ('nueva', 'contactada', 'pagada');
  end if;
  return v;
end $$;
revoke all on function public.admin_set_plan(uuid, text) from public, anon;
grant execute on function public.admin_set_plan(uuid, text) to authenticated;

-- Límites solo para la prueba.
create or replace function public.trg_limite_profesionales()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_plan text; v_n int;
begin
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then return new; end if;
  if new.activo is not true then return new; end if;
  if tg_op = 'UPDATE' and old.activo is true then return new; end if;
  select plan into v_plan from barberias where id = new.barberia_id;
  if coalesce(v_plan, 'free') <> 'free' then return new; end if;
  select count(*) into v_n from barberos
   where barberia_id = new.barberia_id and activo is true and id is distinct from new.id;
  if v_n >= 1 then
    raise exception 'La prueba incluye 1 profesional. Elige un plan para sumar a tu equipo.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function public.trg_limite_clientes()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_plan text; v_n int; v_rol text := coalesce(auth.role(), '');
begin
  if v_rol not in ('authenticated', 'anon') then return new; end if;
  select plan into v_plan from barberias where id = new.barberia_id;
  if coalesce(v_plan, 'free') <> 'free' then return new; end if;
  select count(*) into v_n from clientes where barberia_id = new.barberia_id;
  if v_n >= 50 then
    if v_rol = 'anon' then
      raise exception 'Este negocio no puede recibir nuevos clientes en línea por ahora. Contáctalo directamente.' using errcode = 'P0001';
    end if;
    raise exception 'Llegaste al límite de 50 clientes de la prueba. Elige un plan para agregar más.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Abonos apagados: ninguna reserva pide abono.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.abono_monto_para(uuid,text)'::regprocedure);
  if position('funcion_activa' in d) = 0 then
    d := replace(d, 'if not found or not c.activo then return 0; end if;',
                    'if not found or not c.activo or not funcion_activa(p_barberia, ''abonos'') then return 0; end if;');
    if position('funcion_activa' in d) = 0 then raise exception 'no se pudo parchar abono_monto_para'; end if;
    execute d;
  end if;
  -- Encuestas apagadas: no se crean.
  d := pg_get_functiondef('public.crear_encuesta_de_visita()'::regprocedure);
  if position('funcion_activa' in d) = 0 then
    d := regexp_replace(d, '(if new\.estado is distinct from ''Atendida'' or new\.cliente_id is null)',
                           '\1 or not funcion_activa(new.barberia_id, ''encuestas'')');
    if position('funcion_activa' in d) = 0 then raise exception 'no se pudo parchar crear_encuesta_de_visita'; end if;
    execute d;
  end if;
end $$;
