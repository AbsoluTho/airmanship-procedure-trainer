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
   all three ending level, so the wipers and the EXT LT, APU, INT LT and SIGNS panels share one bottom line. The pictures are trimmed at the sides to their own frames (the rail screws of the neighbours cut off); red guard tabs of the panel above, along a top edge, are painted out rather than cut, so no label is lost.
   The F/O wiper panel: the CAPT one's plate mirrored, its knob and RAIN RPLNT swapped sides (text kept) */
OVP.wiper2=['img/ov-wiper2.webp','WIPER (F/O)',664,185];
const OV_COLS=[{x:280,w:430,y:115,bottom:1480,items:['pa','adirs',['blank',1],'fctl1','evac','emerelec','gpws','rcdr','oxy','calls','wiper']},
  {x:1745,w:425,y:95,bottom:1480,items:['acp3',['blank',0.44],['blank',0.56],'fctl2','cargovent','cargosmoke','vent','engman','wiper2']},
  {x:710,w:1035,y:115,bottom:1480,items:[['blank',1],'fire','hyd','fuel','elec','aircond',['row','antiice','press'],['lower']]}];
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

/* ================= overhead lights and pushbuttons =================
   Each working panel lists its controls in picture pixels: a pushbutton square (x, y, size) with its upper legend (FAULT, AVAIL...)
   and lower legend (OFF, ON, ALTN...) when lit, and what a press does. Drawn as an SVG over the picture (on the large panel and on the
   map), so the lights scale with it; on the large panel the squares can be pressed. Lights need power (DC), except EXT PWR AVAIL. */
