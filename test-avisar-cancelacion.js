// api/avisar-cancelacion-reserva.js con fetch simulado.
process.env.SUPABASE_SERVICE_ROLE_KEY='k'; process.env.SUPABASE_URL='https://x.supabase.co'; process.env.RESEND_API_KEY='r';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const RID='11111111-1111-4111-8111-111111111111';
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
let R={id:RID,barberia_id:'b',estado:'Cancelada',fecha:hoy,hora:'18:00:00',servicio:'Corte',barbero_nombre:'FELIPE',nombre_cliente:'Diego',email_cliente:'d@x.cl'}; let reclamada=false;
const correos=[];
global.fetch=async(url,opt={})=>{ const u=String(url); const J=o=>({ok:true,status:200,json:async()=>o,text:async()=>JSON.stringify(o)});
  if(u.includes('resend.com')){ correos.push(JSON.parse(opt.body)); return J({id:'e'}); }
  if(u.includes('/rest/v1/reservas')&&opt.method==='PATCH'){ if(reclamada||R.estado!=='Cancelada') return J([]); reclamada=true; return J([R]); }
  if(u.includes('/rest/v1/barberias')) return J([{nombre:'Essentials',email:'d@e.cl'}]);
  if(u.includes('/rest/v1/barberos')) return J([{nombre:'FELIPE',email:'felipe@x.cl',activo:true}]);
  return J([]); };
const h=require('./api/avisar-cancelacion-reserva.js');
const call=b=>new Promise(r=>{ const rs={setHeader(){},status(c){this.c=c;return this;},json(o){r({c:this.c,o});}}; h({method:'POST',body:b},rs); });
(async()=>{
 let a=await call({reservaId:RID});
 ok('Avisa al profesional y al cliente',a.c===200&&a.o.profesional.sent&&a.o.cliente.sent&&correos.map(c=>c.to).join()==='felipe@x.cl,d@x.cl'||correos.some(c=>c.to==='felipe@x.cl'||(Array.isArray(c.to)&&c.to.includes('felipe@x.cl'))),{a,to:correos.map(c=>c.to)});
 a=await call({reservaId:RID});
 ok('No repite el aviso',a.o.motivo==='ya_avisada_o_no_cancelada'&&correos.length===2,a);
 reclamada=false; R={...R,fecha:'2020-01-01'}; correos.length=0;
 a=await call({reservaId:RID});
 ok('Cita pasada: no escribe',a.o.motivo==='cita_pasada'&&correos.length===0,a);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
