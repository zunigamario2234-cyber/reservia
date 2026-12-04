-- =============================================================================
-- RESEÑAS DEL PROFESIONAL (Mi Agenda → "Compartir mis reseñas")
--
-- El profesional ve las encuestas respondidas de sus propias atenciones para
-- armar una imagen y compartirla. Del cliente solo sale el nombre y la inicial
-- del apellido; nunca el teléfono ni el correo.
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

create or replace function public.mis_resenas()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_barbero uuid := auth_barbero_id(); v_barberia uuid := auth_barberia_id(); v_nombre text;
begin
  if v_barbero is null or v_barberia is null then raise exception 'No autorizado'; end if;
  select nombre into v_nombre from barberos where id = v_barbero and barberia_id = v_barberia;
  return coalesce((
    select jsonb_agg(x order by x->>'fecha' desc) from (
      select jsonb_build_object(
        'id', e.id, 'puntaje', e.puntaje, 'comentario', nullif(btrim(coalesce(e.comentario,'')),''),
        'fecha', (e.respondida_at at time zone 'America/Santiago')::date,
        'servicio', v.servicio,
        'cliente', btrim(split_part(btrim(coalesce(c.nombre,'')),' ',1) || coalesce(' ' || nullif(left(btrim(coalesce(c.apellido,'')),1),'') || '.', ''))
      ) x
      from encuestas e
      join visitas v on v.id = e.visita_id and v.barberia_id = v_barberia
      left join clientes c on c.id = e.cliente_id
      where e.barberia_id = v_barberia and e.respondida_at is not null and e.puntaje is not null
        and lower(btrim(coalesce(v.barbero_nombre,''))) = lower(btrim(coalesce(v_nombre,'')))
      order by e.respondida_at desc
      limit 200
    ) t), '[]'::jsonb);
end $$;
revoke all on function public.mis_resenas() from public, anon;
grant execute on function public.mis_resenas() to authenticated;
