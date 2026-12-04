// api/acceso-profesional.js con fetch simulado.
process.env.SUPABASE_SERVICE_ROLE_KEY='k'; process.env.SUPABASE_URL='https://x.supabase.co'; process.env.RESEND_API_KEY='r';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const ADM='66666666-6666-4666-8666-666666666666', BID='3f600548-e307-4c3d-8ba7-49049905e5aa', AU='99999999-9999-4999-8999-999999999999';
let rol='dueno', barb={nombre:'FELIPE',email:'ficha@x.cl',auth_user_id:AU,activo:true}; const correos=[], gen=[];
global.fetch=async(url,opt={})=>{ const u=String(url); const J=(o,st=200)=>({ok:st<300,status:st,json:async()=>o,text:async()=>JSON.stringify(o)});
  if(u.includes('resend.com')){ correos.push(JSON.parse(opt.body)); return J({id:'e'}); }
  if(u.endsWith('/auth/v1/user')) return opt.headers.Authorization==='Bearer bueno'?J({id:'44444444-4444-4444-8444-444444444444'}):J({},401);
  if(u.includes('/rest/v1/perfiles')) return J([{barberia_id:'b',rol}]);
  if(u.includes('/rest/v1/barberos')) return J(barb?[barb]:[]);
  if(u.includes('/auth/v1/admin/users/')) return J({email:'felipe@cuenta.cl'});
  if(u.includes('/auth/v1/admin/generate_link')){ const b=JSON.parse(opt.body); gen.push(b); if(b.email==='nadie@x.cl') return J({msg:'User not found'},404); return J({hashed_token:'abc123',id:b.email==='admin@x.cl'?ADM:'55555555-5555-4555-8555-555555555555'}); }
  if(u.includes('/rest/v1/superadmins')) return J(u.includes(ADM)?[{user_id:ADM}]:[]);
  if(u.includes('/rest/v1/barberias')) return J([{nombre:'Essentials'}]);
  return J([]); };
const h=require('./api/acceso-profesional.js');
const call=(b,auth)=>new Promise(r=>{ const o={status(c){this.c=c;return this;},json(x){r({c:this.c,o:x});}}; h({method:'POST',body:b,headers:{host:'mireservia.cl',authorization:auth}},o); });
(async()=>{
 let a=await call({barberoId:BID},'Bearer malo'); ok('Exige sesión',a.c===401,a);
 rol='profesional'; a=await call({barberoId:BID},'Bearer bueno'); ok('Solo el dueño',a.c===403,a); rol='dueno';
 a=await call({barberoId:BID},'Bearer bueno');
 ok('Genera enlace de recuperación con el correo de la cuenta',a.c===200&&gen[0].type==='recovery'&&gen[0].email==='felipe@cuenta.cl'&&a.o.link==='https://mireservia.cl/mi-agenda.html?acceso=abc123',a);
 ok('Le manda el correo con el botón',a.o.correo&&correos.length===1&&correos[0].html.includes('mi-agenda.html?acceso=abc123'),correos.map(c=>c.to));
 barb={...barb,auth_user_id:null}; a=await call({barberoId:BID},'Bearer bueno'); ok('Sin cuenta: pide crearla',a.c===409,a);
 // Administración: ¿olvidaste tu contraseña?
 correos.length=0; gen.length=0;
 a=await call({admin:true,email:'Admin@x.cl'});
 ok('Admin: manda enlace a admin.html al superadmin',a.c===200&&a.o.ok&&correos.length===1&&correos[0].to.includes('admin@x.cl')&&correos[0].html.includes('admin.html?acceso=abc123'),correos);
 correos.length=0; a=await call({admin:true,email:'otro@x.cl'});
 ok('Admin: a un correo que no es admin no le manda nada, y responde igual',a.c===200&&a.o.ok&&correos.length===0,a);
 a=await call({admin:true,email:'nadie@x.cl'}); ok('Admin: correo inexistente responde igual',a.c===200&&a.o.ok&&correos.length===0,a);
 a=await call({admin:true,email:'malo'}); ok('Admin: correo inválido no llama a nada',a.c===200&&gen.every(g=>g.email!=='malo'),a);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
