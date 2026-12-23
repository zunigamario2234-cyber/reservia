-- SORTEOS: el negocio (o un profesional) sortea premios entre los clientes
-- que se atendieron en un período. Premios: servicios (se agendan y se cobran
-- en $0) o productos (se entregan en $0 y se descuentan del inventario).
-- El azar corre en el servidor (sorteo_realizar), no en el navegador.

create table if not exists public.sorteos (
  id uuid primary key default gen_random_uuid(),
  barberia_id uuid not null references public.barberias(id) on delete cascade,
  titulo text not null,
  alcance text not null default 'barberia' check (alcance in ('barberia','profesional')),
  barbero_nombre text,
  desde date not null,
  hasta date not null,
  servicio text,
  chances text not null default 'cliente' check (chances in ('cliente','atencion')),
  estado text not null default 'Borrador' check (estado in ('Borrador','Realizado','Anulado')),
  participantes int,
  realizado_at timestamptz,
  created_at timestamptz not null default now(),
  check (hasta >= desde),
  check (alcance = 'barberia' or coalesce(btrim(barbero_nombre),'') <> '')
);
create table if not exists public.sorteo_premios (
  id uuid primary key default gen_random_uuid(),
  sorteo_id uuid not null references public.sorteos(id) on delete cascade,
  barberia_id uuid not null,
  tipo text not null check (tipo in ('servicio','producto')),
  servicio text,
  producto_id uuid references public.inventario(id) on delete set null,
  producto_nombre text,
  cantidad int not null default 1 check (cantidad between 1 and 50),
  orden int not null default 0,
  check ((tipo = 'servicio' and coalesce(btrim(servicio),'') <> '') or (tipo = 'producto' and producto_id is not null))
);
create table if not exists public.sorteo_ganadores (
  id uuid primary key default gen_random_uuid(),
  sorteo_id uuid not null references public.sorteos(id) on delete cascade,
  premio_id uuid not null references public.sorteo_premios(id) on delete cascade,
  barberia_id uuid not null,
  cliente_id uuid references public.clientes(id) on delete set null,
  nombre text not null,
  whatsapp text,
  puesto int not null,
  estado text not null default 'Pendiente' check (estado in ('Pendiente','Agendado','Canjeado','Anulado')),
  reserva_id uuid,
  canjeado_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists sorteos_barberia_idx on public.sorteos(barberia_id, created_at desc);
create index if not exists sorteo_ganadores_sorteo_idx on public.sorteo_ganadores(sorteo_id);
alter table public.reservas add column if not exists sorteo_ganador_id uuid references public.sorteo_ganadores(id) on delete set null;

alter table public.sorteos enable row level security;
alter table public.sorteo_premios enable row level security;
alter table public.sorteo_ganadores enable row level security;
drop policy if exists sorteos_ver on public.sorteos;
create policy sorteos_ver on public.sorteos for select using (barberia_id = auth_barberia_id() and auth_rol() in ('dueno','recepcion'));
drop policy if exists sorteo_premios_ver on public.sorteo_premios;
create policy sorteo_premios_ver on public.sorteo_premios for select using (barberia_id = auth_barberia_id() and auth_rol() in ('dueno','recepcion'));
drop policy if exists sorteo_ganadores_ver on public.sorteo_ganadores;
create policy sorteo_ganadores_ver on public.sorteo_ganadores for select using (barberia_id = auth_barberia_id() and auth_rol() in ('dueno','recepcion'));

-- Quién participa: clientes con al menos una atención en el período (del
-- negocio o del profesional, y del servicio si se eligió). `atenciones` sirve
-- para el modo "una oportunidad por cada atención".
create or replace function public._sorteo_participantes(p_sorteo uuid)
returns table(cliente_id uuid, nombre text, whatsapp text, atenciones int)
language sql stable security definer set search_path to 'public' as $$
  select c.id,
         btrim(concat_ws(' ', c.nombre, c.apellido)),
         coalesce(nullif(btrim(c.whatsapp),''), t.whatsapp),
         count(*)::int
    from sorteos s
    join visitas v on v.barberia_id = s.barberia_id and v.fecha between s.desde and s.hasta
    join clientes c on c.id = v.cliente_id
    left join clientes t on t.id = c.titular_id
   where s.id = p_sorteo
     and coalesce(v.estado,'Atendida') not in ('Cancelada','No asistió')
     and (s.alcance = 'barberia' or lower(btrim(v.barbero_nombre)) = lower(btrim(s.barbero_nombre)))
     and (coalesce(btrim(s.servicio),'') = '' or lower(btrim(v.servicio)) = lower(btrim(s.servicio)))
   group by c.id, c.nombre, c.apellido, c.whatsapp, t.whatsapp
$$;
revoke all on function public._sorteo_participantes(uuid) from public, anon, authenticated;

create or replace function public.sorteo_participantes(p_sorteo uuid)
returns table(cliente_id uuid, nombre text, whatsapp text, atenciones int)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth_rol() not in ('dueno','recepcion') or not exists (select 1 from sorteos where id = p_sorteo and barberia_id = auth_barberia_id()) then
    raise exception 'No autorizado';
  end if;
  return query select * from _sorteo_participantes(p_sorteo) order by 2;
end $$;
grant execute on function public.sorteo_participantes(uuid) to authenticated;

-- Crear o editar (solo mientras está en borrador). p: {id?, titulo, alcance,
-- barbero_nombre, desde, hasta, servicio, chances, premios:[{tipo, servicio, producto_id, cantidad}]}
create or replace function public.sorteo_guardar(p jsonb)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_b uuid := auth_barberia_id(); v_id uuid := nullif(p->>'id','')::uuid; pr jsonb; i int := 0; v_prod text;
begin
  if v_b is null or auth_rol() <> 'dueno' then raise exception 'Solo el dueño puede crear sorteos'; end if;
  if coalesce(btrim(p->>'titulo'),'') = '' then raise exception 'Ponle un nombre al sorteo'; end if;
  if jsonb_array_length(coalesce(p->'premios','[]')) = 0 then raise exception 'Agrega al menos un premio'; end if;
  if v_id is null then
    insert into sorteos (barberia_id, titulo, alcance, barbero_nombre, desde, hasta, servicio, chances)
    values (v_b, btrim(p->>'titulo'), coalesce(p->>'alcance','barberia'), nullif(btrim(p->>'barbero_nombre'),''),
            (p->>'desde')::date, (p->>'hasta')::date, nullif(btrim(p->>'servicio'),''), coalesce(p->>'chances','cliente'))
    returning id into v_id;
  else
    update sorteos set titulo = btrim(p->>'titulo'), alcance = coalesce(p->>'alcance','barberia'),
           barbero_nombre = nullif(btrim(p->>'barbero_nombre'),''), desde = (p->>'desde')::date, hasta = (p->>'hasta')::date,
           servicio = nullif(btrim(p->>'servicio'),''), chances = coalesce(p->>'chances','cliente')
     where id = v_id and barberia_id = v_b and estado = 'Borrador';
    if not found then raise exception 'Este sorteo ya se realizó y no se puede editar'; end if;
    delete from sorteo_premios where sorteo_id = v_id;
  end if;
  if (select alcance from sorteos where id = v_id) = 'barberia' then update sorteos set barbero_nombre = null where id = v_id; end if;
  for pr in select * from jsonb_array_elements(p->'premios') loop
    i := i + 1; v_prod := null;
    if pr->>'tipo' = 'producto' then
      select nombre into v_prod from inventario where id = (pr->>'producto_id')::uuid and barberia_id = v_b;
      if v_prod is null then raise exception 'Producto no encontrado en el inventario'; end if;
    end if;
    insert into sorteo_premios (sorteo_id, barberia_id, tipo, servicio, producto_id, producto_nombre, cantidad, orden)
    values (v_id, v_b, pr->>'tipo', case when pr->>'tipo'='servicio' then nullif(btrim(pr->>'servicio'),'') end,
            case when pr->>'tipo'='producto' then (pr->>'producto_id')::uuid end, v_prod,
            greatest(1, least(50, coalesce((pr->>'cantidad')::int, 1))), i);
  end loop;
  return v_id;
end $$;
grant execute on function public.sorteo_guardar(jsonb) to authenticated;

-- Sortear: elige ganadores al azar en el servidor. Un cliente gana una sola
-- vez. Con chances='atencion', quien vino más veces tiene más oportunidades
-- (muestreo ponderado: clave = -ln(random()) / atenciones).
create or replace function public.sorteo_realizar(p_sorteo uuid)
returns int language plpgsql security definer set search_path to 'public' as $$
declare s sorteos%rowtype; pr record; g record; n int := 0; v_total int; puesto int := 0;
begin
  select * into s from sorteos where id = p_sorteo and barberia_id = auth_barberia_id() for update;
  if not found or auth_rol() <> 'dueno' then raise exception 'No autorizado'; end if;
  if s.estado <> 'Borrador' then raise exception 'Este sorteo ya se realizó'; end if;
  select count(*) into v_total from _sorteo_participantes(p_sorteo);
  if v_total = 0 then raise exception 'No hay clientes atendidos en ese período para sortear'; end if;
  drop table if exists _bolsa;
  create temp table _bolsa on commit drop as
    select p.cliente_id, p.nombre, p.whatsapp,
           -ln(greatest(random(), 1e-12)) / (case when s.chances = 'atencion' then p.atenciones else 1 end) as clave
      from _sorteo_participantes(p_sorteo) p;
  for pr in select * from sorteo_premios where sorteo_id = p_sorteo order by orden loop
    for g in select * from _bolsa order by clave limit pr.cantidad loop
      puesto := puesto + 1;
      insert into sorteo_ganadores (sorteo_id, premio_id, barberia_id, cliente_id, nombre, whatsapp, puesto)
      values (p_sorteo, pr.id, s.barberia_id, g.cliente_id, g.nombre, g.whatsapp, puesto);
      delete from _bolsa where cliente_id = g.cliente_id;
      n := n + 1;
    end loop;
  end loop;
  update sorteos set estado = 'Realizado', realizado_at = now(), participantes = v_total where id = p_sorteo;
  return n;
end $$;
grant execute on function public.sorteo_realizar(uuid) to authenticated;

create or replace function public.sorteo_anular(p_sorteo uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth_rol() <> 'dueno' then raise exception 'No autorizado'; end if;
  delete from sorteos where id = p_sorteo and barberia_id = auth_barberia_id() and estado = 'Borrador';
  if found then return; end if;
  update sorteos set estado = 'Anulado' where id = p_sorteo and barberia_id = auth_barberia_id();
  update sorteo_ganadores set estado = 'Anulado' where sorteo_id = p_sorteo and estado in ('Pendiente','Agendado');
end $$;
grant execute on function public.sorteo_anular(uuid) to authenticated;

-- Liga la reserva del premio al ganador: al cobrarla, el servicio va en $0.
create or replace function public.sorteo_vincular_reserva(p_ganador uuid, p_reserva uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_b uuid := auth_barberia_id();
begin
  if auth_rol() not in ('dueno','recepcion') then raise exception 'No autorizado'; end if;
  if not exists (select 1 from reservas where id = p_reserva and barberia_id = v_b) then raise exception 'Reserva no encontrada'; end if;
  update sorteo_ganadores g set estado = 'Agendado', reserva_id = p_reserva
   from sorteo_premios pr
   where g.id = p_ganador and g.barberia_id = v_b and pr.id = g.premio_id and pr.tipo = 'servicio' and g.estado in ('Pendiente','Agendado');
  if not found then raise exception 'Este premio ya fue canjeado o anulado'; end if;
  update reservas set sorteo_ganador_id = p_ganador where id = p_reserva;
end $$;
grant execute on function public.sorteo_vincular_reserva(uuid, uuid) to authenticated;

-- Premio producto: se entrega en $0, se descuenta 1 del inventario y queda
-- anotado como "Premio sorteo".
create or replace function public.sorteo_entregar_producto(p_ganador uuid, p_barbero text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_b uuid := auth_barberia_id(); g sorteo_ganadores%rowtype; pr sorteo_premios%rowtype; s sorteos%rowtype; v_hoy date := (now() at time zone 'America/Santiago')::date;
begin
  if auth_rol() not in ('dueno','recepcion') then raise exception 'No autorizado'; end if;
  select * into g from sorteo_ganadores where id = p_ganador and barberia_id = v_b for update;
  if not found then raise exception 'Ganador no encontrado'; end if;
  if g.estado <> 'Pendiente' then raise exception 'Este premio ya fue entregado o anulado'; end if;
  select * into pr from sorteo_premios where id = g.premio_id;
  select * into s from sorteos where id = g.sorteo_id;
  if pr.tipo <> 'producto' or pr.producto_id is null then raise exception 'Este premio no es un producto'; end if;
  if coalesce(btrim(p_barbero),'') = '' then raise exception 'Elige quién entrega el premio'; end if;
  update inventario set stock = stock - 1 where id = pr.producto_id and barberia_id = v_b and stock >= 1;
  if not found then raise exception 'No queda stock de %', pr.producto_nombre; end if;
  insert into movimientos_stock (barberia_id, producto_id, tipo, cantidad, motivo, responsable, notas, fecha)
  values (v_b, pr.producto_id, 'salida', 1, 'Premio sorteo', btrim(p_barbero), s.titulo || ' — ' || g.nombre, v_hoy);
  insert into cobro_productos (cobro_id, barberia_id, producto_id, barbero_nombre, cantidad, precio_unitario, descuento_monto, valor, comision_monto, fecha, metodo_pago)
  values (gen_random_uuid(), v_b, pr.producto_id, btrim(p_barbero), 1, 0, 0, 0, 0, v_hoy, 'Premio sorteo');
  update sorteo_ganadores set estado = 'Canjeado', canjeado_at = now() where id = g.id;
end $$;
grant execute on function public.sorteo_entregar_producto(uuid, text) to authenticated;

-- Al cobrar la reserva de un premio: la atención queda anotada como premio y
-- el ganador como canjeado.
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.registrar_cobro_conjunto'::regproc) into d;
  if position('sorteo_ganador_id' in d) > 0 then return; end if;
  n := replace(d, $x$    update reservas set procesado = true, estado = 'Atendida' where id = v_reserva.id;$x$,
$x$    update reservas set procesado = true, estado = 'Atendida' where id = v_reserva.id;
    if v_reserva.sorteo_ganador_id is not null then
      update visitas set fuente = 'Sorteo',
             notas = 'Premio sorteo: ' || coalesce((select s.titulo from sorteo_ganadores g join sorteos s on s.id = g.sorteo_id where g.id = v_reserva.sorteo_ganador_id), '')
       where id = (select id from visitas where cobro_id = v_cobro_id and cliente_id is not distinct from v_cliente_id order by created_at desc limit 1);
      update sorteo_ganadores set estado = 'Canjeado', canjeado_at = now() where id = v_reserva.sorteo_ganador_id;
    end if;$x$);
  if n = d then raise exception 'No se encontró dónde enganchar el premio en registrar_cobro_conjunto'; end if;
  execute n;
end $$;
