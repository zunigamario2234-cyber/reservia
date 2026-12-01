-- =============================================================================
-- GIFT CARDS ONLINE (compra por transferencia)
-- Correr DESPUÉS de migration_gift_cards.sql y migration_abono.sql.
--
-- El cliente elige un servicio en regalar.html, deja sus datos y los de quien
-- recibe, transfiere a la cuenta del negocio (los mismos datos bancarios del
-- abono: abono_config) y sube el comprobante. La gift card queda
-- "Por confirmar": el dueño revisa que la plata llegó y la confirma. Recién ahí
-- pasa a "Activa" (se puede canjear) y se envía por correo con el link a
-- regalo.html, donde se abre el sobre.
--
-- Estados nuevos: 'Pendiente pago' (creada, sin comprobante), 'Por confirmar'
-- (subió comprobante), 'Rechazada' (el dueño no recibió la plata). Los canjes
-- solo aceptan 'Activa', así que una gift card sin confirmar no se puede usar.
--
-- ⚠ SIN begin;/commit; A PROPÓSITO. Correr completo.
-- =============================================================================

alter table public.abono_config add column if not exists gift_online boolean not null default false;
alter table public.abono_config add column if not exists gift_vence_meses integer not null default 6;
alter table public.abono_config drop constraint if exists abono_config_gift_vence_chk;
alter table public.abono_config add constraint abono_config_gift_vence_chk check (gift_vence_meses between 1 and 24);

alter table public.gift_cards drop constraint if exists gift_cards_estado_check;
alter table public.gift_cards add constraint gift_cards_estado_check
  check (estado in ('Activa','Canjeada','Anulada','Pendiente pago','Por confirmar','Rechazada'));
alter table public.gift_cards
  add column if not exists origen text not null default 'panel',
  add column if not exists token uuid,
  add column if not exists mensaje text,
  add column if not exists diseno text not null default 'clasica',
  add column if not exists comprador_correo text,
  add column if not exists comprador_whatsapp text,
  add column if not exists para_correo text,
  add column if not exists para_whatsapp text,
  add column if not exists comprobante text,
  add column if not exists pagada_at timestamptz,
  add column if not exists enviada_at timestamptz;
alter table public.gift_cards drop constraint if exists gift_cards_diseno_chk;
alter table public.gift_cards add constraint gift_cards_diseno_chk check (diseno in ('clasica','navidad','anio_nuevo'));
create index if not exists gift_cards_token_idx on public.gift_cards (token) where token is not null;

