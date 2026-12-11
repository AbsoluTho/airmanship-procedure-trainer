'use strict';
/* ================= OVERHEAD PANEL =================
   The overhead rolls down over the flying section (FCU, EFIS, PFD and ND): the whole forward overhead as a map of its panels,
   and the panel chosen on it shown large in the FCU's place, above the map. Looking up, not down: the ECAM and the MCDU stay.
   Panel pictures: FlyByWire A32NX documentation (flight deck, overhead panel), the A320neo of FlyByWire.
   Lights and switches are added system by system on top of these pictures. */
const OVP={   /* key: [picture, name, width, height] (pixels of the picture) */
  adirs:['img/ov-adirs.webp','ADIRS',652,466],fctl1:['img/ov-fctl1.webp','FLT CTL 1',652,166],evac:['img/ov-evac.webp','EVAC',652,163],
  emerelec:['img/ov-emerelec.webp','EMER ELEC PWR',652,177],gpws:['img/ov-gpws.webp','GPWS',652,160],rcdr:['img/ov-rcdr.webp','RCDR',652,136],
  oxy:['img/ov-oxy.webp','OXYGEN',652,184],calls:['img/ov-calls.webp','CALLS',652,153],wiper:['img/ov-wiper.webp','WIPER',664,185],
  fire:['img/ov-fire.webp','FIRE',1086,184],hyd:['img/ov-hyd.webp','HYD',1086,170],fuel:['img/ov-fuel.webp','FUEL',1086,158],
  elec:['img/ov-elec.webp','ELEC',1086,262],aircond:['img/ov-aircond.webp','AIR COND',1086,281],antiice:['img/ov-antiice.webp','ANTI ICE',652,131],
  press:['img/ov-press.webp','CABIN PRESS',652,177],extlt:['img/ov-extlt.webp','EXT LT',652,285],apu:['img/ov-apu.webp','APU',217,384],
  signs:['img/ov-signs.webp','SIGNS',652,138],intlt:['img/ov-intlt.webp','INT LT',652,144],
  fctl2:['img/ov-fctl2.webp','FLT CTL 2',652,163],cargosmoke:['img/ov-cargosmoke.webp','CARGO SMOKE',652,185],vent:['img/ov-vent.webp','VENTILATION',652,174],
  engman:['img/ov-engman.webp','ENG MAN START',652,182],pa:['img/ov-pa.webp','PA / COCKPIT DOOR VIDEO',652,163],cargovent:['img/ov-cargovent.webp','CARGO VENT',652,242],
  acp3:['img/ov-acp3.webp','3rd ACP',652,317]};
/* the forward overhead as it is laid out (FlyByWire A32NX flight deck view): three columns, each one width, its panels edge to edge
   at their own proportions so that frames, screws and border lines meet; blank plates (no picture) take up the rest, the side columns
   ending level and the centre lower. The pictures are trimmed at the sides to their own frames (the rail screws of the neighbours cut off); red guard tabs of the panel above, along a top edge, are painted out rather than cut, so no label is lost.
   The F/O wiper panel: the CAPT one's plate mirrored, its knob and RAIN RPLNT swapped sides (text kept) */
OVP.wiper2=['img/ov-wiper2.webp','WIPER (F/O)',664,185];
const OV_COLS=[{x:280,w:430,y:115,bottom:1480,items:['pa','adirs',['blank',1],'fctl1','evac','emerelec','gpws','rcdr','oxy','calls','wiper']},
  {x:1745,w:425,y:95,bottom:1480,items:['acp3',['blank',0.44],['blank',0.56],'fctl2','cargovent','cargosmoke','vent','engman','wiper2']},
  {x:710,w:1035,y:115,bottom:1580,items:[['blank',1],'fire','hyd','fuel','elec','aircond',['row','antiice','press'],['lower']]}];
const OVS={open:false,sel:null};
function ovLayout(){const L={},asp=k=>OVP[k][2]/OVP[k][3];let nb=0;
  for(const c of OV_COLS){const{x,w}=c;
    /* centre bottom block: EXT LT, APU, then INT LT over SIGNS, all one height */
    const lowerH=w/(asp('extlt')+asp('apu')+1/(1/asp('intlt')+1/asp('signs')));
    const hOf=it=>typeof it==='string'?w/asp(it):it[0]==='row'?w/(asp(it[1])+asp(it[2])):it[0]==='lower'?lowerH:0;
    const fixed=c.items.reduce((a,it)=>a+hOf(it),0),wb=c.items.filter(it=>it[0]==='blank').reduce((a,it)=>a+it[1],0),free=c.bottom-c.y-fixed;
    let y=c.y;
    for(const it of c.items){
      if(typeof it==='string'){L[it]=[x,y,w,hOf(it)];y+=hOf(it);continue}
      if(it[0]==='blank'){const h=free*it[1]/wb;L['blank'+(nb++)]=[x,y,w,h];y+=h;continue}
      if(it[0]==='row'){const h=hOf(it),w1=asp(it[1])*h;L[it[1]]=[x,y,w1,h];L[it[2]]=[x+w1,y,w-w1,h];y+=h;continue}
      if(it[0]==='lower'){const H=lowerH,we=asp('extlt')*H,wa=asp('apu')*H,wr=w-we-wa,hi=wr/asp('intlt');
        L.extlt=[x,y,we,H];L.apu=[x+we,y,wa,H];L.intlt=[x+we+wa,y,wr,hi];L.signs=[x+we+wa,y+hi,wr,H-hi];y+=H}}}
  let x0=1e9,y0=1e9,x1=0,y1=0;for(const k in L){const r=L[k];x0=Math.min(x0,r[0]);y0=Math.min(y0,r[1]);x1=Math.max(x1,r[0]+r[2]);y1=Math.max(y1,r[1]+r[3])}
  for(const k in L){const r=L[k];L[k]=[r[0]-x0,r[1]-y0,r[2],r[3]]}
  return{L,W:x1-x0,H:y1-y0}}
