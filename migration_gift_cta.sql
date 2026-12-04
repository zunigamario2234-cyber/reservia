-- =============================================================================
-- BOTÓN "REGALA UNA GIFT CARD" EN LA PÁGINA DE RESERVAS Y EL CLUB
-- abono_config.gift_cta_texto: texto propio del negocio. Vacío = automático
-- según la fecha (Navidad, Año nuevo, San Valentín, Día de la Madre/Padre).
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================
alter table public.abono_config add column if not exists gift_cta_texto text;
alter table public.abono_config drop constraint if exists abono_config_gift_cta_largo;
alter table public.abono_config add constraint abono_config_gift_cta_largo check (gift_cta_texto is null or char_length(gift_cta_texto) <= 48);

create or replace function public.gift_info_publico(p_barberia_id uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when coalesce(c.gift_online, false) and funcion_activa(p_barberia_id, 'gift') then jsonb_build_object(
      'activo', true, 'vence_dias', c.gift_vence_dias, 'cta_texto', nullif(btrim(c.gift_cta_texto), ''),
      'servicios', coalesce((select jsonb_agg(jsonb_build_object('nombre', s.nombre, 'precio', s.precio, 'descripcion', s.descripcion) order by s.orden nulls last, s.precio)
                               from servicios s where s.barberia_id = p_barberia_id and s.activo and s.precio > 0), '[]'::jsonb))
    else jsonb_build_object('activo', false) end
    from (select 1) x left join abono_config c on c.barberia_id = p_barberia_id;
$$;
