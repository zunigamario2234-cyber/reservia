-- Local en vivo (vista 3D de la Agenda): cuántos sillones tiene el local y qué
-- profesional usa cada uno. Mientras esta columna no exista, el panel guarda el
-- plano en el equipo (localStorage) y funciona igual.
alter table public.barberias add column if not exists plano_local jsonb;
comment on column public.barberias.plano_local is '{"sillones":3,"asignados":["Mario","Felipe",null]} — vista Local en vivo';
