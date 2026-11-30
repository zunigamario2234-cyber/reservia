# Boletas electrónicas automáticas

Al registrar un cobro (panel o Mi Agenda), Reservia pide las boletas a un
**proveedor intercambiable** y se las manda al cliente por correo. El cobro
nunca espera: si el proveedor o el SII fallan, la boleta queda pendiente y se
reintenta sola.

| Pieza | Archivo |
|---|---|
| Tabla y configuración | `migration_boletas.sql` |
| Endpoint (emitir, reintentar, cron, webhook) | `api/boletas.js` |
| Reparto de un cobro en boletas | `api/_lib/boletas/reparto.js` |
| Proveedores (simulado, Emisso, Boleteados) | `api/_lib/boletas/proveedores.js` |
| Pantalla de configuración y lista | `app.html` → Impuestos → «Boletas electrónicas automáticas» |
| Pruebas | `node test-boletas.js` |

## Proveedores

| Valor | Qué hace |
|---|---|
| `ninguno` | No emite (default). |
| `simulado` | No toca el SII. Folios `SIM-…`. Para probar el flujo completo. |
| `emisso` | Emisso Connect, por E-Boleta del SII. **No tiene modo de prueba: cada boleta es real.** |
| `boleteados` | Plataforma propia Boleteados (cuando esté lista). |
| `manual` | **Modo asistido.** Reservia calcula cada boleta y la deja «por emitir»: se emite en el SII y se anota el folio (panel: ventana al cobrar e Impuestos; Mi Agenda: «Tus boletas de honorarios»). |
| `sii` | **SII directo.** El robot de Reservia emite en el sitio del SII: boleta del local en E-Boleta (usuario autorizado del local) y boleta de honorarios de cada profesional (su RUT y clave). Con el robot apagado se comporta como `manual`. |

## SII directo y modo asistido

**Estado (30-11-2026):** Essentials en `sii`. Honorarios automáticos ENCENDIDOS
(`SII_ROBOT_HONORARIOS=1`; probado en el SII real: folio 799 emitido y anulado,
y "Probar conexión" correcta desde Vercel). Boleta del local (E-Boleta): mapeada y
probada (boleta 5.002 emitida y anulada con NC N° 1); se activa con
`SII_ROBOT_EBOLETA=1` después de "Probar conexión con E-Boleta" en Impuestos.
Las anulaciones (nota de crédito) siguen a mano: el SII pide captcha.
Honorarios "por usuario autorizado": falta mapear la pantalla de elegir a nombre
de quién (aparece cuando un profesional autoriza).

- **Honorarios:** en Impuestos, al profesional se le pone su RUT y el tipo «Honorarios, sin IVA» (`boletas_tipo_dte = 0`). Su boleta es su comisión tal cual; la del local lleva el resto y los productos, con IVA solo sobre eso.
- **Claves del SII:** se guardan cifradas (AES-256-GCM) en `sii_credenciales` con la llave `BOLETAS_BOVEDA_KEY` (solo en Vercel). El navegador nunca las lee: solo ve si hay clave y el RUT enmascarado (`boletas_credenciales_estado()`). La del local la guarda el dueño; la de cada profesional, él en Mi Agenda o el dueño en Impuestos.
- **Interruptores del robot** (Vercel): `SII_ROBOT_EBOLETA=1` (local) y `SII_ROBOT_HONORARIOS=1` (honorarios). Además, los pasos de cada pantalla (`PASOS` en `api/_lib/boletas/sii.js`) deben estar completos; sin eso, aunque el interruptor esté prendido, la boleta queda «por emitir».
- **Nunca dos veces:** el SII no tiene llave de idempotencia. Si el robot falla antes de presionar «Emitir», se reintenta solo; si falla después sin leer el folio, queda «por emitir» con el aviso de revisarla en el SII antes de emitirla a mano. Una boleta en duda nunca se reemite sola.
- **Anotar folio:** dueño y recepción, cualquier boleta del negocio; el profesional, solo las suyas. Una emitida no se puede volver a anotar. El correo al cliente sale cuando todas las boletas del cobro están emitidas.
- Base: correr `migration_boletas.sql` y después `migration_boletas_sii.sql`.

Cambiar de proveedor es cambiar el select en Impuestos. Las boletas ya pedidas
terminan con el proveedor con que se pidieron.

## Una o dos boletas (lo define el contador)

- **Una:** el local emite por el total del cobro.
- **Dos:** cada profesional con «Id en el proveedor» emite su parte; el local
  emite el resto y los productos. Un profesional sin id no emite: su parte va
  en la boleta del local.
- La parte del profesional sale de su comisión congelada en la visita (llevada
  a bruto si la comisión es sobre el neto). La propina no va en ninguna boleta.

## Garantías

- **Nunca dos veces la misma boleta:** llave única por cobro + emisor + tipo,
  fila tomada con un PATCH condicional antes de llamar al proveedor, y
  `Idempotency-Key` fija por boleta.
- **Reintentos:** 1, 5, 15, 60, 180 y 720 minutos. Se disparan al abrir
  Impuestos (cada 5 min) y, si se activa, con pg_cron cada 5 minutos (ver el
  final de `migration_boletas.sql`).
- **Correo:** uno por cobro, cuando todas sus boletas terminaron.

## Activar

1. Correr `migration_boletas.sql` completo en el SQL Editor de Supabase y la
   verificación del final. Después regenerar `esquema_actual.sql`.
2. Variables de entorno en Vercel, solo las del proveedor que se use:

| Variable | Para |
|---|---|
| `EMISSO_API_KEY` | Emisso (`connect_sk_…`) |
| `BOLETEADOS_URL`, `BOLETEADOS_API_KEY`, `BOLETEADOS_WEBHOOK_SECRET` | Boleteados |
| `BOLETAS_CRON_SECRET` | Reintentos con pg_cron (opcional) |
| `BOLETAS_BOVEDA_KEY` | SII directo: llave de la bóveda de claves (texto largo al azar; si se cambia, hay que volver a guardar las claves) |
| `SII_ROBOT_EBOLETA`, `SII_ROBOT_HONORARIOS` | SII directo: `1` para activar cada robot |

3. En Impuestos: elegir proveedor, una o dos boletas, tipo (39/41), el id del
   local y, si son dos, el id de cada profesional.
4. Probar primero con **Modo prueba** y un cobro de ejemplo.

## Contrato con Boleteados (webhook)

`POST /api/boletas` con `{"accion":"webhook","id","estado","folio","pdf_url"}` y
la cabecera `X-Boleteados-Firma: t=<unix>,v1=<hex>`, donde
`v1 = HMAC-SHA256(BOLETEADOS_WEBHOOK_SECRET, "<t>.<id>.<estado>.<folio>")`.
Se rechaza si `t` tiene más de 5 minutos.
