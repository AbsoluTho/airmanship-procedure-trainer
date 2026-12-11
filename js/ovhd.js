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
   (blank panels: null picture). Each column is one width and its panels sit edge to edge at their own proportions, so the frames,
   screws and border lines meet; the blank plates take up the rest (columns end level: the sides at one height, the centre lower). The F/O wiper panel: the CAPT one's plate mirrored, its knob and RAIN RPLNT swapped sides (text kept) */
const OV_RECTS={pa:[280.0,115.0,430.0,105.0],adirs:[280.0,220.0,430.0,297.7],blankl:[280.0,517.6,430.0,110.0],fctl1:[280.0,627.6,430.0,106.9],evac:[280.0,734.5,430.0,105.0],emerelec:[280.0,839.5,430.0,113.9],gpws:[280.0,953.3,430.0,103.0],rcdr:[280.0,1056.4,430.0,87.8],oxy:[280.0,1144.1,430.0,118.3],calls:[280.0,1262.5,430.0,98.6],wiper:[280.0,1361.1,430.0,118.9],
  blankc:[710.0,115.0,1035.0,174.0],fire:[710.0,289.0,1035.0,171.0],hyd:[710.0,460.0,1035.0,158.1],fuel:[710.0,618.1,1035.0,147.1],elec:[710.0,765.2,1035.0,242.7],aircond:[710.0,1007.8,1035.0,260.1],antiice:[710.0,1268.0,593.8,116.8],press:[1303.8,1268.0,441.2,116.8],extlt:[710.0,1384.8,459.8,195.2],apu:[1169.8,1384.8,113.8,195.2],intlt:[1283.6,1384.8,461.4,99.7],signs:[1283.6,1484.4,461.4,95.6],
  acp3:[1745.0,95.0,425.0,200.6],blankr1:[1745.0,295.6,425.0,205.0],blankr2:[1745.0,500.5,425.0,260.9],fctl2:[1745.0,761.4,425.0,103.7],cargovent:[1745.0,865.1,425.0,153.4],cargosmoke:[1745.0,1018.5,425.0,117.6],vent:[1745.0,1136.1,425.0,110.7],engman:[1745.0,1246.8,425.0,115.7],wiper2:[1745.0,1362.4,425.0,117.6]};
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
