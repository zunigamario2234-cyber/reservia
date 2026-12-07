// Correo de confirmación con forma de recordatorio: calendario, cómo llegar y Club.
process.env.RESEND_API_KEY='x'; process.env.SUPABASE_SERVICE_ROLE_KEY='x';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const enviados=[];
global.fetch=async(url,opt={})=>{
  const u=String(url); const j=o=>({ok:true,status:200,json:async()=>o,text:async()=>JSON.stringify(o)});
  if(/api\.resend\.com/.test(u)){ enviados.push(JSON.parse(opt.body)); return j({id:'e1'}); }
  if(/\/reservas\?/.test(u)) return j([{id:'r1',barberia_id:'b1',fecha:'2026-12-08',hora:'15:00:00',servicio:'Corte Essentials',barbero_nombre:'MARIO',nombre_cliente:'Jaime Cuevas',email_cliente:'jaime@x.cl',whatsapp_norm:'56912345678',estado:'Confirmada',fuente:'Web'}]);
  if(/\/barberias\?/.test(u)) return j([{id:'b1',nombre:'Essentials Studio',email:'dueno@x.cl',direccion:'Av. Siempre Viva 123, Talagante',whatsapp:'+56 9 8765 4321'}]);
  if(/\/servicios\?/.test(u)) return j([{nombre:'Corte Essentials',duracion_min:60}]);
  if(/\/clientes\?/.test(u)) return j([{id:'c9'}]);
  if(/\/barberos\?/.test(u)) return j([{nombre:'Mario',email:'mario@x.cl',activo:true}]);
  return j([]);
};
const handler=require('./api/enviar-confirmacion.js');
(async()=>{
  const out={}; const r={setHeader(){},status(c){out.c=c;return this;},json(o){out.o=o;}};
  await handler({method:'POST',body:{reservaId:'r1'}},r);
  const m=enviados.find(e=>e.to[0]==='jaime@x.cl');
  ok('se envía al cliente',out.o&&out.o.cliente&&out.o.cliente.sent,out);
  ok('asunto con día y hora',m&&/Martes 8 de diciembre a las 15:00/.test(m.subject),m&&m.subject);
  ok('día y hora en grande, servicio y profesional',m&&/15:00/.test(m.html)&&/Corte Essentials · con Mario/.test(m.html),'');
  ok('dirección y Cómo llegar',m&&/Av\. Siempre Viva 123/.test(m.html)&&/google\.com\/maps\/search/.test(m.html)&&/Cómo llegar/.test(m.html));
  ok('agregar al calendario (Google) con hora de Chile y duración del servicio',m&&/calendar\.google\.com/.test(m.html)&&/20261208T150000%2F20261208T160000/.test(m.html)&&/America%2FSantiago/.test(m.html));
  const ics=m&&m.attachments&&Buffer.from(m.attachments[0].content,'base64').toString();
  ok('adjunta el .ics con alarma 2 horas antes',ics&&/DTSTART;TZID=America\/Santiago:20261208T150000/.test(ics)&&/TRIGGER:-PT2H/.test(ics),ics);
  ok('botón Cambiar mi hora va a su Club',m&&/club\.html\?id=b1&amp;cliente=c9/.test(m.html)&&/Cambiar mi hora/.test(m.html));
  // sin ficha de Club: ofrece WhatsApp
  enviados.length=0; const f0=global.fetch; global.fetch=async(u,o)=>/\/clientes\?/.test(String(u))?{ok:true,status:200,json:async()=>[],text:async()=>'[]'}:f0(u,o);
  await handler({method:'POST',body:{reservaId:'r1'}},r);
  const m2=enviados.find(e=>e.to[0]==='jaime@x.cl');
  ok('sin Club, ofrece escribir por WhatsApp al negocio',m2&&/wa\.me\/56987654321/.test(m2.html)&&!/Cambiar mi hora/.test(m2.html));
  console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
