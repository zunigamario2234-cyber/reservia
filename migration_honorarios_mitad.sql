-- =============================================================================
-- HONORARIOS "MITAD Y MITAD DEL PRECIO COMPLETO"
--
-- Antes: con boleta de honorarios la comisión se calculaba sobre el NETO.
-- Ahora: sobre el PRECIO COMPLETO (modo_comision = 'total'). El profesional
-- boletea su parte SIN IVA y el local paga IVA solo de la suya, así que con 50%
-- los dos quedan casi igual después de impuestos.
--
-- En la visita se congela:
--   · iva_monto: IVA SOLO de la parte del local (valor − comisión).
--   · la retención solo para quien emite boleta de honorarios. Si el negocio ya
--     marcó a sus profesionales en Boletas (boletas_tipo_dte = 0), un
--     profesional sin honorarios (p. ej. aún sin inicio de actividades) no
--     lleva retención. Si nadie está marcado, se aplica a todos (como antes).
-- El profesional se reconoce por barbero_nombre (visitas.barbero_id casi
-- nunca viene).
-- ⚠ SIN begin;/commit; A PROPÓSITO.
-- =============================================================================
create or replace function public.visitas_honorarios()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
declare
  b barberias%rowtype;
  v_tasa numeric;
  v_total numeric;
  v_prof numeric;
  v_marcados boolean;
  v_emite boolean;
begin
  if tg_op = 'UPDATE'
     and new.comision_monto is not distinct from old.comision_monto
     and new.valor is not distinct from old.valor
     and new.fecha is not distinct from old.fecha then
    return new;
  end if;
  if new.comision_monto is null then return new; end if;
  select * into b from barberias where id = new.barberia_id;
  if not found or not b.usa_honorarios then return new; end if;

  select exists (select 1 from barberos x where x.barberia_id = new.barberia_id and x.boletas_tipo_dte = 0) into v_marcados;
  if v_marcados then
    select exists (select 1 from barberos x where x.barberia_id = new.barberia_id and x.boletas_tipo_dte = 0
                     and lower(btrim(x.nombre)) = lower(btrim(coalesce(new.barbero_nombre, '')))) into v_emite;
  else
    v_emite := true;
  end if;

  if not v_emite then
    new.iva_monto             := round(coalesce(new.valor, 0) * coalesce(b.iva_pct, 19) / (100 + coalesce(b.iva_pct, 19)));
    new.retencion_pct         := 0;
    new.retencion_total       := 0;
    new.retencion_profesional := 0;
    new.retencion_negocio     := 0;
    new.liquido_profesional   := new.comision_monto;
    return new;
  end if;

  v_tasa  := tasa_retencion_honorarios(new.fecha);
  v_total := round(new.comision_monto * coalesce(v_tasa, 0) / 100);
  v_prof  := case when b.honorarios_retencion_paga = 'dividido'
                  then round(v_total * b.honorarios_pct_profesional / 100)
                  else v_total end;
  new.iva_monto              := round(greatest(coalesce(new.valor, 0) - new.comision_monto, 0) * coalesce(b.iva_pct, 19) / (100 + coalesce(b.iva_pct, 19)));
  new.retencion_pct          := v_tasa;
  new.retencion_total        := v_total;
  new.retencion_profesional  := v_prof;
  new.retencion_negocio      := v_total - v_prof;
  new.liquido_profesional    := new.comision_monto - v_prof;
  return new;
end;
$function$;
