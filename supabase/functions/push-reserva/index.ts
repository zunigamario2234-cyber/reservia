import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

// Avisos push de reservas. La llaman triggers de la base:
//   · evento ausente  → reserva NUEVA (al dueño y al profesional de la cita)
//   · "abono"         → abono por confirmar (al dueño)
//   · "cancelada"     → reserva cancelada (al dueño y al profesional)
//   · "llegadas"      → lo llama pg_cron cada 2 min: a la hora de cada cita
//                       pregunta al profesional "¿Llegó Juan?" con botones
//                       Llegó / No llegó (una sola vez: aviso_llegada_at)
//   · "marcar"        → respuesta a ese aviso: con el llegada_token de la
//                       reserva marca "En curso" o "No asistió", nada más
//   · "modificada"    → cambió día, hora, servicio o profesional (al
//                       profesional nuevo y al anterior; al dueño si el cambio
//                       no lo hizo él desde el panel)
// No confía en nada del request: solo recibe el id y el evento, relee la
// reserva y reclama el aviso una sola vez (push_enviado_at, push_cancelada_at,
// reserva_cambios.push_at), así que repetir la llamada no manda nada de nuevo.
//
// Suscripciones: barbero_id null = equipo del dueño/recepción (panel);
// barbero_id con valor = celular de ese profesional (Mi Agenda).

