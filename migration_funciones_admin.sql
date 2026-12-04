-- =============================================================================
-- BOTONES MAESTROS (admin.html → Negocios)
--
-- Reservia enciende o apaga módulos por negocio. barberias.funciones_off guarda
-- los que están APAGADOS (vacío = todo encendido, así los negocios nuevos y los
-- que ya existen no cambian). Solo lo cambia un superadmin con
-- admin_set_funcion(); el dueño no puede tocarlo desde el navegador.
--
-- Claves: boletas, gift, promos, inventario, vip, point, mi_agenda, temporada.
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

alter table public.barberias add column if not exists funciones_off text[] not null default '{}';

create or replace function public.trg_proteger_funciones()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if coalesce(current_setting('reservia.admin', true), '') = '1' then return new; end if;
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then new.funciones_off := '{}';
    elsif new.funciones_off is distinct from old.funciones_off then new.funciones_off := old.funciones_off;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists proteger_funciones on public.barberias;
create trigger proteger_funciones before insert or update of funciones_off on public.barberias
  for each row execute function public.trg_proteger_funciones();

-- Función encendida para un negocio (para usar en otras funciones de la base).
create or replace function public.funcion_activa(p_barberia uuid, p_funcion text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select not coalesce((select p_funcion = any (funciones_off) from barberias where id = p_barberia), false)
$$;

create or replace function public.admin_set_funcion(p_barberia uuid, p_funcion text, p_activa boolean)
returns text[] language plpgsql security definer set search_path to 'public' as $$
declare v text[];
begin
  if not es_admin() then raise exception 'No autorizado'; end if;
  if p_funcion not in ('boletas','gift','promos','inventario','vip','point','mi_agenda','temporada') then
    raise exception 'Función no válida';
  end if;
  perform set_config('reservia.admin', '1', true);
  update barberias
     set funciones_off = case when p_activa then array_remove(funciones_off, p_funcion)
                              else array_append(array_remove(funciones_off, p_funcion), p_funcion) end
   where id = p_barberia
   returning funciones_off into v;
  if not found then raise exception 'Negocio no encontrado'; end if;
  return v;
end $$;
revoke all on function public.admin_set_funcion(uuid, text, boolean) from public, anon;
grant execute on function public.admin_set_funcion(uuid, text, boolean) to authenticated;

-- Negocios para el panel de administración: ahora con sus funciones y uso.
create or replace function public.admin_negocios()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not es_admin() then raise exception 'No autorizado'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select b.id, b.nombre, b.email, b.whatsapp, b.plan, b.created_at, b.activo, b.slug, b.funciones_off,
             (select count(*) from barberos z where z.barberia_id = b.id and z.activo is not false) as profesionales,
             (select max(v.fecha) from visitas v where v.barberia_id = b.id) as ultima_venta,
             (select count(*) from visitas v where v.barberia_id = b.id and v.fecha >= (now() at time zone 'America/Santiago')::date - 30) as ventas_30d
        from barberias b order by b.created_at desc limit 500) x
  ), '[]'::jsonb);
end $$;

-- Gift cards online: con la función apagada no se ofrecen ni se pueden comprar.
-- (Aplicado en la base como migración gift_respeta_funciones: agrega
--  funcion_activa(p_barberia_id, 'gift') a gift_info_publico y crear_gift_online.)
do $$
declare d text;
begin
  d := pg_get_functiondef('public.gift_info_publico(uuid)'::regprocedure);
  if position('funcion_activa' in d) = 0 then
    d := replace(d, 'select case when coalesce(c.gift_online, false) then', 'select case when coalesce(c.gift_online, false) and funcion_activa(p_barberia_id, ''gift'') then');
    execute d;
  end if;
  d := pg_get_functiondef('public.crear_gift_online(uuid,text,text,text,text,text,text,text,text,text)'::regprocedure);
  if position('funcion_activa' in d) = 0 then
    d := replace(d, 'if not found or not c.gift_online then', 'if not found or not c.gift_online or not funcion_activa(p_barberia_id, ''gift'') then');
    execute d;
  end if;
end $$;
