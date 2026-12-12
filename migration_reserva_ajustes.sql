-- Ajustes por reserva (aplicada 2026-12-12): duración y valor propios, y
-- agendar encima de otra hora a propósito (permitir_tope). Las que se agendaron
-- encima no bloquean a las demás; la vista de disponibilidad usa la duración
-- propia, así la reserva online ve el tiempo real ocupado.
alter table public.reservas add column if not exists duracion_min int check (duracion_min between 5 and 600);
alter table public.reservas add column if not exists precio numeric check (precio >= 0);
alter table public.reservas add column if not exists permitir_tope boolean not null default false;
-- Ver en Supabase: reservas_disponibilidad (coalesce(r.duracion_min, servicio, 30), permitir_tope)
-- y trg_reserva_sin_choque (sale si new.permitir_tope; ignora filas con permitir_tope).