-- ── Lo que ve la página pública antes de comprar ─────────────────────────────
create or replace function public.gift_info_publico(p_barberia_id uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when coalesce(c.gift_online, false) then jsonb_build_object(
      'activo', true, 'vence_meses', c.gift_vence_meses,
      'servicios', coalesce((select jsonb_agg(jsonb_build_object('nombre', s.nombre, 'precio', s.precio, 'descripcion', s.descripcion) order by s.orden nulls last, s.precio)
                               from servicios s where s.barberia_id = p_barberia_id and s.activo and s.precio > 0), '[]'::jsonb))
    else jsonb_build_object('activo', false) end
    from (select 1) x left join abono_config c on c.barberia_id = p_barberia_id;
$$;
grant execute on function public.gift_info_publico(uuid) to anon, authenticated;

-- ── Crear la compra (anónimo) ────────────────────────────────────────────────
create or replace function public.crear_gift_online(
  p_barberia_id uuid, p_servicio text, p_de text, p_para text, p_mensaje text,
  p_comprador_correo text, p_comprador_whatsapp text,
  p_para_correo text default null, p_para_whatsapp text default null, p_diseno text default 'clasica')
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c abono_config%rowtype; v_precio numeric; v_fila gift_cards%rowtype; v_codigo text; i int;
begin
  select * into c from abono_config where barberia_id = p_barberia_id;
  if not found or not c.gift_online then raise exception 'Este negocio no vende gift cards online'; end if;
  if c.numero_cuenta is null or btrim(c.numero_cuenta) = '' then raise exception 'El negocio aún no tiene datos para transferir'; end if;
  select precio into v_precio from servicios
   where barberia_id = p_barberia_id and activo and nombre = p_servicio and precio > 0
   order by precio limit 1;
  if v_precio is null then raise exception 'Elige un servicio de la lista'; end if;
  if coalesce(btrim(p_de), '') = '' or coalesce(btrim(p_para), '') = '' then raise exception 'Escribe quién regala y para quién es'; end if;
  if coalesce(btrim(p_comprador_correo), '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Escribe un correo válido'; end if;
  if p_para_correo is not null and btrim(p_para_correo) <> '' and btrim(p_para_correo) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'El correo de quien recibe no es válido'; end if;
  -- Freno a abusos: no más de 30 compras sin pagar por negocio en la última hora.
  if (select count(*) from gift_cards where barberia_id = p_barberia_id and estado = 'Pendiente pago'
        and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Hay muchas compras pendientes. Intenta en un rato';
  end if;
  for i in 1..5 loop
    v_codigo := gift_card_codigo_nuevo();
    exit when not exists (select 1 from gift_cards where barberia_id = p_barberia_id and codigo = v_codigo);
  end loop;
  insert into gift_cards (barberia_id, codigo, servicio, valor, estado, para_nombre, de_nombre, mensaje,
                          vence, origen, token, diseno, comprador_correo, comprador_whatsapp, para_correo, para_whatsapp)
  values (p_barberia_id, v_codigo, p_servicio, v_precio, 'Pendiente pago', left(btrim(p_para), 60), left(btrim(p_de), 60),
          nullif(left(btrim(coalesce(p_mensaje, '')), 280), ''),
          (current_date + make_interval(months => c.gift_vence_meses))::date, 'online', gen_random_uuid(),
          case when p_diseno in ('clasica','navidad','anio_nuevo') then p_diseno else 'clasica' end,
          lower(btrim(p_comprador_correo)), nullif(left(btrim(coalesce(p_comprador_whatsapp, '')), 20), ''),
          nullif(lower(btrim(coalesce(p_para_correo, ''))), ''), nullif(left(btrim(coalesce(p_para_whatsapp, '')), 20), ''))
  returning * into v_fila;
  return jsonb_build_object('id', v_fila.id, 'token', v_fila.token);
end $$;
grant execute on function public.crear_gift_online(uuid, text, text, text, text, text, text, text, text, text) to anon, authenticated;

-- ── Ver una compra / gift card con su token ──────────────────────────────────
-- El código solo se entrega cuando está Activa o Canjeada: antes de confirmar
-- el pago no hay nada que canjear.
create or replace function public.get_gift_publico(p_id uuid, p_token uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare g gift_cards%rowtype; c abono_config%rowtype; b barberias%rowtype;
begin
  select * into g from gift_cards where id = p_id and token = p_token;
  if not found then return null; end if;
  select * into c from abono_config where barberia_id = g.barberia_id;
  select * into b from barberias where id = g.barberia_id;
  return jsonb_build_object(
    'estado', g.estado, 'servicio', g.servicio, 'valor', g.valor, 'de', g.de_nombre, 'para', g.para_nombre,
    'mensaje', g.mensaje, 'diseno', g.diseno, 'vence', g.vence,
    'codigo', case when g.estado in ('Activa','Canjeada') then g.codigo end,
    'subio_comprobante', g.comprobante is not null,
    'banco', c.banco, 'tipo_cuenta', c.tipo_cuenta, 'numero_cuenta', c.numero_cuenta, 'titular', c.titular,
    'rut', c.rut, 'instrucciones', c.instrucciones, 'correo_contacto', coalesce(b.email_contacto, b.email),
    'negocio', b.nombre, 'logo_url', b.logo_url, 'slug', b.slug, 'barberia_id', g.barberia_id,
    'color_marca', b.color_marca, 'modo_tema', b.modo_tema, 'whatsapp', b.whatsapp, 'direccion', b.direccion);
end $$;
grant execute on function public.get_gift_publico(uuid, uuid) to anon, authenticated;

-- ── Comprobante ──────────────────────────────────────────────────────────────
create or replace function public.gift_puede_subir(p_name text)
returns boolean language plpgsql stable security definer set search_path to 'public' as $$
declare partes text[];
begin
  partes := string_to_array(p_name, '/');
  if array_length(partes, 1) <> 3 then return false; end if;
  if partes[1] !~ '^[0-9a-f-]{36}$' or partes[2] !~ '^[0-9a-f-]{36}$' then return false; end if;
  return exists (select 1 from gift_cards g
     where g.id = partes[2]::uuid and g.barberia_id = partes[1]::uuid and g.token is not null
       and left(partes[3], 36) = g.token::text and g.estado in ('Pendiente pago','Por confirmar'));
end $$;

create or replace function public.gift_marcar_transferido(p_id uuid, p_token uuid, p_path text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare g gift_cards%rowtype;
begin
  select * into g from gift_cards where id = p_id and token = p_token for update;
  if not found then raise exception 'Compra no encontrada'; end if;
  if g.estado in ('Activa','Canjeada') then return jsonb_build_object('ok', true, 'ya_confirmada', true); end if;
  if g.estado not in ('Pendiente pago','Por confirmar') then raise exception 'Esta compra fue anulada. Escríbele al negocio'; end if;
  if p_path is null or p_path not like g.barberia_id::text || '/' || g.id::text || '/' || g.token::text || '%' then
    raise exception 'Sube el comprobante de la transferencia';
  end if;
  update gift_cards set estado = 'Por confirmar', comprobante = p_path where id = g.id;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.gift_marcar_transferido(uuid, uuid, text) to anon, authenticated;

-- ── Lado del dueño ───────────────────────────────────────────────────────────
create or replace function public.gift_confirmar(p_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare g gift_cards%rowtype;
begin
  if auth_barberia_id() is null or auth_rol() <> 'dueno' then raise exception 'No autorizado'; end if;
  select * into g from gift_cards where id = p_id and barberia_id = auth_barberia_id() for update;
  if not found then raise exception 'Gift card no encontrada'; end if;
  if g.estado not in ('Pendiente pago','Por confirmar','Rechazada') then raise exception 'Esta gift card ya estaba confirmada'; end if;
  update gift_cards set estado = 'Activa', pagada_at = now() where id = g.id;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.gift_confirmar(uuid) to authenticated;

create or replace function public.gift_rechazar(p_id uuid, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare g gift_cards%rowtype;
begin
  if auth_barberia_id() is null or auth_rol() <> 'dueno' then raise exception 'No autorizado'; end if;
  select * into g from gift_cards where id = p_id and barberia_id = auth_barberia_id() for update;
  if not found then raise exception 'Gift card no encontrada'; end if;
  if g.estado not in ('Pendiente pago','Por confirmar') then raise exception 'Solo se puede rechazar una compra sin confirmar'; end if;
  update gift_cards set estado = 'Rechazada',
         notas = nullif(btrim(concat_ws(' · ', notas, nullif(btrim(coalesce(p_motivo, '')), ''))), '')
   where id = g.id;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.gift_rechazar(uuid, text) to authenticated;

-- ── Storage: bucket privado de comprobantes de gift cards ────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes-gift', 'comprobantes-gift', false, 5242880,
        array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'];

drop policy if exists comprobantes_gift_subir on storage.objects;
create policy comprobantes_gift_subir on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'comprobantes-gift' and public.gift_puede_subir(name));

drop policy if exists comprobantes_gift_ver on storage.objects;
create policy comprobantes_gift_ver on storage.objects for select
  to authenticated
  using (bucket_id = 'comprobantes-gift'
         and (storage.foldername(name))[1] = auth_barberia_id()::text
         and auth_rol() = 'dueno');

-- ── Canje: solo gift cards Activas (las online sin confirmar no se canjean) ──
create or replace function public.gift_card_canjear_interno(p_barberia uuid, p_codigo text, p_cobro_id uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare
  v_gc public.gift_cards;
  v_hoy date := (now() at time zone 'America/Santiago')::date;
begin
  select * into v_gc from gift_cards
    where barberia_id = p_barberia and codigo = upper(btrim(p_codigo))
    for update;
  if not found then
    raise exception 'Gift card % no existe en este negocio', p_codigo;
  end if;
  if v_gc.estado = 'Canjeada' then
    raise exception 'La gift card % ya fue canjeada', v_gc.codigo;
  end if;
  if v_gc.estado = 'Anulada' or v_gc.estado = 'Rechazada' then
    raise exception 'La gift card % está anulada', v_gc.codigo;
  end if;
  if v_gc.estado <> 'Activa' then
    raise exception 'La gift card % todavía no está pagada', v_gc.codigo;
  end if;
  if v_gc.vence is not null and v_gc.vence < v_hoy then
    raise exception 'La gift card % venció el %', v_gc.codigo, v_gc.vence;
  end if;
  update gift_cards
     set estado = 'Canjeada', canjeada_at = now(), cobro_id = p_cobro_id
   where id = v_gc.id;
  return v_gc.servicio;
end;
$$;

-- ── VERIFICACIÓN ─────────────────────────────────────────────────────────────
-- select public.gift_info_publico('<barberia_id>');   → {"activo": false} hasta activarlo

-- ── Vencimiento en días (5, 10, 15, 20 o 30) — 01-12-2026 ─────────────────
-- Reemplaza gift_vence_meses (queda sin uso). El vencimiento se fija al
-- confirmar el pago: gift_confirmar, gift_info_publico y crear_gift_online se
-- actualizaron en la base (migración gift_online_vence_dias) para usar
-- abono_config.gift_vence_dias.
alter table public.abono_config add column if not exists gift_vence_dias integer not null default 30;
alter table public.abono_config drop constraint if exists abono_config_gift_vence_dias_chk;
alter table public.abono_config add constraint abono_config_gift_vence_dias_chk check (gift_vence_dias in (5,10,15,20,30));