const LC={w:'#f4f6f8',a:'#ffa21a',g:'#3dff6a',b:'#3fd6ff'};
const pbS=(k,x,y,up,lo,s)=>({k,x,y,s:s||57,up,lo});
const OVL={
  elec:{ctl:[
    pbS('comm',77,19,()=>null,()=>!OH.comm&&['OFF','w']),
    pbS('galy',77,89,()=>null,()=>!OH.galy&&['OFF','w']),
    pbS('gen1',191,182,()=>OH.gen1&&!EL.g1&&['FAULT','a'],()=>!OH.gen1&&['OFF','w']),
    pbS('apuGen',376,182,()=>OH.apuGen&&!!(S.elec&&S.elec.apuRun)&&!EL.apu&&['FAULT','a'],()=>!OH.apuGen&&['OFF','w']),
    pbS('bat1',457,26,()=>null,()=>!OH.bat1&&['OFF','w']),
    pbS('bat2',516,26,()=>null,()=>!OH.bat2&&['OFF','w']),
    pbS('busTie',516,145,()=>null,()=>!OH.busTie&&['OFF','w']),
    pbS('ext',653,182,()=>EL.gpu&&!EL.ext&&['AVAIL','g',true],()=>EL.ext&&['ON','b',true]),
    pbS('essAltn',743,51,()=>null,()=>OH.essAltn&&['ALTN','w']),
    pbS('gen2',842,182,()=>OH.gen2&&!EL.g2&&['FAULT','a'],()=>!OH.gen2&&['OFF','w'])],
   disp:[[324,42,86,23,()=>EL.batV&&EL.batV[0]],[618,42,82,23,()=>EL.batV&&EL.batV[1]]],
   press:k=>{if(k==='ext'){if(!EL.gpu)return;OH.ext=!OH.ext}else OH[k]=!OH[k]}},
  /* APU: MASTER SW (ON blue, FAULT), START (ON blue, AVAIL green) */
  apu:{ctl:[pbS('master',71,93,()=>null,()=>APU.master&&['ON','b'],105),
    pbS('start',71,238,()=>APU.avail&&['AVAIL','g'],()=>APU.start&&!APU.avail&&['ON','b'],105)],
   press:k=>{if(k==='master')apuMaster();else apuStart()}},
  /* ADIRS: IR and ADR pushbuttons (OFF white, FAULT amber) of ADIRU 1, 3, 2 (left to right), the mode selectors OFF / NAV / ATT, ON BAT */
  adirs:{ctl:[[0,87],[2,285],[1,483]].flatMap(([u,x])=>[pbS('ir'+u,x,125,()=>ADU[u].st==='off'&&ADU[u].sel!=='OFF'&&['FAULT','a'],()=>ADU[u].irOff&&['OFF','w'],85),
      pbS('adr'+u,x,371,()=>null,()=>ADU[u].adrOff&&['OFF','w'],85)]),
   knobs:[[0,129],[2,327],[1,525]].map(([u,x])=>['sel'+u,x,302,54,()=>({OFF:0,NAV:55,ATT:110})[ADU[u].sel],ADK]),
   lamps:[[270,37,112,51,()=>adirsOnBat()&&['ON BAT','a'],['ON BAT','a']]],
   press:k=>{const m=k.match(/^(ir|adr)(\d)$/);if(m){const u=ADU[+m[2]];u[m[1]+'Off']=!u[m[1]+'Off'];return}
     const q=k.match(/^sel(\d):(-?1)$/);if(q)adirsSel(+q[1],+q[2])}},
  /* FUEL: tank pumps (FAULT amber, OFF white), MODE SEL (FAULT, MAN white), X FEED (OPEN green, ON white) */
  fuel:{ctl:[['l1',139],['l2',229],['c1',419],['c2',614],['r1',797],['r2',892]].map(([k,x])=>pbS('fp'+k,x,83,()=>pumpFault(k)&&['FAULT','a'],()=>!OH['fp'+k]&&['OFF','w'])).concat([
      pbS('fuelMan',514,83,()=>modeFault()&&['FAULT','a'],()=>OH.fuelMan&&['MAN','w']),
      pbS('xfeed',514,13,()=>xfeedOpen()&&['OPEN','g'],()=>OH.xfeed&&['ON','w'])]),
   press:k=>{OH[k]=!OH[k]}},
  /* EXT LT: toggle switches (top to bottom positions); the EMER EXIT LT OFF light; INT LT: ICE IND, DOME, ANN LT (TEST lights every annunciator) */
  extlt:{tog:[['strobe',100,88,['ON','AUTO','OFF']],['beacon',242,88,['ON','OFF']],['wing',395,88,['ON','OFF']],['nav',562,88,['2','1','OFF']],
     ['rwy',112,220,['ON','OFF']],['landL',260,220,['ON','OFF','RETRACT']],['landR',415,220,['ON','OFF','RETRACT']],['nose',565,220,['T.O','TAXI','OFF']]],ctl:[],press:k=>ovTog('extlt',k)},
  signs:{tog:[['belts',88,78,['ON','OFF']],['smoke',210,78,['ON','AUTO','OFF']],['emer',490,82,['ON','ARM','OFF']]],
   ctl:[],lamps:[[333,68,61,24,()=>OH.emer==='OFF'&&['OFF','a'],['OFF','a']]],press:k=>ovTog('signs',k)},   /* EMER EXIT LT OFF: an annunciator, not a pushbutton */
  intlt:{tog:[['ice',235,88,['ON','OFF']],['dome',362,88,['BRT','DIM','OFF']],['ann',522,88,['TEST','BRT','DIM']]],ctl:[],press:k=>ovTog('intlt',k)},
  /* AIR COND: PACK 1 / 2, ENG 1 / 2 BLEED (OFF white), APU BLEED (ON blue), RAM AIR (ON blue), HOT AIR (OFF); PACK FLOW and X BLEED selectors */
  aircond:{ctl:[pbS('pack1',65,128,()=>null,()=>!OH.pack1&&['OFF','w']),pbS('eb1',193,200,()=>null,()=>!OH.eb1&&['OFF','w']),
     pbS('ram',360,200,()=>null,()=>OH.ram&&['ON','b'],60),pbS('apuBleed',515,199,()=>null,()=>OH.apuBleed&&['ON','b']),
     pbS('hotAir',931,45,()=>null,()=>!OH.hotAir&&['OFF','w']),pbS('pack2',971,129,()=>null,()=>!OH.pack2&&['OFF','w']),pbS('eb2',841,200,()=>null,()=>!OH.eb2&&['OFF','w'])],
   knobs:[['packFlow',118,82,34,()=>({LO:-55,NORM:0,HI:55})[OH.packFlow],'img/ov-packflow-knob.webp'],['xbleed',711,234,37,()=>({SHUT:-55,AUTO:0,OPEN:55})[OH.xbleed],'img/ov-xbleed-knob.webp']],
   press:k=>{const q=k.match(/^(packFlow|xbleed):(-?1)$/);if(q){const o=q[1]==='packFlow'?['LO','NORM','HI']:['SHUT','AUTO','OPEN'],i=o.indexOf(OH[q[1]]);OH[q[1]]=o[Math.max(0,Math.min(2,i+ +q[2]))];return}OH[k]=!OH[k]}},
  /* HYD: ENG 1 / 2 PUMP, BLUE ELEC PUMP, PTU (FAULT amber, OFF white), YELLOW ELEC PUMP (FAULT, ON blue) */
  hyd:{ctl:[pbS('hg',183,98,()=>OH.hg&&!HYD.pumps?.g&&['FAULT','a'],()=>!OH.hg&&['OFF','w']),pbS('hb',512,83,()=>OH.hb&&HYD.p.b<1450&&(EL.ac1||EL.ac2)&&HYD.pumps&&(engRunN(1)||engRunN(2))&&!HYD.pumps.b&&['FAULT','a'],()=>!OH.hb&&['OFF','w']),
     pbS('ptu',683,53,()=>null,()=>!OH.ptu&&['OFF','w']),pbS('hy',843,98,()=>OH.hy&&!HYD.pumps?.y&&['FAULT','a'],()=>!OH.hy&&['OFF','w']),
     pbS('hye',961,90,()=>null,()=>OH.hye&&['ON','b'])],press:k=>{OH[k]=!OH[k]}}};
