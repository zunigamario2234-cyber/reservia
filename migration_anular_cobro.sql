-- =============================================================================
-- ANULAR COBRO
--
-- Deshace un cobro registrado por error, en una sola transacción:
--   · borra las visitas del cobro (y sus encuestas, por cascada)
--   · borra los productos vendidos y devuelve el stock (con movimiento)
--   · la gift card canjeada vuelve a quedar Activa
--   · las visitas de promoción vuelven a Agendada (y la venta a Por pagar si
--     era la visita que la pagó)
--   · las reservas del cobro vuelven a Confirmada, sin cobrar
--   · boletas: las que aún no salieron quedan 'anulada'; las ya emitidas
--     quedan 'por_anular' hasta que se anulen en el SII (honorarios: anular la
--     BHE; boleta del local: nota de crédito) y se marquen como anuladas.
-- Queda una foto completa en cobros_anulados.
--
-- Sirve para cobros del panel (p_cobro_id) y de Mi Agenda (p_visita_id, que no
-- tienen cobro_id). Solo el dueño.
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

alter table public.boletas drop constraint if exists boletas_estado_chk;
alter table public.boletas add constraint boletas_estado_chk check (estado = any (array[
  'pendiente','enviando','en_proceso','emitida','rechazada','error','desconocido','por_emitir','por_anular','anulada']));
alter table public.boletas add column if not exists anulada_at timestamptz;

create table if not exists public.cobros_anulados (
  id uuid primary key default gen_random_uuid(),
  barberia_id uuid not null references public.barberias(id) on delete cascade,
  cobro_id uuid,
  visita_id uuid,
  motivo text not null,
  total numeric not null default 0,
  detalle jsonb not null default '{}'::jsonb,
  anulado_por uuid,
  created_at timestamptz not null default now()
);
create index if not exists cobros_anulados_barberia_idx on public.cobros_anulados (barberia_id, created_at desc);
alter table public.cobros_anulados enable row level security;
drop policy if exists cobros_anulados_dueno on public.cobros_anulados;
create policy cobros_anulados_dueno on public.cobros_anulados for select
  using (barberia_id = auth_barberia_id() and auth_rol() = 'dueno');

