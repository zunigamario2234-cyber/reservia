// api/icono.js: compone logo + insignia; sin logo devuelve el ícono de Reservia.
const fs=require('fs'); const sharp=require('sharp');
process.env.SUPABASE_SERVICE_ROLE_KEY='k'; process.env.SUPABASE_URL='https://x.supabase.co';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const SHOT=process.env.SHOT_DIR;
(async()=>{
 const logo=await sharp({create:{width:400,height:200,channels:4,background:'#7B8D76'}}).png().toBuffer();
 let NEG={logo_url:'https://x.supabase.co/storage/logo.png',color_fondo_logo:'#FFFFFF',modo_tema:'claro'};
 global.fetch=async(u)=>{ u=String(u); if(u.includes('/rest/v1/barberias')) return {ok:true,status:200,json:async()=>NEG?[NEG]:[],text:async()=>JSON.stringify(NEG?[NEG]:[])}; if(u.includes('logo.png')) return {ok:true,status:200,arrayBuffer:async()=>logo}; return {ok:false,status:404}; };
 const h=require('./api/_lib/icono.js');
 const call=q=>new Promise(r=>{ const o={h:{},setHeader(k,v){this.h[k]=v;},status(c){this.c=c;return this;},send(b){r({c:this.c,h:this.h,b});}}; h({query:q},o); });
 let a=await call({b:'1f97f706-4fcc-4965-a49c-9d29c2b94bbe',s:'512'});
 const m=await sharp(a.b).metadata();
 ok('PNG 512 compuesto',a.c===200&&a.h['Content-Type']==='image/png'&&m.width===512&&m.height===512,m);
 const px=async(x,y)=>{ const data=await sharp(a.b).extract({left:x,top:y,width:1,height:1}).raw().toBuffer(); return [...data].slice(0,3); };
 const centro=await px(256,256), esquina=await px(10,10), insig=await px(Math.round(512*.71),Math.round(512*.71)-Math.round(512*.12*.8));
 ok('Logo al centro, fondo blanco en la esquina',centro.join()==='123,141,118'&&esquina.join()==='255,255,255',{centro,esquina});
 ok('Insignia oscura abajo a la derecha',insig.every(v=>v<40),insig);
 if(SHOT) fs.writeFileSync(SHOT+'/icono-test.png',a.b);
 NEG=null; a=await call({b:'1f97f706-4fcc-4965-a49c-9d29c2b94bbe',s:'192'});
 ok('Sin negocio: ícono de Reservia',a.c===200&&(await sharp(a.b).metadata()).width===192);
 a=await call({s:'999'}); ok('Tamaño inválido: 192',(await sharp(a.b).metadata()).width===192);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
