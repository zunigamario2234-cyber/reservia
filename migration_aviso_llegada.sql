-- Aviso "¿Llegó?" al celular del profesional (aplicada 2026-12-11).
alter table public.reservas add column if not exists aviso_llegada_at timestamptz;
alter table public.reservas add column if not exists llegada_token uuid default gen_random_uuid();
create extension if not exists pg_cron;
-- Cada 2 minutos la edge function push-reserva (evento 'llegadas') busca las
-- citas de hoy cuya hora llegó y le pregunta al profesional si el cliente llegó.
select cron.schedule('aviso-llegada', '*/2 * * * *', $$
  select net.http_post(
    url := 'https://dqoqykngmtxtvbokxbzp.supabase.co/functions/v1/push-reserva',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"evento":"llegadas"}'::jsonb);
$$);
