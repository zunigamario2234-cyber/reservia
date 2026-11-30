-- Liberar un día u horario puntual dentro de un bloqueo (sin borrar el bloqueo).
-- Ej.: Mario tiene bloqueados todos los lunes, pero el lunes 8 viene a trabajar:
-- se agrega {fecha:'2026-12-08'} y ese lunes queda disponible; los demás siguen
-- bloqueados. Con {fecha, desde, hasta} solo se libera ese tramo.
-- Lo leen reservar.html, club.html, mi-agenda.html y app.html (función
-- tramosBloqueo, idéntica en los cuatro).
alter table public.bloqueos_profesional add column if not exists liberaciones jsonb not null default '[]'::jsonb;
alter table public.bloqueos_profesional drop constraint if exists bloqueos_liberaciones_chk;
alter table public.bloqueos_profesional add constraint bloqueos_liberaciones_chk check (jsonb_typeof(liberaciones) = 'array' and jsonb_array_length(liberaciones) <= 200);
