-- =============================================================================
-- CLUB: niveles por visitas mínimas y fechas para los tickets
-- · get_club_vip_publico elige el nivel por visitas_minimas (antes por "orden",
--   que en Essentials quedó desordenado: Bronce tenía orden 5 y tapaba a Plata).
-- · get_club_visitas_fechas: fecha y servicio de cada visita, para timbrar los
--   tickets del Club.
-- (Aplicada en la base como migración club_niveles_por_visitas.)
-- ⚠ SIN begin;/commit; A PROPÓSITO.
-- =============================================================================
create or replace function public.get_club_vip_publico(p_barberia_id uuid, p_cliente_id uuid)
returns table(cliente_id uuid, barberia_id uuid, nombre text, total_visitas bigint, nivel text)
language sql security definer set search_path to 'public' as $$
  with base as (
    select c.id as cliente_id, c.barberia_id, c.nombre, count(v.id) as total_visitas
    from clientes c left join visitas v on v.cliente_id = c.id
    where c.id = p_cliente_id and c.barberia_id = p_barberia_id
    group by c.id, c.barberia_id, c.nombre
  )
  select base.cliente_id, base.barberia_id, base.nombre, base.total_visitas,
    coalesce((select nv.nombre from niveles_vip nv
               where nv.barberia_id = base.barberia_id and nv.visitas_minimas <= base.total_visitas
               order by nv.visitas_minimas desc, nv.orden desc limit 1), 'Sin nivel') as nivel
  from base;
$$;
create or replace function public.get_club_visitas_fechas(p_barberia_id uuid, p_cliente_id uuid)
returns table(fecha date, servicio text)
language sql stable security definer set search_path to 'public' as $$
  select v.fecha, v.servicio from visitas v
   where v.barberia_id = p_barberia_id and v.cliente_id = p_cliente_id
   order by v.fecha, v.hora nulls last limit 200;
$$;
grant execute on function public.get_club_visitas_fechas(uuid, uuid) to anon, authenticated;