function ovBuild(){const deck=$('#deck');if(!deck||$('#ovhd'))return;const{L,W,H}=ovLayout(),pc=(v,t)=>(v/t*100).toFixed(3)+'%';
  /* the bar above the FCU: OVHD opens (or closes) the map; FCU puts the chosen panel away */
  const bar=document.createElement('div');bar.className='ovhd-bar';
  bar.innerHTML='<button type="button" class="ovhd-btn" id="ovhdOpen" title="Overhead panel">OVHD ▾</button><button type="button" class="ovhd-btn" id="ovhdFcu" title="Put the panel away: back to the FCU" hidden>FCU ▴</button>';
  deck.insertBefore(bar,deck.firstChild);
  const pn=document.createElement('div');pn.className='ovhd-pnl';pn.id='ovhdSel';pn.hidden=true;
  pn.innerHTML='<div class="ovhd-selin"><img id="ovhdSelImg" alt=""><div class="ovhd-lt" id="ovhdLt"></div></div>';deck.appendChild(pn);
  const o=document.createElement('div');o.className='ovhd';o.id='ovhd';o.setAttribute('aria-label','Overhead panel');o.setAttribute('aria-hidden','true');
  o.innerHTML='<div class="ovhd-mapw"><div class="ovhd-map" id="ovhdMap">'+
    Object.keys(L).map(k=>{const r=L[k];if(!OVP[k])return'<div class="ovhd-blank" style="left:'+pc(r[0],W)+';top:'+pc(r[1],H)+';width:'+pc(r[2],W)+';height:'+pc(r[3],H)+'"></div>';return'<button type="button" class="ovhd-p" data-ov="'+k+'" title="'+OVP[k][1]+'" style="left:'+pc(r[0],W)+';top:'+pc(r[1],H)+';width:'+pc(r[2],W)+';height:'+pc(r[3],H)+'"><img src="'+OVP[k][0]+'" alt="'+OVP[k][1]+'"></button>'}).join('')+
    '</div></div>';
  deck.appendChild(o);
  $('#ovhdOpen').addEventListener('click',()=>ovOpen(!OVS.open));$('#ovhdFcu').addEventListener('click',()=>{ovOpen(false);ovSel(null)});
  $('#ovhdMap').addEventListener('click',e=>{const b=e.target.closest('[data-ov]');if(b){ovSel(b.dataset.ov);ovOpen(false)}});
  pn.addEventListener('click',e=>{if(e.target.id==='ovhdSelImg'&&typeof ovPanelClick==='function')ovPanelClick(OVS.sel,e)});
  addEventListener('resize',ovFit);new ResizeObserver(ovFit).observe(deck)}
/* the map rolls down over the flying section; tapping a panel rolls it back up, leaving that panel in the FCU's place */
function ovOpen(on){OVS.open=on;const o=$('#ovhd');if(!o)return;ovFitMap();o.classList.toggle('on',on);o.setAttribute('aria-hidden',on?'false':'true');
  $('#ovhdOpen').textContent=on?'OVHD ▴':'OVHD ▾';$('#ovhdOpen').classList.toggle('on',on)}
function ovSel(k){OVS.sel=k;const s=$('#ovhdSel');if(!s)return;s.hidden=!k;$('#ovhdFcu').hidden=!k;
  document.querySelectorAll('#ovhdMap [data-ov]').forEach(b=>b.classList.toggle('sel',b.dataset.ov===k));
  if(k){const p=OVP[k],im=$('#ovhdSelImg');im.src=p[0];im.alt=p[1]+' panel';$('#ovhdSel .ovhd-selin').style.aspectRatio=p[2]+'/'+p[3];ovFit()}}
/* the panel covers the FCU row at least; a tall one (ADIRS, APU) grows down over the PFD and ND, up to 60 % of the deck */
/* the map as large as the flying section allows, its proportions kept */
function ovFitMap(){const m=$('#ovhdMap'),w=m&&m.parentElement;if(!m||!w)return;const{W,H}=ovLayout(),cw=w.clientWidth,ch=w.clientHeight;if(!cw||!ch)return;
  const k=Math.min(cw/W,ch/H);m.style.width=Math.floor(W*k)+'px';m.style.height=Math.floor(H*k)+'px'}
function ovFit(){ovFitMap();const s=$('#ovhdSel'),g=$('#deck .glare'),d=$('#deck');if(!s||!g||!d||!OVS.sel)return;const p=OVP[OVS.sel],w=d.clientWidth,gh=g.offsetHeight;
  const h=Math.max(gh,Math.min(w*p[3]/p[2],d.clientHeight*0.6));s.style.top=g.offsetTop+'px';s.style.height=h+'px';
  /* the picture keeps its proportions inside the frame (never stretched): as large as the frame allows, centred, grey around it */
  const iw=Math.min(w-8,(h-8)*p[2]/p[3]),ih=iw*p[3]/p[2],si=$('#ovhdSel .ovhd-selin');si.style.width=iw+'px';si.style.height=ih+'px'}
ovBuild();
