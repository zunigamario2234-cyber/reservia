-- =============================================================================
-- SERVICIOS DESTACADOS EN LA PÁGINA DE RESERVAS Y EL CLUB
--   · servicios.etiqueta: etiqueta que elige el dueño ("Imperdible", "El más
--     top", "Favorito de la casa"…). Máx. 24 caracteres.
--   · "Más pedido": automático, el servicio con más reservas de los últimos 90
--     días (mínimo 3). En el link de un profesional, el más pedido con él.
--     barberias.mostrar_mas_pedido lo apaga.
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

alter table public.servicios add column if not exists etiqueta text;
alter table public.servicios drop constraint if exists servicios_etiqueta_largo;
alter table public.servicios add constraint servicios_etiqueta_largo check (etiqueta is null or char_length(etiqueta) <= 24);
alter table public.barberias add column if not exists mostrar_mas_pedido boolean not null default true;

-- Solo devuelve cuál es (sin cantidades): la página pública no necesita saber
-- cuánto vende el negocio.
create or replace function public.servicio_mas_pedido(p_barberia_id uuid, p_barbero_nombre text default null)
returns uuid language sql stable security definer set search_path to 'public' as $$
  select s.id
    from reservas r
    join servicios s on s.barberia_id = r.barberia_id
                    and (s.id::text = r.servicio or lower(btrim(s.nombre)) = lower(btrim(r.servicio)))
   where r.barberia_id = p_barberia_id
     and coalesce((select b.mostrar_mas_pedido from barberias b where b.id = p_barberia_id), true)
     and r.fecha between current_date - 90 and current_date
     and r.estado not in ('Cancelada', 'No asistió')
     and s.activo
     and (p_barbero_nombre is null or lower(btrim(r.barbero_nombre)) = lower(btrim(p_barbero_nombre)))
   group by s.id
  having count(*) >= 3
   order by count(*) desc, s.id
   limit 1;
$$;
grant execute on function public.servicio_mas_pedido(uuid, text) to anon, authenticated;
