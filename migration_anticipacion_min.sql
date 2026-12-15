-- Anticipación mínima para reservar por el link público, elegida por cada negocio
-- en Config → Horario. Antes era 30 minutos fijos en reservar.html y club.html.
-- La lista del CHECK tiene que coincidir con las opciones de #cfg-anticipacion.
alter table public.barberias add column if not exists anticipacion_min integer not null default 30;
alter table public.barberias drop constraint if exists barberias_anticipacion_min_chk;
alter table public.barberias add constraint barberias_anticipacion_min_chk check (anticipacion_min in (0,15,30,60,120,180,240,720,1440));
