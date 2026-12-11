// api/gift-card.js con fetch simulado: aviso al dueño y envío al cliente.
process.env.SUPABASE_SERVICE_ROLE_KEY='k'; process.env.SUPABASE_URL='https://x.supabase.co';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const GID='11111111-1111-4111-8111-111111111111', TOK='22222222-2222-4222-8222-222222222222', BID='33333333-3333-4333-8333-333333333333';
let G={id:GID,barberia_id:BID,codigo:'GC-AAAA-BBBB',servicio:'Corte',valor:15000,estado:'Por confirmar',para_nombre:'Diego',de_nombre:'Camila',mensaje:'Feliz <b>Navidad</b>',vence:'2027-06-01',token:TOK,diseno:'navidad',comprador_correo:'c@x.cl',para_correo:'d@x.cl'};
const correos=[], patches=[];
global.fetch=async(url,opt={})=>{
  const u=String(url); const J=o=>({ok:true,status:200,json:async()=>o,text:async()=>JSON.stringify(o)});
  if(u.includes('resend.com')){ correos.push(JSON.parse(opt.body)); return J({id:'e1'}); }
  if(u.includes('/auth/v1/user')) return opt.headers.Authorization==='Bearer bueno'?J({id:'44444444-4444-4444-8444-444444444444'}):{ok:false,status:401,json:async()=>({})};
  if(u.includes('/rest/v1/perfiles')) return J([{barberia_id:BID,rol:'dueno'}]);
  if(u.includes('/rest/v1/gift_cards')&&(opt.method||'GET')==='PATCH'){ patches.push(JSON.parse(opt.body)); return J([]); }
  if(u.includes('/rest/v1/gift_cards')) return J(u.includes(GID)&&(!u.includes('token=eq.')||u.includes('token=eq.'+TOK))?[G]:[]);
  if(u.includes('/rest/v1/barberias')) return J([{nombre:'Essentials Studio',email:'dueno@x.cl',logo_url:null}]);
  return J([]);
};
process.env.RESEND_API_KEY='r';
const h=require('./api/gift-card.js');
const call=(body,auth)=>new Promise(r=>{ const res={status(c){this.c=c;return this;},json(o){r({c:this.c,o});}}; h({method:'POST',body,headers:{host:'mireservia.cl',authorization:auth}},res); });
(async()=>{
 let a=await call({accion:'aviso',id:GID,token:TOK});
 ok('Aviso al dueño cuando está por confirmar',a.c===200&&a.o.avisado&&correos.length===1&&correos[0].to.includes('dueno@x.cl')||correos[0]?.to==='dueno@x.cl',{a,c:correos[0]&&correos[0].to});
 a=await call({accion:'aviso',id:GID,token:'55555555-5555-4555-8555-555555555555'});
 ok('Token malo no avisa',a.c===404,a);
 a=await call({accion:'enviar',id:GID},'Bearer malo');
 ok('Enviar exige sesión',a.c===401,a);
 a=await call({accion:'enviar',id:GID},'Bearer bueno');
 ok('No envía si no está activa',a.c===409,a);
 G={...G,estado:'Activa'}; correos.length=0;
 a=await call({accion:'enviar',id:GID},'Bearer bueno');
 ok('Envía a quien recibe y a quien compró',a.c===200&&a.o.enviados===2&&correos.length===2,a);
 ok('Link al sobre y mensaje escapado',correos.every(c=>c.html.includes('/regalo.html?g='+GID+'&t='+TOK))&&correos[0].html.includes('&lt;b&gt;Navidad'),correos[0]&&correos[0].html.slice(0,100));
 ok('Marca enviada_at',patches.some(p=>p.enviada_at),patches);
 correos.length=0; a=await call({accion:'enviar',id:GID,canal:'link'},'Bearer bueno');
 ok('Solo link (para WhatsApp): no manda correos y devuelve el link',a.c===200&&a.o.enviados===0&&correos.length===0&&/regalo\.html\?g=/.test(a.o.link),a);
 correos.length=0; a=await call({accion:'enviar',id:GID,correo:'otra@x.cl'},'Bearer bueno');
 ok('Correo elegido por el dueño: va solo a ese',a.c===200&&a.o.enviados===1&&correos.length===1&&String(correos[0].to)==='otra@x.cl',{a,c:correos.map(x=>x.to)});
 a=await call({accion:'enviar',id:GID,correo:'malo'},'Bearer bueno');
 ok('Correo inválido se rechaza',a.c===400,a);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
