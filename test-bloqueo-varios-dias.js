// Bloqueos: varios días (vacaciones) y liberaciones de un día u horario, iguales
// en la página de reservas, el Club, Mi Agenda y la agenda del panel.
const fs=require('fs');
let ok=0,mal=0; const t=(n,c,x)=>{ if(c)ok++; else{mal++;console.log('FALLA',n,x===undefined?'':JSON.stringify(x));} };
function sacar(archivo,nombre){ const s=fs.readFileSync(archivo,'utf8'); const i=s.indexOf('function '+nombre+'('); if(i<0) throw new Error(nombre+' no está en '+archivo); let d=0,j=s.indexOf('{',i);
  for(let k=j;k<s.length;k++){ if(s[k]==='{')d++; else if(s[k]==='}'){d--; if(!d) return s.slice(i,k+1);} } }
const hm=h=>{const [a,b]=String(h).split(':').map(Number);return a*60+(b||0);};
const solapa=(h,d,i,l)=>h<i+l&&i<h+d;
const arma=(archivo,fn,ctx)=>new Function(...Object.keys(ctx), sacar(archivo,'tramosBloqueo')+';'+sacar(archivo,fn)+';return '+fn+';')(...Object.values(ctx));
const res=arma('reservar.html','bloqueoChocaCon',{timeToMin:hm,seSolapan:solapa});
const club=arma('club.html','rBloqueoChocaCon',{rTimeToMin:hm,rSeSolapan:solapa});
const fuentes=['reservar.html','club.html','mi-agenda.html','app.html'].map(f=>sacar(f,'tramosBloqueo'));
t('tramosBloqueo es idéntica en las 4 pantallas',fuentes.every(x=>x===fuentes[0]));
const tramos=new Function(fuentes[0]+';return tramosBloqueo;')();

const vac={tipo:'dia_completo',fecha:'2026-12-10',fecha_hasta:'2026-12-20'};
for(const [f,esp] of [['2026-12-09',false],['2026-12-10',true],['2026-12-15',true],['2026-12-20',true],['2026-12-21',false]]){
  t('vacaciones reservar '+f,res(vac,600,30,f,2)===esp); t('vacaciones club '+f,club(vac,600,30,f,2)===esp); }
t('un solo día sigue igual',res({tipo:'dia_completo',fecha:'2026-12-10'},600,30,'2026-12-10',4)&&!res({tipo:'dia_completo',fecha:'2026-12-10'},600,30,'2026-12-11',5));

// Lunes bloqueados todo el día (recurrente 11:00–20:00), y el lunes 7 se libera entero
const lunes={tipo:'recurrente',dia_semana:1,hora_inicio:'11:00',hora_fin:'20:00',liberaciones:[{fecha:'2026-12-07'}]};
t('lunes liberado: se puede reservar',!res(lunes,720,60,'2026-12-07',1)&&!club(lunes,720,60,'2026-12-07',1));
t('otro lunes: sigue bloqueado',res(lunes,720,60,'2026-12-14',1)&&club(lunes,720,60,'2026-12-14',1));
// Solo un tramo liberado: 15:00–18:00 del lunes 14
const lunes2={...lunes,liberaciones:[{fecha:'2026-12-14',desde:'15:00',hasta:'18:00'}]};
t('tramo liberado: 15:00 libre',!res(lunes2,900,60,'2026-12-14',1));
t('tramo liberado: 17:30 de 60 min choca con 18:00 bloqueado',res(lunes2,1050,60,'2026-12-14',1));
t('tramo liberado: 12:00 sigue bloqueado',res(lunes2,720,30,'2026-12-14',1));
t('tramos partidos',JSON.stringify(tramos(lunes2,'2026-12-14',1))==='[[660,900],[1080,1200]]',tramos(lunes2,'2026-12-14',1));
// Vacaciones con un día liberado al medio
const vac2={...vac,liberaciones:[{fecha:'2026-12-15'}]};
t('vacaciones con día liberado',!res(vac2,600,30,'2026-12-15',2)&&res(vac2,600,30,'2026-12-16',3));
t('liberación inválida se ignora',JSON.stringify(tramos({...lunes,liberaciones:[{fecha:'2026-12-14',desde:'18:00',hasta:'15:00'}]},'2026-12-14',1))==='[[660,1200]]');
t('sin liberaciones (columna vacía o null)',tramos({...lunes,liberaciones:null},'2026-12-14',1).length===1);

// Mi Agenda: bandas
const ag=new Function('hmAMin',fuentes[0]+';'+sacar('mi-agenda.html','agendaBandas')+';return agendaBandas;')(h=>h?hm(h):null);
t('Mi Agenda: lunes liberado sin banda',ag('2026-12-07',[],[{...lunes,activo:true,profesional_id:'p'}],'p',540,1200).length===0);
t('Mi Agenda: tramo liberado deja 2 bandas',ag('2026-12-14',[],[{...lunes2,activo:true,profesional_id:'p'}],'p',540,1200).length===2);
t('Mi Agenda: vacaciones fuera de rango sin banda',ag('2026-12-21',[],[{...vac,activo:true,profesional_id:'p'}],'p',540,1200).length===0);
console.log(ok+'/'+(ok+mal));
process.exit(mal?1:0);