create or replace function public.anular_cobro(p_cobro_id uuid, p_visita_id uuid default null, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_barberia uuid := auth_barberia_id();
  v_vis jsonb; v_prod jsonb; v_bol jsonb; v_res jsonb := '[]'::jsonb;
  v_total numeric := 0; v_fecha date;
  r record; v_rid uuid; v_gift text;
  v_por_anular jsonb := '[]'::jsonb; v_n_bol int := 0;
  v_motivo text := nullif(btrim(coalesce(p_motivo,'')),'');
begin
  if v_barberia is null or auth_rol() <> 'dueno' then raise exception 'Solo el dueño puede anular cobros'; end if;
  if p_cobro_id is null and p_visita_id is null then raise exception 'Falta el cobro'; end if;
  if v_motivo is null then raise exception 'Indica el motivo de la anulación'; end if;
  if length(v_motivo) > 300 then v_motivo := left(v_motivo, 300); end if;

  -- Visitas del cobro (o la visita suelta de Mi Agenda)
  select coalesce(jsonb_agg(to_jsonb(v)), '[]'::jsonb), coalesce(sum(coalesce(v.valor,0)+coalesce(v.propina,0)),0), min(v.fecha)
    into v_vis, v_total, v_fecha
    from visitas v
   where v.barberia_id = v_barberia
     and ((p_cobro_id is not null and v.cobro_id = p_cobro_id) or (p_cobro_id is null and v.id = p_visita_id and v.cobro_id is null));

  select coalesce(jsonb_agg(to_jsonb(cp)), '[]'::jsonb) into v_prod
    from cobro_productos cp where p_cobro_id is not null and cp.cobro_id = p_cobro_id and cp.barberia_id = v_barberia;

  if jsonb_array_length(v_vis) = 0 and jsonb_array_length(v_prod) = 0 then
    raise exception 'No encontramos ese cobro (quizás ya se anuló)';
  end if;
  v_total := v_total + coalesce((select sum((x->>'valor')::numeric) from jsonb_array_elements(v_prod) x), 0);
  if v_fecha is null then v_fecha := (select min((x->>'fecha')::date) from jsonb_array_elements(v_prod) x); end if;

  -- Reservas: la misma fecha, hora y profesional de cada visita, ya cobradas.
  for r in select * from jsonb_to_recordset(v_vis) as x(id uuid, fecha date, hora time, barbero_nombre text, cliente_id uuid) loop
    select res.id into v_rid from reservas res
     where res.barberia_id = v_barberia and res.procesado and res.fecha = r.fecha and res.hora = r.hora
       and lower(btrim(coalesce(res.barbero_nombre,''))) = lower(btrim(coalesce(r.barbero_nombre,'')))
       and not (res.id = any (select (e #>> '{}')::uuid from jsonb_array_elements(v_res) e))
     order by res.created_at limit 1;
    if v_rid is not null then
      v_res := v_res || jsonb_build_array(v_rid::text);
      update reservas set procesado = false, estado = 'Confirmada' where id = v_rid;
    end if;
  end loop;

  -- Promociones
  update promocion_visitas pv set estado = 'Agendada', cobro_id = null, atendida_at = null
   where pv.barberia_id = v_barberia and pv.estado = 'Atendida'
     and ((p_cobro_id is not null and pv.cobro_id = p_cobro_id)
          or pv.reserva_id = any (select (e #>> '{}')::uuid from jsonb_array_elements(v_res) e));
  update promocion_ventas s set estado = 'Por pagar', cobro_id = null, pagada_at = null
   where s.barberia_id = v_barberia and s.estado in ('Pagada','Completada')
     and exists (select 1 from promocion_visitas pv where pv.venta_id = s.id and pv.numero = 1 and pv.estado = 'Agendada');
  update promocion_ventas s set estado = 'Pagada'
   where s.barberia_id = v_barberia and s.estado = 'Completada'
     and exists (select 1 from promocion_visitas pv where pv.venta_id = s.id and pv.estado = 'Agendada');

  -- Gift card canjeada en este cobro
  if p_cobro_id is not null then
    update gift_cards set estado = 'Activa', canjeada_at = null, cobro_id = null
     where barberia_id = v_barberia and cobro_id = p_cobro_id and estado = 'Canjeada'
     returning codigo into v_gift;
  end if;

  -- Stock de los productos
  for r in select * from jsonb_to_recordset(v_prod) as x(producto_id uuid, cantidad int, barbero_nombre text) loop
    update inventario set stock = stock + r.cantidad where id = r.producto_id and barberia_id = v_barberia;
    insert into movimientos_stock (barberia_id, producto_id, tipo, cantidad, motivo, responsable, fecha)
    values (v_barberia, r.producto_id, 'entrada', r.cantidad, 'Anulación de venta', r.barbero_nombre, (now() at time zone 'America/Santiago')::date);
  end loop;

  -- Boletas
  select coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb) into v_bol from boletas b
   where b.barberia_id = v_barberia
     and ((p_cobro_id is not null and b.cobro_id = p_cobro_id)
          or b.visita_id = any (select (x->>'id')::uuid from jsonb_array_elements(v_vis) x));
  for r in select * from jsonb_to_recordset(v_bol) as x(id uuid, estado text, emisor text, folio text, tipo_dte int, monto_total int, barbero_id uuid) loop
    v_n_bol := v_n_bol + 1;
    if r.estado in ('emitida','enviando','en_proceso') or (r.estado = 'desconocido' and r.folio is not null) then
      update boletas set estado = 'por_anular', updated_at = now(),
             error = case when r.emisor = 'profesional' then 'Anular la boleta de honorarios en el SII' else 'Emitir nota de crédito en el SII' end
       where id = r.id;
      v_por_anular := v_por_anular || jsonb_build_array(jsonb_build_object('id', r.id, 'emisor', r.emisor, 'folio', r.folio,
        'tipo_dte', r.tipo_dte, 'monto', r.monto_total, 'barbero_id', r.barbero_id,
        'profesional', (select nombre from barberos where id = r.barbero_id)));
    elsif r.estado not in ('anulada','por_anular') then
      update boletas set estado = 'anulada', anulada_at = now(), updated_at = now(), error = null where id = r.id;
    end if;
  end loop;

  insert into cobros_anulados (barberia_id, cobro_id, visita_id, motivo, total, detalle, anulado_por)
  values (v_barberia, p_cobro_id, p_visita_id, v_motivo, v_total,
          jsonb_build_object('visitas', v_vis, 'productos', v_prod, 'boletas', v_bol, 'reservas', v_res, 'gift_card', v_gift, 'fecha', v_fecha),
          auth.uid());

  delete from cobro_productos where p_cobro_id is not null and cobro_id = p_cobro_id and barberia_id = v_barberia;
  delete from visitas where barberia_id = v_barberia and id = any (select (x->>'id')::uuid from jsonb_array_elements(v_vis) x);

  return jsonb_build_object('ok', true, 'total', v_total, 'visitas', jsonb_array_length(v_vis),
    'productos', jsonb_array_length(v_prod), 'reservas', jsonb_array_length(v_res), 'gift_card', v_gift,
    'boletas', v_n_bol, 'por_anular', v_por_anular);
end $$;
revoke all on function public.anular_cobro(uuid, uuid, text) from public, anon;
grant execute on function public.anular_cobro(uuid, uuid, text) to authenticated;

-- Marca como anulada en Reservia una boleta ya anulada en el SII.
-- El dueño, cualquiera; el profesional, solo su propia boleta de honorarios.
create or replace function public.boleta_marcar_anulada(p_boleta_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth_barberia_id() is null then raise exception 'No autorizado'; end if;
  update boletas set estado = 'anulada', anulada_at = now(), updated_at = now(), error = null
   where id = p_boleta_id and barberia_id = auth_barberia_id() and estado = 'por_anular'
     and (auth_rol() = 'dueno' or (emisor = 'profesional' and barbero_id is not null and barbero_id = auth_barbero_id()));
  if not found then raise exception 'Esa boleta no está pendiente de anular'; end if;
end $$;
revoke all on function public.boleta_marcar_anulada(uuid) from public, anon;
grant execute on function public.boleta_marcar_anulada(uuid) to authenticated;
