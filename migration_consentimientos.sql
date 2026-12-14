-- Registro de aceptación de términos, privacidad y promociones.
--
-- Cada formulario público (reserva, Club VIP, gift card, registro de negocio,
-- solicitud de plan) guarda acá quién aceptó, cuándo, desde qué formulario,
-- qué versión de los textos vio y si aceptó recibir promociones.
--
-- La tabla no tiene políticas: el navegador no la puede leer ni escribir.
-- Solo se escribe a través de registrar_consentimiento() (security definer),
-- que además toma la IP y el navegador desde los encabezados de la petición.

create table if not exists public.consentimientos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  formulario text not null check (formulario in ('reserva','club','gift_card','registro_negocio','solicitud_plan')),
  barberia_id uuid references public.barberias(id) on delete set null,
  referencia_id uuid,
  nombre text,
  correo text,
  telefono text,
  acepta_terminos boolean not null,
  acepta_promociones boolean not null default false,
  version_textos text not null,
  ip text,
  navegador text
);

create index if not exists consentimientos_correo_idx on public.consentimientos (lower(correo));
create index if not exists consentimientos_barberia_idx on public.consentimientos (barberia_id, created_at desc);

alter table public.consentimientos enable row level security;
revoke all on public.consentimientos from anon, authenticated;

create or replace function public.registrar_consentimiento(
  p_formulario text,
  p_barberia_id uuid,
  p_referencia_id uuid,
  p_nombre text,
  p_correo text,
  p_telefono text,
  p_acepta_promociones boolean,
  p_version text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h json;
  v_ip text;
  v_correo text := lower(left(trim(coalesce(p_correo,'')), 120));
begin
  if p_formulario not in ('reserva','club','gift_card','registro_negocio','solicitud_plan') then
    raise exception 'formulario no válido';
  end if;
  begin
    h := current_setting('request.headers', true)::json;
  exception when others then
    h := null;
  end;
  v_ip := split_part(coalesce(h->>'x-forwarded-for', h->>'cf-connecting-ip', h->>'x-real-ip', ''), ',', 1);

  -- Tope anti-abuso: 30 registros por IP por hora.
  if v_ip <> '' and (
    select count(*) from consentimientos
    where ip = v_ip and created_at > now() - interval '1 hour'
  ) >= 30 then
    return;
  end if;

  insert into consentimientos (formulario, barberia_id, referencia_id, nombre, correo, telefono,
    acepta_terminos, acepta_promociones, version_textos, ip, navegador)
  values (
    p_formulario,
    case when exists (select 1 from barberias where id = p_barberia_id) then p_barberia_id end,
    p_referencia_id,
    nullif(left(trim(coalesce(p_nombre,'')), 120), ''),
    nullif(v_correo, ''),
    nullif(left(trim(coalesce(p_telefono,'')), 20), ''),
    true,
    coalesce(p_acepta_promociones, false),
    left(coalesce(p_version, ''), 20),
    nullif(v_ip, ''),
    left(coalesce(h->>'user-agent', ''), 300)
  );
end;
$$;

revoke all on function public.registrar_consentimiento(text,uuid,uuid,text,text,text,boolean,text) from public;
grant execute on function public.registrar_consentimiento(text,uuid,uuid,text,text,text,boolean,text) to anon, authenticated;
