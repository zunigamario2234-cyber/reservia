-- Atenciones (visitas) en vivo: el panel escucha INSERT/UPDATE/DELETE para que
-- la agenda y la caja se pongan al día solas cuando otro equipo cobra o edita.
-- Realtime respeta el RLS de visitas.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='visitas') then
    alter publication supabase_realtime add table public.visitas;
  end if;
end $$;