const norm = (t: unknown) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
function cuando(fecha: unknown, hora: unknown) {
  const f = String(fecha ?? ""), h = String(hora ?? "").slice(0, 5);
  const d = new Date(f + "T12:00:00Z");
  if (isNaN(d.getTime())) return `${f} ${h}`.trim();
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1} ${h}`.trim();
}

// Hora para un familiar: "Tomás (hijo de Luis)".
function quien(r: any) {
  const t = String(r?.nombre_cliente ?? "").trim();
  if (!r?.para_nombre) return t || "Un cliente";
  return `${r.para_nombre} (${String(r.para_parentesco || "familia").toLowerCase()}${t ? " de " + t.split(/\s+/)[0] : ""})`;
}

Deno.serve(async (req) => {
  // La respuesta "marcar" llega desde el celular (service worker de Mi Agenda).
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" } });
  try {
    const cuerpo = await req.json();
    const { reserva_id, evento } = cuerpo;
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const cors = { "access-control-allow-origin": "*", "content-type": "application/json" };

    // Respuesta desde la notificación: solo esa reserva, solo con su token.
    if (evento === "marcar") {
      const llego = cuerpo.llego === true;
      if (!/^[0-9a-f-]{36}$/i.test(String(reserva_id)) || !/^[0-9a-f-]{36}$/i.test(String(cuerpo.token))) return new Response('{"ok":false}', { status: 400, headers: cors });
      const { data } = await sb.from("reservas").update({ estado: llego ? "En curso" : "No asistió" })
        .eq("id", reserva_id).eq("llegada_token", cuerpo.token).eq("procesado", false)
        .not("estado", "in", '("Cancelada","Atendida")').select("id,nombre_cliente,estado").maybeSingle();
      return new Response(JSON.stringify({ ok: !!data, estado: data?.estado, nombre: data?.nombre_cliente }), { status: data ? 200 : 409, headers: cors });
    }
    if (evento === "llegadas") return await avisarLlegadas(sb);

    if (!reserva_id || typeof reserva_id !== "string") return new Response("bad", { status: 400 });
    const cols = "id,barberia_id,nombre_cliente,para_nombre,para_parentesco,servicio,fecha,hora,fuente,barbero_nombre,estado,abono_estado,abono_monto,abono_comprobante";

    // Cada mensaje: a quién (dueño y/o profesionales por nombre) y qué dice.
    type Msg = { dueno: boolean; barberos: string[]; title: string; body: string; tag: string };
    const msgs: Msg[] = [];
    let r: any = null;

    if (evento === "abono") {
      const { data } = await sb.from("reservas").select(cols).eq("id", reserva_id).maybeSingle();
      if (!data || data.abono_estado !== "Por confirmar") return new Response("nada que avisar", { status: 200 });
      r = data;
      msgs.push({ dueno: true, barberos: [], title: "Abono por confirmar",
        body: `${r.nombre_cliente || "Un cliente"} transfirió $${Number(r.abono_monto || 0).toLocaleString("es-CL")}${r.abono_comprobante ? " (con comprobante)" : ""}\n${cuando(r.fecha, r.hora)}${r.servicio ? " · " + r.servicio : ""}`,
        tag: "abono-" + r.id });
    } else if (evento === "cancelada") {
      const { data } = await sb.from("reservas").update({ push_cancelada_at: new Date().toISOString() })
        .eq("id", reserva_id).eq("estado", "Cancelada").is("push_cancelada_at", null).select(cols).maybeSingle();
      if (!data) return new Response("ya avisada o no cancelada", { status: 200 });
      r = data;
      msgs.push({ dueno: true, barberos: r.barbero_nombre ? [r.barbero_nombre] : [], title: "Reserva cancelada",
        body: `${quien(r)}${r.servicio ? " · " + r.servicio : ""}\n${cuando(r.fecha, r.hora)}${r.barbero_nombre ? " · " + r.barbero_nombre : ""}`,
        tag: "cancelada-" + r.id });
    } else if (evento === "modificada") {
      const { data: pend } = await sb.from("reserva_cambios").select("id")
        .eq("reserva_id", reserva_id).is("push_at", null).order("created_at", { ascending: false }).limit(1);
      if (!pend?.length) return new Response("sin cambio pendiente", { status: 200 });
      const { data: cambio } = await sb.from("reserva_cambios").update({ push_at: new Date().toISOString() })
        .eq("id", pend[0].id).is("push_at", null).select("anterior,nuevo,origen").maybeSingle();
      if (!cambio) return new Response("ya avisado", { status: 200 });
      const { data } = await sb.from("reservas").select(cols).eq("id", reserva_id).maybeSingle();
      if (!data) return new Response("inexistente", { status: 200 });
      r = data;
      const a: any = cambio.anterior || {}, n: any = cambio.nuevo || {};
      const porProfesional = cambio.origen === "mi_agenda";
      const cambioProfesional = norm(a.barbero) !== norm(n.barbero);
      const detalle = `${cuando(a.fecha, a.hora)} → ${cuando(n.fecha, n.hora)}${n.servicio && n.servicio !== a.servicio ? " · " + n.servicio : ""}`;
      if (!porProfesional && n.barbero) {
        msgs.push({ dueno: false, barberos: [n.barbero], title: cambioProfesional ? "Te asignaron una cita" : "Cita modificada",
          body: `${quien(r)}\n${cambioProfesional ? cuando(n.fecha, n.hora) + (n.servicio ? " · " + n.servicio : "") : detalle}`,
          tag: "modificada-" + r.id });
      }
      if (!porProfesional && cambioProfesional && a.barbero) {
        msgs.push({ dueno: false, barberos: [a.barbero], title: "Una cita ya no es tuya",
          body: `${quien(r)} · ${cuando(a.fecha, a.hora)}\nAhora la atiende ${n.barbero || "otro profesional"}`,
          tag: "modificada-ant-" + r.id });
      }
      if (cambio.origen === "club" || porProfesional) {
        msgs.push({ dueno: true, barberos: [], title: cambio.origen === "club" ? "El cliente cambió su reserva" : "Cita modificada en Mi Agenda",
          body: `${quien(r)}${n.barbero ? " · " + n.barbero : ""}\n${detalle}`, tag: "modificada-d-" + r.id });
      }
    } else {
      // Reserva nueva. Con abono aún sin transferir no se avisa (la hora solo está retenida).
      const { data: previa } = await sb.from("reservas").select("estado,abono_estado").eq("id", reserva_id).maybeSingle();
      if (previa?.estado === "Pendiente de abono" && previa?.abono_estado === "Pendiente") {
        return new Response("espera abono", { status: 200 });
      }
      const { data } = await sb.from("reservas").update({ push_enviado_at: new Date().toISOString() })
        .eq("id", reserva_id).is("push_enviado_at", null).select(cols).maybeSingle();
      if (!data) return new Response("ya avisada o inexistente", { status: 200 });
      r = data;
      msgs.push({ dueno: true, barberos: r.barbero_nombre ? [r.barbero_nombre] : [], title: "Nueva reserva",
        body: `${quien(r)}${r.servicio ? " · " + r.servicio : ""}\n${cuando(r.fecha, r.hora)}${r.fuente ? " · " + r.fuente : ""}`,
        tag: "reserva-" + r.id });
    }
    if (!msgs.length) return new Response("nada que avisar", { status: 200 });

    const { data: cfg } = await sb.from("push_config").select("clave,valor");
    const pub = cfg?.find((c) => c.clave === "vapid_public")?.valor;
    const priv = cfg?.find((c) => c.clave === "vapid_private")?.valor;
    if (!pub || !priv) return new Response("sin claves", { status: 500 });
    webpush.setVapidDetails("mailto:soporte@mireservia.cl", pub, priv);

    // Marca del negocio: el aviso sale con su nombre, su logo y su portada, para
    // que quien trabaja en más de un local sepa al tiro dónde lo agendaron.
    const { data: neg } = await sb.from("barberias").select("nombre,logo_url,foto_portada,funciones_off").eq("id", r.barberia_id).maybeSingle();
    // Botón maestro "Avisos al celular" apagado para este negocio.
    if (Array.isArray(neg?.funciones_off) && neg.funciones_off.includes("push")) return new Response("avisos apagados", { status: 200 });
    const http = (u: unknown) => (typeof u === "string" && /^https:\/\//.test(u) ? u : undefined);
    const marca = { negocio: neg?.nombre || "", icon: http(neg?.logo_url), image: http(neg?.foto_portada) };

    const { data: subs } = await sb.from("push_suscripciones")
      .select("id,endpoint,p256dh,auth,barbero_id").eq("barberia_id", r.barberia_id);
    if (!subs?.length) return new Response("sin suscripciones", { status: 200 });
    const { data: barberos } = await sb.from("barberos").select("id,nombre,activo").eq("barberia_id", r.barberia_id);
    const idsDe = (nombres: string[]) => new Set((barberos || []).filter((b: any) => b.activo !== false && nombres.some((n) => norm(n) === norm(b.nombre))).map((b: any) => b.id));

    let enviados = 0;
    const borrar = new Set<string>();
    for (const m of msgs) {
      const ids = idsDe(m.barberos);
      const destino = subs.filter((s: any) => (m.dueno && !s.barbero_id) || (s.barbero_id && ids.has(s.barbero_id)));
      await Promise.all(destino.map(async (s: any) => {
        const payload = JSON.stringify({
          title: marca.negocio ? `${marca.negocio} · ${m.title}` : m.title, body: m.body, tag: m.tag,
          url: s.barbero_id ? "/mi-agenda.html" : "/app.html", icon: marca.icon,
          // La portada solo en lo que conviene mirar grande: reservas nuevas.
          image: m.title === "Nueva reserva" ? marca.image : undefined,
        });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: "high" });
          enviados++;
        } catch (e: any) {
          // 404/410: el equipo ya no existe o revocó el permiso -> se limpia.
          if (e?.statusCode === 404 || e?.statusCode === 410) borrar.add(s.id);
          else console.error("push fallo", e?.statusCode, e?.body);
        }
      }));
    }
    if (borrar.size) await sb.from("push_suscripciones").delete().in("id", [...borrar]);
    return new Response(JSON.stringify({ enviados }), { status: 200 });
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 });
  }
});

// ── "¿Llegó?" a la hora de la cita ──────────────────────────────────────────
// Pensado para barberías sin recepción: el profesional confirma desde el
// celular y el Local en vivo del panel queda al día. Solo citas de hoy cuya
// hora ya llegó (hasta 20 min después), que nadie marcó todavía.
function ahoraChile() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00`;
async function avisarLlegadas(sb: any) {
  const a = ahoraChile();
  if (a.min < 20) return new Response("madrugada", { status: 200 });
  const { data: citas } = await sb.from("reservas")
    .select("id,barberia_id,nombre_cliente,para_nombre,para_parentesco,servicio,hora,barbero_nombre,llegada_token")
    .eq("fecha", a.fecha).eq("procesado", false).is("aviso_llegada_at", null)
    .in("estado", ["Pendiente", "Confirmada"])
    .lte("hora", hhmm(a.min)).gte("hora", hhmm(a.min - 20)).limit(200);
  if (!citas?.length) return new Response(JSON.stringify({ enviados: 0 }), { status: 200 });

  const { data: cfg } = await sb.from("push_config").select("clave,valor");
  const pub = cfg?.find((c: any) => c.clave === "vapid_public")?.valor;
  const priv = cfg?.find((c: any) => c.clave === "vapid_private")?.valor;
  if (!pub || !priv) return new Response("sin claves", { status: 500 });
  webpush.setVapidDetails("mailto:soporte@mireservia.cl", pub, priv);

  let enviados = 0;
  const negocios = new Map<string, any>();
  for (const r of citas) {
    if (!r.barbero_nombre || !r.llegada_token) continue;
    // Se reclama primero: aunque el cron se cruce, sale un solo aviso.
    const { data: tomada } = await sb.from("reservas").update({ aviso_llegada_at: new Date().toISOString() })
      .eq("id", r.id).is("aviso_llegada_at", null).select("id").maybeSingle();
    if (!tomada) continue;
    if (!negocios.has(r.barberia_id)) {
      const { data: neg } = await sb.from("barberias").select("nombre,logo_url,funciones_off").eq("id", r.barberia_id).maybeSingle();
      const { data: subs } = await sb.from("push_suscripciones").select("id,endpoint,p256dh,auth,barbero_id").eq("barberia_id", r.barberia_id).not("barbero_id", "is", null);
      const { data: barberos } = await sb.from("barberos").select("id,nombre,activo").eq("barberia_id", r.barberia_id);
      negocios.set(r.barberia_id, { neg, subs: subs || [], barberos: barberos || [] });
    }
    const { neg, subs, barberos } = negocios.get(r.barberia_id);
    if (Array.isArray(neg?.funciones_off) && neg.funciones_off.includes("push")) continue;
    const ids = new Set(barberos.filter((b: any) => b.activo !== false && norm(b.nombre) === norm(r.barbero_nombre)).map((b: any) => b.id));
    const destino = subs.filter((s: any) => ids.has(s.barbero_id));
    const nombre = quien(r);
    const payload = JSON.stringify({
      title: `${neg?.nombre ? neg.nombre + " · " : ""}¿Llegó ${nombre.split(/\s+/)[0]}?`,
      body: `Cita de las ${String(r.hora).slice(0, 5)}${r.servicio ? " · " + r.servicio : ""}\nToca Llegó o No llegó`,
      tag: "llegada-" + r.id, tipo: "llegada", reserva_id: r.id, token: r.llegada_token, cliente: nombre,
      url: `/mi-agenda.html?llegada=${r.id}&t=${r.llegada_token}`,
      icon: typeof neg?.logo_url === "string" && /^https:\/\//.test(neg.logo_url) ? neg.logo_url : undefined,
    });
    await Promise.all(destino.map(async (s: any) => {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 1200, urgency: "high" }); enviados++; }
      catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await sb.from("push_suscripciones").delete().eq("id", s.id); }
    }));
  }
  return new Response(JSON.stringify({ enviados }), { status: 200 });
}
