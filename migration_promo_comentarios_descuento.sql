-- Promociones vendidas: comentarios y descuento guardado antes de cobrar.
-- Aplicada en producción el 23-12-2026 ("promo_comentarios_y_descuento_guardado").
alter table public.promocion_ventas add column if not exists comentarios jsonb not null default '[]'::jsonb;
alter table public.promocion_ventas add column if not exists descuento_pct numeric check (descuento_pct is null or (descuento_pct > 0 and descuento_pct <= 100));
alter table public.reservas add column if not exists descuento_pct numeric check (descuento_pct is null or (descuento_pct > 0 and descuento_pct <= 100));

create or replace function public.promo_venta_comentar(p_venta uuid, p_texto text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_t text := left(btrim(coalesce(p_texto,'')), 500); v_quien text; v_c jsonb;
begin
  if auth_rol() not in ('dueno','recepcion') then raise exception 'No autorizado'; end if;
  if v_t = '' then raise exception 'Escribe el comentario'; end if;
  select coalesce(nullif(btrim(nombre),''), case when rol='dueno' then 'Dueño' else 'Recepción' end) into v_quien from perfiles where id = auth.uid();
  update promocion_ventas
     set comentarios = coalesce(comentarios,'[]'::jsonb) || jsonb_build_array(jsonb_build_object('t', v_t, 'quien', v_quien, 'at', now()))
   where id = p_venta and barberia_id = auth_barberia_id()
  returning comentarios into v_c;
  if v_c is null then raise exception 'Promoción no encontrada'; end if;
  return v_c;
end $$;
grant execute on function public.promo_venta_comentar(uuid, text) to authenticated;