/* ANN LT TEST legends where they are not FAULT / OFF ('T': none) */
{const TT={ram:['T',['ON','b']],hye:[['FAULT','a'],['ON','b']],ext:[['AVAIL','g'],['ON','b']],master:[['FAULT','a'],['ON','b']],start:[['AVAIL','g'],['ON','b']],xfeed:[['OPEN','g'],['ON','w']],apuBleed:[['FAULT','a'],['ON','b']],
  essAltn:[['FAULT','a'],['ALTN','w']],fuelMan:[['FAULT','a'],['MAN','w']]};
  for(const pn in OVL)for(const c of OVL[pn].ctl||[])if(TT[c.k]){c.tu=TT[c.k][0];c.tl=TT[c.k][1]}}
/* legend of a pushbutton: [text, colour, self-powered] */
function ovLeg(x,y,w,h,L){if(!L||L==='T')return'';const[t,c,self]=L;if(!self&&!(EL.pwr&&EL.pwr.ann))return'';
  return`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#101214"/><text x="${x+w/2}" y="${y+h*0.78}" text-anchor="middle" font-family="Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="${h*0.82}" fill="${LC[c]}" style="filter:drop-shadow(0 0 2px ${LC[c]})">${t}</text>`}
function ovSvg(k,live){const P=OVL[k],I=OVP[k];if(!P||!EL.pwr)return'';let s='';
  const tst=OH.ann==='TEST';   /* ANN LT TEST: every annunciator legend on */
  for(const c of P.ctl){const f=c.s/57,ux=c.x+6*f,w=45*f;s+=ovLeg(ux,c.y+9*f,w,16*f,tst?(c.tu||['FAULT','a']):c.up())+ovLeg(ux,c.y+33*f,w,16*f,tst?(c.tl||(c.k==='emerOff'?['OFF','a']:['OFF','w'])):c.lo());
    if(live)s+=`<rect data-ovk="${c.k}" x="${c.x}" y="${c.y}" width="${c.s}" height="${c.s}" fill="transparent"/>`}
  /* toggle switches: the well and the lever at its position (up, centre, down); top half of a switch moves it up, bottom half down */
  for(const[kk,cx,cy,pos]of P.tog||[]){const i=Math.max(0,pos.indexOf(OH[kk])),n=pos.length,dir=n===2?(i===0?-1:1):(i-1);
    s+=`<circle cx="${cx}" cy="${cy}" r="40" fill="url(#ovWell)" stroke="#8b6a44" stroke-width="3"/>`;
    if(dir===0)s+=`<circle cx="${cx}" cy="${cy}" r="10" fill="url(#ovKnob)" stroke="#111" stroke-width="1.5"/>`;
    else{const ey=cy+dir*27;s+=`<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${ey}" stroke="#2a2c2e" stroke-width="12" stroke-linecap="round"/><line x1="${cx}" y1="${cy}" x2="${cx}" y2="${ey}" stroke="url(#ovBat)" stroke-width="8" stroke-linecap="round"/><circle cx="${cx}" cy="${ey}" r="8" fill="url(#ovKnob)" stroke="#111" stroke-width="1.5"/>`}
    if(live)s+=`<rect data-ovk="${kk}:-1" x="${cx-40}" y="${cy-44}" width="80" height="44" fill="transparent"/><rect data-ovk="${kk}:1" x="${cx-40}" y="${cy}" width="80" height="44" fill="transparent"/>`}
  /* rotary selectors: the knob picture turned to its position; on the large panel, left half turns it anticlockwise, right half clockwise */
  for(const[kk,cx,cy,r,ang,src]of P.knobs||[]){s+=`<image href="${src}" x="${cx-r}" y="${cy-r}" width="${2*r}" height="${2*r}" transform="rotate(${ang()} ${cx} ${cy})"/>`;
    if(live)s+=`<rect data-ovk="${kk}:-1" x="${cx-r}" y="${cy-r}" width="${r}" height="${2*r}" fill="transparent"/><rect data-ovk="${kk}:1" x="${cx}" y="${cy-r}" width="${r}" height="${2*r}" fill="transparent"/>`}
  /* annunciator windows (ON BAT) */
  for(const[x,y,w,h,v,tl]of P.lamps||[]){const L=OH.ann==='TEST'?tl:v(),fs=L?Math.min(h*0.72,w/(L[0].length*0.68)):0;if(L&&EL.pwr&&EL.pwr.ann)s+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#101214"/><text x="${x+w/2}" y="${y+h/2+fs*0.36}" text-anchor="middle" font-family="Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="${fs}" fill="${LC[L[1]]}" style="filter:drop-shadow(0 0 2px ${LC[L[1]]})">${L[0]}</text>`}
  for(const[x,y,w,h,v]of P.disp||[]){const n=v();if(n!=null)s+=`<text x="${x+w-14}" y="${y+h-3}" text-anchor="end" font-family="AirbusFCU,monospace" font-size="${h*0.95}" fill="#ff8a1e">${n.toFixed(1)}</text><text x="${x+w-3}" y="${y+h*0.55}" text-anchor="end" font-family="Helvetica Neue,Arial" font-size="${h*0.42}" fill="#ff8a1e">V</text>`}
  return`<svg viewBox="0 0 ${I[2]} ${I[3]}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${P.tog?OV_DEFS:''}${s}</svg>`}
const OV_DEFS='<defs><radialGradient id="ovWell" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#1d1f22"/><stop offset="1" stop-color="#070708"/></radialGradient><radialGradient id="ovKnob" cx="38%" cy="35%" r="70%"><stop offset="0" stop-color="#e9e4d6"/><stop offset="1" stop-color="#77705f"/></radialGradient><linearGradient id="ovBat" x1="0" x2="1"><stop offset="0" stop-color="#5d6064"/><stop offset=".45" stop-color="#d7d9db"/><stop offset="1" stop-color="#6a6d71"/></linearGradient></defs>';
/* a toggle switch moved one position up (-1) or down (+1) */
function ovTog(pn,k){const m=k.match(/^(\w+):(-?1)$/);if(!m)return;const t=OVL[pn].tog.find(x=>x[0]===m[1]),pos=t[3],i=Math.max(0,pos.indexOf(OH[m[1]]));OH[m[1]]=pos[Math.max(0,Math.min(pos.length-1,i+ +m[2]))];
  if(m[1]==='landL'||m[1]==='landR'){OH.landL=OH.landR=OH[m[1]]}}   /* the two landing light switches move together, as a pair */
/* redraw the lights where they changed: on the large panel and on the map */
function ovLights(){for(const k in OVL){const b=$('#ovhdMap [data-ov="'+k+'"]');if(b){let d=b.querySelector('.ovhd-lt');if(!d){d=document.createElement('div');d.className='ovhd-lt';b.appendChild(d)}const h=ovSvg(k,false);if(d._h!==h){d.innerHTML=h;d._h=h}}}
  const lt=$('#ovhdLt');if(lt){const h=OVS.sel&&OVL[OVS.sel]?ovSvg(OVS.sel,true):'';if(lt._h!==h){lt.innerHTML=h;lt._h=h}}}
function ovPress(k){const P=OVL[OVS.sel];if(!P)return;P.press(k);if(typeof elecTick==='function')elecTick();if(typeof refreshAll==='function')refreshAll()}
document.addEventListener('click',e=>{const r=e.target.closest&&e.target.closest('#ovhdLt [data-ovk]');if(r)ovPress(r.dataset.ovk)});
/* COLD & DARK / READY: in the overhead bar */
{const bar=$('.ovhd-bar');if(bar){const b=document.createElement('button');b.type='button';b.className='ovhd-btn';b.id='ovhdCold';
  const lab=()=>{b.textContent=OH.ext||OH.bat1||OH.bat2?'COLD & DARK':'READY';b.title=b.textContent==='READY'?'Batteries and external power on':'Batteries and external power off (EXT PWR AVAIL)'};lab();
  /* COLD & DARK asks first (everything is switched off and the engines stopped); READY applies at once */
  b.addEventListener('click',()=>{if(b.textContent==='READY'){elecSet('ready');lab();return}ovConfirm(b,'Set the cockpit COLD & DARK?','Everything is switched off and the engines are stopped.',()=>{elecSet('cold');lab()})});bar.appendChild(b);setInterval(lab,500)}}
/* a small confirmation box under a bar button: CANCEL / CONFIRM (Escape cancels) */
function ovConfirm(btn,title,text,yes){let d=$('#ovhdAsk');if(d)d.remove();d=document.createElement('div');d.id='ovhdAsk';d.className='ovhd-ask';d.setAttribute('role','alertdialog');
  d.innerHTML=`<b>${title}</b><span>${text}</span><div><button type="button" class="ovhd-btn" data-a="no">CANCEL</button><button type="button" class="ovhd-btn ask-yes" data-a="yes">CONFIRM</button></div>`;
  const deck=$('#deck');deck.appendChild(d);const r=btn.getBoundingClientRect(),q=deck.getBoundingClientRect();d.style.left=Math.max(4,Math.min(q.width-d.offsetWidth-4,r.left-q.left+r.width/2-d.offsetWidth/2))+'px';d.style.top=(r.bottom-q.top+6)+'px';
  const close=()=>{d.remove();removeEventListener('keydown',esc)},esc=e=>{if(e.key==='Escape')close()};addEventListener('keydown',esc);
  d.querySelector('[data-a="no"]').onclick=close;d.querySelector('[data-a="yes"]').onclick=()=>{close();yes()};d.querySelector('[data-a="no"]').focus()}
