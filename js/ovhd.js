'use strict';
/* ================= OVERHEAD PANEL =================
   The overhead rolls down over the flying section (FCU, EFIS, PFD and ND): the whole forward overhead as a map of its panels,
   and the panel chosen on it shown large in the FCU's place, above the map. Looking up, not down: the ECAM and the MCDU stay.
   Panel pictures: FlyByWire A32NX documentation (flight deck, overhead panel), the A320neo of FlyByWire.
   Lights and switches are added system by system on top of these pictures. */
const OVP={   /* key: [picture, name, width, height] (pixels of the picture) */
  adirs:['img/ov-adirs.webp','ADIRS',676,468],fctl1:['img/ov-fctl1.webp','FLT CTL 1',676,168],evac:['img/ov-evac.webp','EVAC',676,165],
  emerelec:['img/ov-emerelec.webp','EMER ELEC PWR',676,179],gpws:['img/ov-gpws.webp','GPWS',676,162],rcdr:['img/ov-rcdr.webp','RCDR',676,138],
  oxy:['img/ov-oxy.webp','OXYGEN',676,186],calls:['img/ov-calls.webp','CALLS',676,155],wiper:['img/ov-wiper.webp','WIPER',676,187],
  fire:['img/ov-fire.webp','FIRE',1126,186],hyd:['img/ov-hyd.webp','HYD',1126,172],fuel:['img/ov-fuel.webp','FUEL',1126,160],
  elec:['img/ov-elec.webp','ELEC',1126,264],aircond:['img/ov-aircond.webp','AIR COND',1126,283],antiice:['img/ov-antiice.webp','ANTI ICE',676,133],
  press:['img/ov-press.webp','CABIN PRESS',676,179],extlt:['img/ov-extlt.webp','EXT LT',676,287],apu:['img/ov-apu.webp','APU',225,386],
  signs:['img/ov-signs.webp','SIGNS',676,140],intlt:['img/ov-intlt.webp','INT LT',676,146],
  fctl2:['img/ov-fctl2.webp','FLT CTL 2',676,165],cargosmoke:['img/ov-cargosmoke.webp','CARGO SMOKE',676,187],vent:['img/ov-vent.webp','VENTILATION',676,176],
  engman:['img/ov-engman.webp','ENG MAN START',676,184],pa:['img/ov-pa.webp','PA / COCKPIT DOOR VIDEO',676,165],cargovent:['img/ov-cargovent.webp','CARGO VENT',676,244],
  acp3:['img/ov-acp3.webp','3rd ACP',676,319]};
/* the forward overhead as it is laid out (FlyByWire A32NX flight deck view): x, y, width, height of every panel
   (blank panels: null picture). The F/O wiper panel: the CAPT one's plate mirrored, its knob and RAIN RPLNT swapped sides (text kept) */
const OV_RECTS={pa:[280,115,430,130],adirs:[280,245,430,295],blankl:[280,545,430,75],fctl1:[280,625,430,110],evac:[280,740,430,100],
  emerelec:[280,845,430,105],gpws:[280,955,430,100],rcdr:[280,1058,430,82],oxy:[280,1140,430,100],calls:[280,1240,430,95],wiper:[280,1335,430,145],
  blankc:[715,115,1035,140],fire:[715,255,1035,180],hyd:[715,440,1035,150],fuel:[715,595,1035,140],elec:[715,740,1035,235],aircond:[715,980,1035,250],
  antiice:[715,1235,590,110],press:[1305,1235,445,110],extlt:[715,1350,450,230],apu:[1165,1350,115,230],intlt:[1280,1350,470,90],signs:[1280,1440,470,140],
  acp3:[1755,95,425,210],blankr1:[1755,310,425,190],blankr2:[1755,505,425,240],fctl2:[1755,750,425,105],cargovent:[1755,860,425,155],
  cargosmoke:[1755,1015,425,115],vent:[1755,1135,425,95],engman:[1755,1235,425,110],wiper2:[1755,1345,425,135]};
OVP.wiper2=['img/ov-wiper2.webp','WIPER (F/O)',676,187];
const OVS={open:false,sel:null};
function ovLayout(){const L={};let x0=1e9,y0=1e9,x1=0,y1=0;
  for(const k in OV_RECTS){const r=OV_RECTS[k];x0=Math.min(x0,r[0]);y0=Math.min(y0,r[1]);x1=Math.max(x1,r[0]+r[2]);y1=Math.max(y1,r[1]+r[3])}
  for(const k in OV_RECTS){const r=OV_RECTS[k];L[k]=[r[0]-x0,r[1]-y0,r[2],r[3]]}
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
  const h=Math.max(gh,Math.min(w*p[3]/p[2],d.clientHeight*0.6));s.style.top=g.offsetTop+'px';s.style.height=h+'px'}
ovBuild();
