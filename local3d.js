// Local en vivo: maqueta 3D del local con el estado de cada sillón según la
// agenda de HOY (libre, llega alguien, ocupado, pagado, no disponible).
//
// Vive dentro de la Agenda (botón «Local en vivo»). Three.js se carga recién
// cuando alguien abre la vista, así el panel no carga 600 KB que casi nunca usa.
//
// El plano es paramétrico: un local largo con la vitrina a la calle, los
// sillones con espejo en arco contra una pared, la espera al frente en la otra,
// y al fondo la recepción y el lavado. Es el local de Essentials (Talagante) y
// sirve igual de base para cualquier barbería; lo que cambia por negocio es la
// cantidad de sillones y qué profesional usa cada uno (plano_local en barberias,
// con respaldo en este equipo si esa columna todavía no existe).
(function(){
  const THREE_URL='https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
  const COLOR={ libre:'#3fae76', llega:'#e0a040', ocupado:'#4a7de0', pagado:'#8b6cf0', fuera:'#8a8f96' };
  const TEXTO={ libre:'Libre', llega:'Llega alguien', ocupado:'Ocupado', pagado:'Pagado', fuera:'No disponible' };
  // Locales cuyo plano ya está levantado con fotos.
  const BASES={ '1f97f706-4fcc-4965-a49c-9d29c2b94bbe':{ sillones:3 } };

  const L3={ on:false, grande:false, compacto:false, host:null, three:null, scene:null, cam:null, ren:null, wrap:null, sillas:[], etiquetas:[], sel:null,
    az:-0.62, el:0.78, zoom:1, raf:0, timer:0, estados:{}, plano:null, cargando:null, dim:null };
  window.L3D=L3;

  // ─── Plano ───────────────────────────────────────────────────────────────
  function claveLocal(){ return 'plano-local-'+(S.barberia&&S.barberia.id||''); }
  // Plano guardado: cuántos sillones (por piso), quién usa cada uno y cómo es
  // el local (medidas, lado de los sillones, qué zonas tiene, fotos).
  const CAMPOS_LOCAL=['ancho','largo','lado','recepcion','lavado','espera','bano','pisos','sillones_p2','fotos','notas'];
  function planoActual(){
    const activos=(S.barberos||[]).filter(b=>b.activo!==false).map(b=>b.nombre);
    let p=L3.borrador||(S.barberia&&S.barberia.plano_local)||null;
    if(!p){ try{ p=JSON.parse(localStorage.getItem(claveLocal())||'null'); }catch(e){ p=null; } }
    p=p||{};
    const base=BASES[S.barberia&&S.barberia.id]||{};
    const n1=Math.max(1,Math.min(8,p.sillones||base.sillones||activos.length||3));
    const pisos=p.pisos===2?2:1, n2=pisos===2?Math.max(0,Math.min(8,+p.sillones_p2||0)):0;
    const n=n1+n2, asig=[];
    for(let i=0;i<n;i++){ const g=Array.isArray(p.asignados)?p.asignados[i]:undefined; asig.push(g!==undefined?g:null); }
    if(!Array.isArray(p.asignados)) activos.slice(0,n).forEach((nm,i)=>asig[i]=nm);
    const out={ sillones:n1, asignados:asig, n1, n2, pisos };
    CAMPOS_LOCAL.forEach(k=>{ if(p[k]!==undefined) out[k]=p[k]; }); out.pisos=pisos; out.n1=n1; out.n2=n2;
    return out;
  }
  function planoParaGuardar(p){ const o={ sillones:p.sillones, asignados:p.asignados }; CAMPOS_LOCAL.forEach(k=>{ if(p[k]!==undefined) o[k]=p[k]; }); return o; }
  async function guardarPlano(p){
    p=planoParaGuardar(p);
    try{ localStorage.setItem(claveLocal(),JSON.stringify(p)); }catch(e){}
    try{
      const {error}=await sb.from('barberias').update({plano_local:p}).eq('id',S.barberia.id);
      if(!error&&S.barberia) S.barberia.plano_local=p;
      L3.plano=planoActual();
      return !error;
    }catch(e){ L3.plano=planoActual(); return false; }
  }
  L3.guardarPlano=guardarPlano; L3.planoParaGuardar=planoParaGuardar;

  // ─── Estado en vivo ──────────────────────────────────────────────────────
  const aMin=h=>{ const m=/^(\d{1,2}):(\d{2})/.exec(String(h||'')); return m?(+m[1])*60+(+m[2]):null; };
  const aHora=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  const primer=t=>String(t||'').trim().split(/\s+/)[0]||'';
  function durDe(x){
    if(+x.duracion_min>0) return +x.duracion_min;
    const s=(S.servicios||[]).find(v=>v.id===x.servicio||v.nombre===x.servicio);
    return (s&&+s.duracion_min)||45;
  }
  function nombreVisita(v){ const c=(S.clientes||[]).find(x=>x.id===v.cliente_id); return c?((c.nombre||'')+' '+(c.apellido||'')).trim():'Cliente'; }
  function estadoDe(nombre){
    const ahora=ahoraEnChile(), hoy=ahora.fecha, now=ahora.minutos;
    const prof=(S.barberos||[]).find(b=>b.nombre===nombre);
    if(!prof) return { k:'fuera', t:'Sin profesional', sub:'Asígnale a alguien este sillón' };
    if(prof.activo===false) return { k:'fuera', t:'No disponible', sub:'Profesional inactivo' };
    const res=(S.reservas||[]).filter(r=>r.fecha===hoy&&r.hora&&(r.barbero_nombre||'')===nombre&&!['Cancelada','No asistió'].includes(r.estado));
    const vis=(S.visitas||[]).filter(v=>v.fecha===hoy&&v.hora&&(v.barbero_nombre||'')===nombre&&v.estado!=='Cancelada'&&
      !res.some(r=>r.procesado&&aMin(r.hora)===aMin(v.hora)));
    const items=[...res.map(r=>({ini:aMin(r.hora),fin:aMin(r.hora)+durDe(r),quien:nomRes(r)||'Cliente',pagado:!!r.procesado,r})),
                 ...vis.map(v=>({ini:aMin(v.hora),fin:aMin(v.hora)+durDe(v),quien:nombreVisita(v),pagado:true,v}))]
      .filter(x=>x.ini!==null).sort((a,b)=>a.ini-b.ini);
    // Alguien marcó «Llegó» (estado En curso): está ocupado, sea la hora que sea.
    const enCurso=items.find(x=>x.r&&!x.pagado&&x.r.estado==='En curso');
    const cur=enCurso||items.find(x=>x.ini<=now&&now<x.fin);
    const sig=items.find(x=>x.ini>now&&x!==cur);
    const out={ items, cur, sig, prof };
    if(cur&&cur.pagado) return Object.assign(out,{ k:'pagado', t:'Pagado · libera '+aHora(cur.fin), sub:cur.quien });
    if(cur&&enCurso) return Object.assign(out,{ k:'ocupado', t:now<cur.fin?'Ocupado hasta '+aHora(cur.fin):'Atendiendo, ya pasó la hora', sub:cur.quien });
    if(cur){
      // Nadie marcó que llegó: los primeros 10 minutos se asume que sí; después
      // se pregunta, para que recepción revise.
      if(now-cur.ini>=10) return Object.assign(out,{ k:'llega', t:'¿Llegó? Cita de las '+aHora(cur.ini), sub:cur.quien, preguntar:true });
      return Object.assign(out,{ k:'ocupado', t:'Ocupado hasta '+aHora(cur.fin), sub:cur.quien });
    }
    const hor=prof.sucursal_id&&typeof horarioDeSuc==='function'?horarioDeSuc(prof.sucursal_id):S.horario;
    const banda=agendaBandas(hoy,hor,S.bloqueos,prof.id,now,now+1)[0];
    if(banda) return Object.assign(out,{ k:'fuera', t:banda.texto, sub:sig?'Próxima '+aHora(sig.ini)+' · '+primer(sig.quien):'' });
    if(sig&&sig.ini-now<=15) return Object.assign(out,{ k:'llega', t:'Llega a las '+aHora(sig.ini), sub:sig.quien });
    return Object.assign(out,{ k:'libre', t:'Libre', sub:sig?'Próxima '+aHora(sig.ini)+' · '+primer(sig.quien):'Sin más horas hoy' });
  }

  // ─── Escena ──────────────────────────────────────────────────────────────
  function cargarThree(){
    if(window.THREE) return Promise.resolve(window.THREE);
    if(L3.cargando) return L3.cargando;
    L3.cargando=new Promise((ok,mal)=>{ const s=document.createElement('script'); s.src=THREE_URL; s.onload=()=>ok(window.THREE); s.onerror=()=>{ L3.cargando=null; mal(new Error('No se pudo cargar el 3D')); }; document.head.appendChild(s); });
    return L3.cargando;
  }
  function texturaPiso(T){
    const c=document.createElement('canvas'); c.width=512; c.height=512; const g=c.getContext('2d');
    const tonos=['#c9c2b5','#c2bbad','#cdc7bb','#bcb5a6','#c5bfb2'];
    const ancho=64;
    for(let col=0;col<8;col++){
      let y=-((col*97)%180);
      while(y<512){ const largo=180+((col*53+y)%140); g.fillStyle=tonos[(col*3+Math.abs(Math.floor(y/37)))%tonos.length];
        g.fillRect(col*ancho,y,ancho-2,largo-2); g.fillStyle='rgba(120,110,95,.08)';
        for(let k=0;k<5;k++) g.fillRect(col*ancho+6+k*11,y+4,1,largo-10);
        y+=largo; }
    }
    const t=new T.CanvasTexture(c); t.wrapS=t.wrapT=T.RepeatWrapping; t.colorSpace=T.SRGBColorSpace; t.anisotropy=4; return t;
  }
  function construir(){
    const T=L3.three, pl=L3.plano;
    const scene=new T.Scene(); L3.scene=scene;
    let raiz=scene;
    const mat={};
    const M=(c,o={})=>{ const k=c+JSON.stringify(o); return mat[k]||(mat[k]=new T.MeshStandardMaterial(Object.assign({color:c,roughness:.8,metalness:0},o))); };
    const caja=(w,h,d,c,x,y,z,o,padre)=>{ const m=new T.Mesh(new T.BoxGeometry(w,h,d),typeof c==='string'?M(c,o):c); m.position.set(x,y,z); m.castShadow=m.receiveShadow=true; (padre||raiz).add(m); return m; };
    const cil=(rt,rb,h,c,x,y,z,o,padre,seg)=>{ const m=new T.Mesh(new T.CylinderGeometry(rt,rb,h,seg||28),typeof c==='string'?M(c,o):c); m.position.set(x,y,z); m.castShadow=m.receiveShadow=true; (padre||raiz).add(m); return m; };

    const POLERAS=['#ece9e2','#1f2a24','#8a9a86','#2b3a52','#b45a3c','#5d4b73'];
    // Persona sencilla de formas redondas: de pie (barbero) o sentada (espera).
    function persona(o){
      const g=new T.Group(); const piel=M(o.piel||'#c79a78',{roughness:.65}), pol=M(o.polera,{roughness:.85}), pan=M('#26303b',{roughness:.9}), pelo=M('#1b1a19',{roughness:.8});
      const add=(geo,mat,x,y,z,rx,ry,rz,padre)=>{ const m=new T.Mesh(geo,mat); m.position.set(x,y,z); if(rx||ry||rz) m.rotation.set(rx||0,ry||0,rz||0); m.castShadow=true; (padre||g).add(m); return m; };
      const pie=new T.CapsuleGeometry(.07,.6,4,10), brazoG=new T.CapsuleGeometry(.05,.4,4,8);
      if(o.sentado){ add(new T.CapsuleGeometry(.075,.36,4,8),pan,-.09,.5,.18,Math.PI/2); add(new T.CapsuleGeometry(.075,.36,4,8),pan,.09,.5,.18,Math.PI/2);
        add(new T.CapsuleGeometry(.065,.3,4,8),pan,-.09,.27,.38); add(new T.CapsuleGeometry(.065,.3,4,8),pan,.09,.27,.38); }
      else { add(pie,pan,-.09,.4,0); add(pie,pan,.09,.4,0); }
      const yT=o.sentado?.84:1.02;
      const torso=add(new T.CapsuleGeometry(.17,.38,4,14),pol,0,yT,0); torso.scale.set(1,1,.7);
      const cab=add(new T.SphereGeometry(.115,18,14),piel,0,yT+.45,.02);
      add(new T.SphereGeometry(.122,18,10,0,Math.PI*2,0,Math.PI/2.1),pelo,0,yT+.47,-.005);
      const hombro=(dx)=>{ const h=new T.Group(); h.position.set(dx,yT+.2,0); g.add(h); add(brazoG,pol,0,-.2,.08,-.55,0,0,h); add(new T.SphereGeometry(.048,10,8),piel,0,-.38,.2,0,0,0,h); return h; };
      return { g, cab, bI:hombro(-.22), bD:hombro(.22), torso, yT };
    }
    // Medidas y piezas según cómo el dueño describió su local (Configuración →
    // Local en 3D). Sin datos, el plano base (el de Essentials).
    const W=Math.max(3.4,Math.min(9,+pl.ancho||4.6));
    const fondo=(o)=>(o.lavado?2.3:1.2)+(o.bano?1.7:0);
    const medir=(n,o)=>{ const largo=+pl.largo||0, back=fondo(o); let paso=2.4;
      if(largo&&n>1) paso=Math.max(1.5,Math.min(2.4,(largo-2.2-back)/(n-1)));
      return { PASO:paso, L:Math.max(largo||0,8,2.2+paso*Math.max(0,n-1)+back+.6) }; };
    const o1={ n:pl.n1, i0:0, W, der:pl.lado==='der', vitrina:true, piso:1, recepcion:pl.recepcion!==false, lavado:pl.lavado!==false, espera:pl.espera!==false, bano:pl.bano!==false, escalera:pl.pisos===2 };
    Object.assign(o1,medir(o1.n,o1));
    L3.sillas=[]; L3.zonas=[]; L3.asientos=[];
    // Una sala: el local largo con sillones contra una pared. lado 'der' la
    // refleja (sillones a la derecha mirando desde la entrada).
    function sala(ox,op){
      const n=op.n, W=op.W, PASO=op.PASO, Z0=2.2, Lr=op.L, i0=op.i0;
      raiz=new T.Group(); raiz.position.x=ox+(op.der?W:0); if(op.der) raiz.scale.x=-1; scene.add(raiz); raiz.updateMatrixWorld(true);
      const mundo=(x,y,z)=>raiz.localToWorld(new T.Vector3(x,y,z));
    // Piso, zócalo y muros cortados a media altura (para ver adentro).
    const tx=texturaPiso(T); tx.repeat.set(W/2.2,Lr/2.2);
    const piso=new T.Mesh(new T.PlaneGeometry(W,Lr),new T.MeshStandardMaterial({map:tx,roughness:.9})); piso.rotation.x=-Math.PI/2; piso.position.set(W/2,0,Lr/2); piso.receiveShadow=true; raiz.add(piso);
    const muro='#a3a698', canto='#2b2e2a', H=.95;
    caja(.12,H,Lr+.24,muro,-.06,H/2,Lr/2); caja(.12,.02,Lr+.24,canto,-.06,H+.01,Lr/2);
    caja(.12,H,Lr+.24,muro,W+.06,H/2,Lr/2); caja(.12,.02,Lr+.24,canto,W+.06,H+.01,Lr/2);
    // Muro del fondo.
    caja(W+.24,H,.12,muro,W/2,H/2,Lr+.06); caja(W+.24,.02,.12,canto,W/2,H+.01,Lr+.06);
    // Baño en la esquina del fondo, detrás del lavado, con la puerta mirando
    // a la recepción.
    const bAn=1.55, bFo=1.7, bZ=op.bano?Lr-bFo:Lr, pA=.8;
    if(op.bano){
    caja(bAn,H,.1,muro,bAn/2,H/2,bZ); caja(bAn+.1,.02,.1,canto,bAn/2,H+.01,bZ);
    const tramo=(bFo-pA)/2;
    caja(.1,H,tramo,muro,bAn,H/2,bZ+tramo/2); caja(.1,H,tramo,muro,bAn,H/2,Lr-tramo/2);
    caja(.1,.02,bFo,canto,bAn,H+.01,bZ+bFo/2);
    caja(.04,H*.92,pA-.04,'#e8e6e0',bAn+.32,H*.46,bZ+tramo+pA/2).rotation.y=-.9;
    caja(.4,.42,.55,'#f4f3ef',.3,.21,Lr-.5,{roughness:.35}); caja(.5,.85,.42,'#f4f3ef',.32,.43,bZ+.45,{roughness:.35});
    }
    // Vitrina a la calle (solo en el primer piso; arriba, muro).
    if(!op.vitrina){ caja(W+.24,H,.12,muro,W/2,H/2,-.06); caja(W+.24,.02,.12,canto,W/2,H+.01,-.06); }
    else { const vidrio=new T.MeshStandardMaterial({color:'#bcd6dc',transparent:true,opacity:.28,roughness:.05,metalness:.2});
    caja(W,1.15,.04,vidrio,W/2,.575,-.02); caja(W+.24,.05,.07,'#1e201d',W/2,1.15,-.02); caja(W+.24,.05,.07,'#1e201d',W/2,.025,-.02);
    caja(.06,1.15,.07,'#1e201d',W/2,.575,-.02); }

    // Sillones de corte contra la pared izquierda, mirando al espejo.
    const arco=new T.Shape(); const aw=.42, ah=1.95;
    arco.moveTo(-aw,0); arco.lineTo(aw,0); arco.lineTo(aw,ah-aw); arco.absarc(0,ah-aw,aw,0,Math.PI,false); arco.lineTo(-aw,0);
    const geoArco=new T.ExtrudeGeometry(arco,{depth:.05,bevelEnabled:false});
    const ins=new T.Shape(); const iw=.34, ih=1.84; ins.moveTo(-iw,.08); ins.lineTo(iw,.08); ins.lineTo(iw,ih-iw); ins.absarc(0,ih-iw,iw,0,Math.PI,false); ins.lineTo(-iw,.08);
    const geoEsp=new T.ShapeGeometry(ins);
    const matEsp=new T.MeshStandardMaterial({color:'#e7eeee',metalness:1,roughness:.04});
    const marcaCv=document.createElement('canvas'); marcaCv.width=512; marcaCv.height=112; { const g2=marcaCv.getContext('2d'); g2.clearRect(0,0,512,112); g2.fillStyle='rgba(40,44,42,.78)'; g2.font='600 64px Georgia, serif'; g2.textAlign='center'; g2.textBaseline='middle';
      const nm=String((S.barberia&&S.barberia.nombre)||'').trim().split(/\s+/)[0].toUpperCase().slice(0,12); try{ g2.letterSpacing='8px'; }catch(e){} g2.fillText(nm,256,60); }
    const texMarca=new T.CanvasTexture(marcaCv); texMarca.colorSpace=T.SRGBColorSpace;
    const matMarca=new T.MeshBasicMaterial({map:texMarca,transparent:true,depthWrite:false});
    const capa=M('#3a3e44',{roughness:.95}), cromo=M('#cfd3d8',{metalness:.85,roughness:.25}), negro=M('#1d1f22',{roughness:.6});
    for(let j=0;j<n;j++){
      const i=i0+j, z=Z0+j*PASO;
      const panel=new T.Mesh(geoArco,M('#b6b9ad')); panel.rotation.y=Math.PI/2; panel.position.set(.02,0,z); panel.castShadow=true; raiz.add(panel);
      const esp=new T.Mesh(geoEsp,matEsp); esp.rotation.y=Math.PI/2; esp.position.set(.075,0,z); raiz.add(esp);
      const marca=new T.Mesh(new T.PlaneGeometry(.5,.11),matMarca); marca.rotation.y=Math.PI/2; marca.position.set(.081,1.55,z); raiz.add(marca);
      caja(.16,.025,.46,'#1d1f22',.1,1.95,z+.92);
      [['#2c2c2c',.12],['#e9e4da',.16],['#3f6b4a',.1],['#c9a36b',.13]].forEach(([c,h],k)=>caja(.05,h,.05,c,.1,1.965+h/2,z+.74+k*.1,{roughness:.4}));
      caja(.14,.03,.5,'#2a2c2e',.12,1.32,z+.75);
      const g=new T.Group(); g.position.set(1.15,0,z); raiz.add(g);
      cil(.3,.32,.04,cromo,0,.02,0,null,g); cil(.05,.05,.42,cromo,0,.24,0,null,g);
      caja(.5,.12,.5,negro,0,.5,0,null,g); caja(.1,.62,.5,negro,.24,.86,0,null,g);
      caja(.5,.05,.08,negro,0,.68,.25,null,g); caja(.5,.05,.08,negro,0,.68,-.25,null,g);
      caja(.06,.04,.34,cromo,-.42,.2,0,null,g);
      // La capa del negocio encima, como en las fotos.
      const cp=new T.Mesh(new T.BoxGeometry(.62,.72,.66),capa); cp.position.set(.03,.62,0); cp.castShadow=true; g.add(cp);
      const cp2=new T.Mesh(new T.BoxGeometry(.16,.5,.62),capa); cp2.position.set(.26,1.06,0); cp2.castShadow=true; g.add(cp2);
      // Aro de estado en el piso.
      const aro=new T.Mesh(new T.RingGeometry(.52,.64,48),new T.MeshBasicMaterial({color:COLOR.libre,transparent:true,opacity:.95}));
      aro.rotation.x=-Math.PI/2; aro.position.set(1.15,.012,z); raiz.add(aro);
      const halo=new T.Mesh(new T.CircleGeometry(.52,48),new T.MeshBasicMaterial({color:COLOR.libre,transparent:true,opacity:.18}));
      halo.rotation.x=-Math.PI/2; halo.position.set(1.15,.011,z); raiz.add(halo);
      // Carro de herramientas.
      const cx=.36, cz=z+.72; caja(.36,.04,.4,negro,cx,.82,cz); caja(.36,.04,.4,negro,cx,.5,cz); caja(.36,.04,.4,negro,cx,.18,cz);
      [[-.16,-.18],[.16,-.18],[-.16,.18],[.16,.18]].forEach(([a,b])=>caja(.02,.82,.02,negro,cx+a,.43,cz+b));
      caja(.08,.14,.08,'#c94b6d',cx-.08,.91,cz-.08); caja(.06,.18,.06,'#e8e4da',cx+.08,.93,cz+.06);
      // Barbero (cortando detrás del sillón o esperando al lado) y cliente sentado.
      const bb=persona({polera:POLERAS[i%POLERAS.length]}); raiz.add(bb.g);
      const cli=new T.Group(); cli.position.set(1.15,0,z); raiz.add(cli);
      const cc=new T.Mesh(new T.SphereGeometry(.11,18,14),M('#d1a684',{roughness:.65})); cc.position.set(-.02,1.12,0); cc.castShadow=true; cli.add(cc);
      const cp3=new T.Mesh(new T.SphereGeometry(.115,18,10,0,Math.PI*2,0,Math.PI/2.2),M('#3b2a20')); cp3.position.set(-.02,1.14,0); cli.add(cp3);
      bb.g.visible=cli.visible=false;
      L3.sillas.push({ i, z, raiz, grupo:g, aro, halo, barbero:bb, cliente:cli, pos:mundo(1.5,2.3,z) });
    }
    // Luces LED lineales colgando, como las del local.
    // Solo el brillo (sin la canaleta negra), para que desde arriba se lean como luz y no como palos.
    const led=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.92,toneMapped:false});
    const halo2=new T.MeshBasicMaterial({color:'#dff1ff',transparent:true,opacity:.16,toneMapped:false,depthWrite:false});
    for(let k=0;k<Math.floor(Lr/1.6);k++){ const zz=1+k*1.6; [W*.3,W*.7].forEach(xx=>{ const b=new T.Mesh(new T.BoxGeometry(1.15,.03,.06),led); b.position.set(xx,2.6,zz); raiz.add(b);
      const h=new T.Mesh(new T.BoxGeometry(1.3,.01,.26),halo2); h.position.set(xx,2.58,zz); raiz.add(h); }); }
    // Plantas (monstera) entre los espejos y en la entrada.
    const hojaSh=new T.Shape(); hojaSh.moveTo(0,0); hojaSh.bezierCurveTo(.16,.04,.2,.22,.02,.36); hojaSh.bezierCurveTo(-.2,.22,-.16,.04,0,0);
    const geoHoja=new T.ShapeGeometry(hojaSh,6);
    const verdes=[M('#2f6b3e',{roughness:.6,side:T.DoubleSide}),M('#3f8150',{roughness:.6,side:T.DoubleSide}),M('#4f9460',{roughness:.6,side:T.DoubleSide})];
    const planta=(x,z,alto)=>{ cil(.15,.11,.48,'#1c1d1f',x,.24,z,{roughness:.45}); const n2=9+Math.round(alto*4);
      for(let k=0;k<n2;k++){ const a=k*2.399, h=.5+alto*(.3+.7*((k*37)%10)/10);
        const tallo=new T.Mesh(new T.CylinderGeometry(.008,.01,h-.45,5),verdes[0]); tallo.position.set(x+Math.cos(a)*.05,.45+(h-.45)/2,z+Math.sin(a)*.05); tallo.rotation.set(Math.sin(a)*.25,0,-Math.cos(a)*.25); raiz.add(tallo);
        const hj=new T.Mesh(geoHoja,verdes[k%3]); hj.scale.setScalar(.9+((k*13)%5)*.12); hj.position.set(x+Math.cos(a)*(.12+h*.12),h,z+Math.sin(a)*(.12+h*.12));
        hj.rotation.set(-1.0-((k*7)%4)*.12,-a+Math.PI/2,0,'YXZ'); hj.castShadow=true; raiz.add(hj); } };
    for(let j=0;j<n-1;j++) planta(.32,Z0+j*PASO+PASO*.56,.6);
    planta(.4,.45,.5);
    caja(.36,.36,.36,'#b7b8b3',W-.32,.18,.4); caja(.36,.36,.36,'#b7b8b3',W-.32,.54,.4); planta(W-.32,.4,.9);

    // Espera: sofá de tres cuerpos, mesita, perchero y sillón.
    const tela=M('#7f838a',{roughness:1}), tela2=M('#8c9097',{roughness:1});
    const sofa=(z0,largo)=>{ const x=W-.47; caja(.86,.38,largo,tela,x,.22,z0+largo/2); caja(.24,.46,largo,tela,x+.31,.62,z0+largo/2);
      caja(.86,.5,.18,tela,x,.33,z0+.09); caja(.86,.5,.18,tela,x,.33,z0+largo-.09);
      const cuerpos=Math.max(1,Math.round((largo-.36)/.66)); for(let k=0;k<cuerpos;k++){ const w=(largo-.36)/cuerpos; caja(.6,.1,w-.03,tela2,x-.08,.46,z0+.18+w*k+w/2); } };
    if(op.espera){
    sofa(1.0,2.3); cil(.2,.2,.04,'#2a2c2e',W-.45,.5,3.65); cil(.02,.02,.48,'#2a2c2e',W-.45,.25,3.65);
    sofa(3.95,1.1);
    L3.asientos=L3.asientos.concat([[W-.5,1.55],[W-.5,2.25],[W-.5,2.95],[W-.5,4.5]].map(([x,z])=>{ const p=persona({sentado:true,polera:['#5b6f8c','#8c5b5b','#6d7f5e','#c7b48a'][Math.round(z)%4]}); p.g.position.set(x,0,z); p.g.rotation.y=-Math.PI/2; p.g.visible=false; raiz.add(p.g); return p; }));
    const rx=W-.35, rz=5.45; caja(.03,1.5,.03,'#1d1f22',rx,.75,rz-.35); caja(.03,1.5,.03,'#1d1f22',rx,.75,rz+.35); caja(.03,.03,.74,'#1d1f22',rx,1.5,rz);
    }
    // Recepción: mesón negro en L con pasillo detrás, café y notebook.
    const rz0=Math.min(6.2,Lr*.5), rz1=Math.min(Lr-1.1,rz0+3.6), mx=W-1.15;
    if(op.recepcion){
    caja(.42,1.05,rz1-rz0,negro,mx,.525,(rz0+rz1)/2); caja(1.37,1.05,.42,negro,W-.685,.525,rz0+.21);
    caja(.5,.03,rz1-rz0-.4,'#2c2f33',mx,1.065,(rz0+rz1)/2+.2);
    caja(.34,.02,.24,'#c9ccd0',mx+.05,1.09,rz0+1.6,{metalness:.6,roughness:.3}); caja(.34,.22,.02,'#2b3340',mx+.05,1.2,rz0+1.72);
    caja(.42,.82,rz1-rz0-1,'#3a3c40',W-.24,.41,(rz0+rz1)/2+.5); caja(.2,.34,.2,'#222',W-.24,.99,rz0+1.3); caja(.16,.26,.18,'#d9d6d0',W-.24,.95,rz0+2);
    cil(.2,.2,.08,'#2f5fae',W-.62,.62,rz0+2.4); cil(.03,.03,.58,'#222',W-.62,.3,rz0+2.4);
    }
    // Lavado al fondo, junto a la pared de los sillones.
    const lz=Math.min(bZ-.55,Z0+(n-1)*PASO+2.25);
    if(op.lavado){
    caja(.5,.82,.6,'#f1f0ec',.3,.41,lz,{roughness:.4}); cil(.2,.14,.08,'#ffffff',.32,.85,lz,{roughness:.3});
    caja(.7,.42,.56,'#1a1b1d',.95,.4,lz); caja(.6,.12,.56,'#1a1b1d',1.55,.32,lz); caja(.06,.06,.6,'#8a5a3a',.95,.66,lz-.3); caja(.06,.06,.6,'#8a5a3a',.95,.66,lz+.3);
    caja(.06,.55,.95,'#151617',.05,1.85,lz-.95);
    }
    // Escalera al segundo piso.
    if(op.escalera){ for(let k=0;k<8;k++) caja(.9,.12*(k+1),.28,'#8d8f86',W-.55,.06*(k+1),Lr-.4-k*.28); }

    const z=[];
    if(op.vitrina) z.push({ t:'Entrada', p:mundo(W/2,.05,-.35) });
    if(op.piso===2) z.push({ t:'2º piso', p:mundo(W/2,1.2,-.3) });
    if(op.espera) z.push({ t:'Espera', p:mundo(W-.5,1.05,2.1) });
    if(op.recepcion) z.push({ t:'Recepción', p:mundo(W-.75,1.35,rz0+.2) });
    if(op.lavado) z.push({ t:'Lavado', p:mundo(.9,1.05,lz) });
    if(op.bano) z.push({ t:'Baño', p:mundo(bAn/2,1.05,bZ+bFo/2) });
    if(op.escalera) z.push({ t:'Escalera', p:mundo(W-.55,1.2,Lr-1.4) });
    L3.zonas=L3.zonas.concat(z);
  }
    sala(0,o1);
    let anchoTotal=W, Lmax=o1.L;
    if(pl.pisos===2&&pl.n2>0){
      const o2={ n:pl.n2, i0:pl.n1, W, der:o1.der, vitrina:false, piso:2, recepcion:false, lavado:false, espera:false, bano:false, escalera:false };
      Object.assign(o2,medir(o2.n,o2)); o2.L=Math.max(o2.L,6);
      sala(W+1.6,o2); anchoTotal=W*2+1.6; Lmax=Math.max(Lmax,o2.L);
    }
    raiz=scene;
    L3.dim={W:anchoTotal,L:Lmax};
    { const W=anchoTotal, Lr=Lmax;
    // Luz: cálida desde la vitrina, como en la tarde.
    scene.add(new T.HemisphereLight('#f4f1ea','#5b5f55',.55));
    // Reflejos: un "estudio" con paneles de luz, para que espejos y cromados brillen.
    if(L3.ren){ try{ const est=new T.Scene(); est.background=new T.Color('#3a3d39');
      [[0,6,0,10,.3,10],[-6,3,0,.3,3,8],[6,3,0,.3,3,8],[0,3,-6,8,3,.3]].forEach(([x,y,z,w,h,d],k)=>{ const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:k?'#d8d4cc':'#ffffff'})); m.position.set(x,y,z); est.add(m); });
      const pm=new T.PMREMGenerator(L3.ren); scene.environment=pm.fromScene(est,.04).texture; pm.dispose(); }catch(e){} }
    const sol=new T.DirectionalLight('#fff6e8',1.35); sol.position.set(W/2+7,9,-4); sol.castShadow=true;
    sol.shadow.mapSize.set(1024,1024); const sc=sol.shadow.camera; sc.left=-Math.max(9,W); sc.right=Math.max(9,W); sc.top=Math.max(9,Lr); sc.bottom=-Math.max(9,Lr); sc.near=1; sc.far=30; sol.shadow.bias=-.0008; sol.shadow.radius=3;
    sol.target.position.set(W/2,0,Lr/2); scene.add(sol,sol.target);

    }
  }

  function camara(){
    const T=L3.three, w=L3.wrap.clientWidth||600, h=L3.wrap.clientHeight||400, {W,L}=L3.dim;
    if(!L3.cam) L3.cam=new T.OrthographicCamera(-1,1,1,-1,.1,100);
    // Mientras nadie lo gire, el local se acomoda al recuadro: a lo largo en
    // los anchos (Inicio, vista grande) y de frente en los altos (Agenda).
    if(!L3.girado) L3.az=(w/h>1.15)?-1.18:-.42;
    const c=L3.cam, d=30, cx=W/2, cz=L/2;
    c.position.set(cx+d*Math.cos(L3.el)*Math.sin(L3.az), d*Math.sin(L3.el), cz-d*Math.cos(L3.el)*Math.cos(L3.az));
    c.lookAt(cx,0,cz); c.updateMatrixWorld();
    // Encuadre: las esquinas del local (con la altura de los espejos) caben
    // justo en el recuadro, sea ancho como en la vista grande o angosto como
    // en Inicio.
    let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; const v=new T.Vector3();
    [0,W].forEach(x=>[-.3,L+.15].forEach(z=>[0,1.2].forEach(y=>{ v.set(x,y,z).applyMatrix4(c.matrixWorldInverse); x0=Math.min(x0,v.x); x1=Math.max(x1,v.x); y0=Math.min(y0,v.y); y1=Math.max(y1,v.y); })));
    const asp=w/h, mx=(x0+x1)/2, my=(y0+y1)/2;
    let ancho=(x1-x0)*1.1, alto=(y1-y0)*1.18;
    if(ancho/alto>asp) alto=ancho/asp; else ancho=alto*asp;
    ancho/=L3.zoom; alto/=L3.zoom;
    c.left=mx-ancho/2; c.right=mx+ancho/2; c.top=my+alto/2; c.bottom=my-alto/2; c.updateProjectionMatrix();
    L3.ren.setSize(w,h,false);
  }

  // ─── Etiquetas HTML sobre el 3D ──────────────────────────────────────────
  function crearEtiquetas(){
    const capa=L3.wrap.querySelector('.l3-capa'); capa.innerHTML='';
    L3.etiquetas=[];
    (L3.zonas||[]).forEach(z=>{ const el=document.createElement('span'); el.className='l3-zona'; el.textContent=z.t; capa.appendChild(el); L3.etiquetas.push({el,p:z.p}); });
    L3.sillas.forEach(s=>{ const el=document.createElement('button'); el.type='button'; el.className='l3-chip'; el.onclick=()=>seleccionar(s.i); capa.appendChild(el); s.chip=el; L3.etiquetas.push({el,p:s.pos,silla:true}); });
  }
  function moverEtiquetas(){
    const w=L3.wrap.clientWidth, h=L3.wrap.clientHeight, v=new L3.three.Vector3();
    L3.etiquetas.forEach(e=>{ v.copy(e.p).project(L3.cam); e.el.style.transform=`translate(${((v.x+1)/2*w).toFixed(1)}px,${((1-v.y)/2*h).toFixed(1)}px) translate(-50%,-100%)`; });
  }

  // ─── Pintar estados ──────────────────────────────────────────────────────
  function visible(){ return !!(L3.ren&&L3.wrap&&L3.wrap.isConnected&&L3.wrap.offsetParent); }
  function pintar(){
    if(!visible()) return;
    const asig=L3.plano.asignados;
    L3.estados={};
    L3.sillas.forEach(s=>{
      const nom=asig[s.i]; const e=nom?estadoDe(nom):{k:'fuera',t:'Sin profesional',sub:'Toca para asignar'};
      L3.estados[s.i]=e;
      s.aro.material.color.set(COLOR[e.k]); s.halo.material.color.set(COLOR[e.k]);
      if(s.barbero){ const at=e.k==='ocupado', esta=nom&&e.k!=='fuera';
        s.barbero.g.visible=!!esta; s.cliente.visible=at; s.cortando=at;
        // Cortando: detrás del sillón mirándolo. Si no: de pie al lado, esperando.
        if(at){ s.barbero.g.position.set(1.77,0,s.z+.1); s.barbero.g.rotation.y=-Math.PI/2; }
        else { s.barbero.g.position.set(1.55,0,s.z-.72); s.barbero.g.rotation.y=-Math.PI/2-.9; } }
      s.chip.className='l3-chip l3-'+e.k+(L3.sel===s.i?' sel':'');
      s.chip.innerHTML=`<b>P${s.i+1}</b><span><strong>${escHtml(nom||'Sin asignar')}</strong><small>${escHtml(e.t)}</small>${e.sub?`<small class="l3-sub">${escHtml(e.sub)}</small>`:''}</span>`;
    });
    const ahora=ahoraEnChile();
    const reloj=document.getElementById('l3-reloj'); if(reloj) reloj.textContent='Ahora · '+aHora(ahora.minutos);
    // Lista al costado: todos los profesionales activos, tengan sillón o no.
    const lista=document.getElementById('l3-lista'); if(lista){
      const activos=(S.barberos||[]).filter(b=>b.activo!==false);
      lista.innerHTML=activos.map(b=>{ const i=asig.indexOf(b.nombre); const e=estadoDe(b.nombre);
        return `<button type="button" class="l3-fila${L3.sel!==null&&asig[L3.sel]===b.nombre?' sel':''}" onclick="${i>=0?`L3D.seleccionar(${i})`:`L3D.seleccionarProf('${escHtml(b.nombre).replace(/'/g,'&#39;')}')`}">
          <i style="background:${COLOR[e.k]}"></i><span><strong>${escHtml(b.nombre)}</strong><small>${escHtml(e.t)}${e.sub?' · '+escHtml(e.sub):''}</small></span><em>${i>=0?'P'+(i+1):'Sin sillón'}</em></button>`; }).join('')||'<div class="empty">Agrega profesionales en Equipo.</div>';
    }
    // Clientes por llegar (o que llegaron y nadie marcó): sentados en la espera.
    const esperando=Object.values(L3.estados).filter(e=>e.k==='llega').length;
    (L3.asientos||[]).forEach((a,k)=>a.g.visible=k<esperando);
    const cuenta={}; Object.values(L3.estados).forEach(e=>cuenta[e.k]=(cuenta[e.k]||0)+1);
    const res=document.getElementById('l3-resumen'); if(res) res.innerHTML=['libre','llega','ocupado','pagado','fuera'].filter(k=>cuenta[k]).map(k=>`<span><i style="background:${COLOR[k]}"></i>${cuenta[k]} ${TEXTO[k].toLowerCase()}</span>`).join('');
    detalle();
    pedirCuadro();
  }
  function detalle(){
    const box=document.getElementById('l3-detalle'); if(!box) return;
    if(L3.sel===null){ box.hidden=true; return; }
    const i=L3.sel, nom=L3.plano.asignados[i], e=L3.estados[i]||{k:'fuera',t:''};
    const hoy=ahoraEnChile();
    const prox=(e.items||[]).filter(x=>x.fin>hoy.minutos).slice(0,4);
    const opciones=['<option value="">Sin asignar</option>'].concat((S.barberos||[]).filter(b=>b.activo!==false).map(b=>`<option${b.nombre===nom?' selected':''}>${escHtml(b.nombre)}</option>`)).join('');
    let acciones='';
    const cita=(e.cur&&e.cur.r&&!e.cur.r.procesado&&e.cur.r.estado!=='En curso')?e.cur:(e.k==='llega'&&e.sig&&e.sig.r&&!e.sig.r.procesado?e.sig:null);
    if(cita){ acciones+=`<button class="btn btn-primary btn-sm" onclick="L3D.marcar('${cita.r.id}','En curso')">Llegó ${escHtml(primer(cita.quien))}</button><button class="btn btn-ghost btn-sm" onclick="L3D.marcar('${cita.r.id}','No asistió')">No vino</button>`; }
    if(e.cur&&e.cur.r&&!e.cur.r.procesado) acciones+=`<button class="btn ${cita?'btn-ghost':'btn-primary'} btn-sm" onclick="abrirCobro('${e.cur.r.id}')">Cobrar a ${escHtml(primer(e.cur.quien))}</button>`;
    if(nom&&(e.k==='libre'||e.k==='pagado')) acciones+=`<button class="btn btn-ghost btn-sm" onclick="L3D.agendarAhora(${i})">Agendar aquí</button>`;
    if(nom) acciones+=`<button class="btn btn-ghost btn-sm" onclick="L3D.verAgenda(${i})">Ver su agenda</button>`;
    box.hidden=false;
    box.innerHTML=`<div class="l3-det-top"><span class="l3-dot" style="background:${COLOR[e.k]}"></span><div><strong>Sillón ${i+1}${nom?' · '+escHtml(nom):''}</strong><small>${escHtml(e.t)}${e.sub?' · '+escHtml(e.sub):''}</small></div><button class="xbtn" onclick="L3D.seleccionar(null)" aria-label="Cerrar">×</button></div>
      ${prox.length?`<ul class="l3-prox">${prox.map(x=>`<li><b>${aHora(x.ini)}</b>${escHtml(x.quien)}${x.pagado?' <em>pagado</em>':''}</li>`).join('')}</ul>`:''}
      <div class="l3-acc">${acciones}</div>
      <label class="l3-asig">Este sillón lo usa <select onchange="L3D.asignar(${i},this.value)">${opciones}</select></label>`;
  }

  // ─── Interacción ─────────────────────────────────────────────────────────
  function seleccionar(i){ L3.sel=(i===L3.sel)?null:i; pintar(); }
  L3.seleccionar=seleccionar;
  L3.seleccionarProf=nombre=>{ const libre=L3.plano.asignados.indexOf(null); notify(libre>=0?`Toca el sillón ${libre+1} y elige a ${nombre}`:`${nombre} no tiene sillón: toca uno y cámbialo`,'warn'); if(libre>=0) seleccionar(libre); };
  L3.asignar=async(i,nombre)=>{
    const p=Object.assign({},L3.plano,{asignados:L3.plano.asignados.slice()});
    const antes=p.asignados.indexOf(nombre); if(nombre&&antes>=0&&antes!==i) p.asignados[antes]=null;
    p.asignados[i]=nombre||null; await guardarPlano(p); pintar();
  };
  L3.sillones=async(delta)=>{
    const n=Math.max(1,Math.min(8,L3.plano.sillones+delta)); if(n===L3.plano.sillones) return;
    // Los del segundo piso van al final de la lista: se corren junto con el cambio.
    const a1=L3.plano.asignados.slice(0,L3.plano.n1), a2=L3.plano.asignados.slice(L3.plano.n1);
    const a=a1.slice(0,n); while(a.length<n) a.push(null);
    await guardarPlano(Object.assign({},L3.plano,{sillones:n,asignados:a.concat(a2)})); L3.sel=null; reconstruir();
  };
  L3.marcar=async(id,estado)=>{
    const r=(S.reservas||[]).find(x=>x.id===id); if(!r) return;
    const {error}=await sb.from('reservas').update({estado}).eq('id',id).eq('procesado',false);
    if(error){ notify(error.message,'err'); return; }
    r.estado=estado; notify(estado==='En curso'?'Marcado: llegó ✓':'Marcado como No asistió'); pintar();
  };
  L3.agendarAhora=i=>{
    const a=ahoraEnChile(), m=Math.ceil(a.minutos/15)*15;
    crearReservaHora(a.fecha,aHora(m),L3.plano.asignados[i]);
  };
  L3.verAgenda=i=>{ const nom=L3.plano.asignados[i]||''; if(!document.getElementById('p-agenda').classList.contains('active')) nav('agenda');
    document.getElementById('ag-profesional').value=nom; document.getElementById('ag-fecha').value=ahoraEnChile().fecha; L3.mostrar(false); };
  L3.vista=modo=>{ if(modo==='reset'){ L3.girado=false; L3.el=.78; L3.zoom=1; } else if(modo==='arriba'){ L3.el=1.5; } camara(); pedirCuadro(); };

  function eventos(){
    const cv=L3.ren.domElement; let drag=null, movio=false; const ptrs=new Map(); let pinch=0;
    cv.addEventListener('pointerdown',e=>{ ptrs.set(e.pointerId,e); cv.setPointerCapture(e.pointerId); drag={x:e.clientX,y:e.clientY,az:L3.az,el:L3.el}; movio=false; if(ptrs.size===2){ const [a,b]=[...ptrs.values()]; pinch=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY); } });
    cv.addEventListener('pointermove',e=>{ if(!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId,e);
      if(ptrs.size===2){ const [a,b]=[...ptrs.values()]; const d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY); if(pinch){ L3.zoom=Math.max(.7,Math.min(2.6,L3.zoom*d/pinch)); pinch=d; camara(); pedirCuadro(); } movio=true; return; }
      if(!drag) return; const dx=e.clientX-drag.x, dy=e.clientY-drag.y; if(Math.abs(dx)+Math.abs(dy)>4) movio=true;
      L3.girado=true; L3.az=drag.az-dx*.008; L3.el=Math.max(.42,Math.min(1.5,drag.el+dy*.006)); camara(); pedirCuadro(); });
    const fin=e=>{ ptrs.delete(e.pointerId); if(ptrs.size<2) pinch=0;
      if(drag&&!movio&&e.type==='pointerup') tocar(e); if(!ptrs.size) drag=null; };
    cv.addEventListener('pointerup',fin); cv.addEventListener('pointercancel',fin);
    cv.addEventListener('wheel',e=>{ e.preventDefault(); L3.zoom=Math.max(.7,Math.min(2.6,L3.zoom*(e.deltaY<0?1.1:.91))); camara(); pedirCuadro(); },{passive:false});
    window.addEventListener('resize',()=>{ if(visible()){ camara(); pedirCuadro(); } });
    // El recuadro cambia de tamaño al mudarse entre Inicio, Agenda y la vista grande.
    if(window.ResizeObserver) new ResizeObserver(()=>{ if(visible()){ camara(); pedirCuadro(); } }).observe(L3.wrap);
  }
  function tocar(e){
    const T=L3.three, r=L3.ren.domElement.getBoundingClientRect();
    const v=new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
    const rc=new T.Raycaster(); rc.setFromCamera(v,L3.cam);
    const objs=[]; L3.sillas.forEach(s=>{ s.grupo.traverse(o=>{ if(o.isMesh){ o.userData.silla=s.i; objs.push(o);} }); s.halo.userData.silla=s.i; objs.push(s.halo); });
    const hit=rc.intersectObjects(objs,false)[0];
    if(hit) seleccionar(hit.object.userData.silla); else if(L3.sel!==null) seleccionar(L3.sel);
  }

  // ─── Cuadros ─────────────────────────────────────────────────────────────
  // Se dibuja solo cuando algo cambia, más un pulso suave en los sillones
  // ocupados mientras la vista está a la vista. Pestaña oculta = nada.
  let pend=false;
  function pedirCuadro(){ if(pend||!visible()) return; pend=true; requestAnimationFrame(cuadro); }
  function cuadro(t){
    pend=false; if(!visible()) return;
    let anima=false;
    L3.sillas.forEach(s=>{ const k=(L3.estados[s.i]||{}).k; const sel=L3.sel===s.i;
      const pulso=(k==='ocupado'||k==='llega')?.5+.5*Math.sin((t||0)/420):0;
      s.halo.material.opacity=.14+pulso*.22+(sel?.22:0); s.aro.scale.setScalar(sel?1.12:1);
      if(s.barbero&&s.barbero.g.visible){ const f=(t||0)/260+s.i*1.7, b=s.barbero;
        if(s.cortando){ b.bD.rotation.x=-.5+Math.sin(f)*.3; b.bI.rotation.x=-.35+Math.sin(f*.5)*.1; b.g.position.z=s.z+.1+Math.sin(f*.11)*.14; b.cab.rotation.y=Math.sin(f*.2)*.25; }
        else { b.bD.rotation.x=-.9; b.bI.rotation.x=0; b.cab.rotation.x=.35+Math.sin(f*.07)*.05; b.torso.scale.y=1+Math.sin(f*.3)*.012; }
        anima=true; }
      if(pulso) anima=true; });
    (L3.asientos||[]).forEach((a,k)=>{ if(a.g.visible){ a.cab.rotation.y=Math.sin((t||0)/1800+k*2)*.5; anima=true; } });
    L3.ren.render(L3.scene,L3.cam); moverEtiquetas();
    if(anima&&!document.hidden&&!L3.quieto){ clearTimeout(L3.raf); L3.raf=setTimeout(pedirCuadro,66); }
  }

  function firmaPlano(p){ return JSON.stringify([p.n1,p.n2,p.ancho,p.largo,p.lado,p.recepcion,p.lavado,p.espera,p.bano,p.pisos]); }
  function reconstruir(){
    L3.plano=planoActual(); L3.firma=firmaPlano(L3.plano);
    if(L3.scene){ L3.scene.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); }
    construir(); camara(); crearEtiquetas(); pintar();
  }

  // ─── Entrada ─────────────────────────────────────────────────────────────
  // Un solo lienzo 3D que se muda al lugar que está a la vista: Inicio (al
  // lado de «Lo que viene»), el costado de la Agenda o la vista grande.
  function crearWrap(){
    const w=document.createElement('div'); w.className='l3-wrap';
    // Leyenda fija de colores: el dueño aprende de una mirada qué significa cada aro.
    const ley=[['libre','Libre'],['llega','Llega alguien (15 min)'],['ocupado','Ocupado, atendiendo'],['pagado','Pagado, por terminar'],['fuera','No disponible']]
      .map(([k,t])=>`<span title="${TEXTO[k]}"><i style="background:${COLOR[k]}"></i>${t}</span>`).join('');
    w.innerHTML='<div class="l3-capa"></div><div class="l3-leyenda" aria-label="Qué significa cada color">'+ley+'</div><div id="l3-detalle" class="l3-detalle" hidden></div>';
    return w;
  }
  async function montar(host,compacto){
    if(!host) return;
    if(!L3.wrap) L3.wrap=crearWrap();
    if(L3.wrap.parentNode!==host) host.appendChild(L3.wrap);
    L3.host=host; L3.compacto=!!compacto; L3.wrap.classList.toggle('compacto',L3.compacto);
    if(!L3.ren){
      if(L3.iniciando) return L3.iniciando;
      L3.iniciando=(async()=>{
        L3.wrap.classList.add('cargando');
        try{ L3.three=await cargarThree(); }
        catch(e){ L3.wrap.classList.remove('cargando'); L3.wrap.querySelector('.l3-capa').innerHTML='<div class="empty" style="padding:40px">No se pudo cargar la vista 3D. Revisa tu conexión y vuelve a intentarlo.</div>'; L3.iniciando=null; return; }
        const T=L3.three;
        try{ L3.ren=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}); }
        catch(e){ L3.wrap.classList.remove('cargando'); L3.wrap.querySelector('.l3-capa').innerHTML='<div class="empty" style="padding:40px">Este equipo no puede mostrar 3D.</div>'; return; }
        L3.ren.setPixelRatio(Math.min(2,window.devicePixelRatio||1)); L3.ren.shadowMap.enabled=true; L3.ren.shadowMap.type=T.PCFSoftShadowMap; L3.ren.toneMapping=T.ACESFilmicToneMapping; L3.ren.toneMappingExposure=.92;
        L3.wrap.insertBefore(L3.ren.domElement,L3.wrap.firstChild); L3.wrap.classList.remove('cargando');
        eventos(); reconstruir();
        clearInterval(L3.timer); L3.timer=setInterval(()=>{ if(!document.hidden) pintar(); },30000);
      })();
      await L3.iniciando; L3.iniciando=null; return;
    }
    const nuevo=planoActual(); if(!L3.plano||L3.firma!==firmaPlano(nuevo)) reconstruir(); else { L3.plano=nuevo; camara(); pintar(); }
  }
  L3.mostrar=async function(on){
    L3.borrador=null;
    L3.grande=L3.on=!!on;
    const caja=document.getElementById('local3d');
    document.getElementById('p-agenda').classList.toggle('ag-modo-local',L3.grande);
    document.querySelectorAll('.ag-vista button').forEach(b=>b.classList.toggle('on',(b.dataset.v==='local')===L3.grande));
    if(!L3.grande){ caja.hidden=true; renderAgenda(); return; }
    caja.hidden=false;
    await montar(document.getElementById('l3-host-grande'),false);
  };
  // Al costado de la agenda, en pantallas anchas.
  L3.enAgenda=()=>{ const h=document.getElementById('l3-host-agenda'); if(L3.grande||!h||!h.offsetParent) return; montar(h,true); };
  L3.enConfig=()=>{ const h=document.getElementById('l3-host-config'); if(!h||!h.offsetParent) return; montar(h,true); };
  L3.enInicio=()=>{ if(L3.borrador){ L3.borrador=null; } const h=document.getElementById('l3-host-inicio'); if(!h||!h.offsetParent) return; montar(h,true); };
  L3.actualizar=()=>{ if(visible()) pintar(); };
  L3.estadoDe=estadoDe; L3.planoActual=planoActual;
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) L3.actualizar(); });
})();
