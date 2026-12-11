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
/* the forward overhead, three columns from top to bottom (rows of the centre column with two panels side by side) */
const OV_COLS=[[676,['adirs','fctl1','evac','emerelec','gpws','rcdr','oxy','calls','wiper']],
  [1126,['fire','hyd','fuel','elec','aircond',['antiice','press'],['extlt','apu'],['signs','intlt']]],
  [676,['fctl2','cargosmoke','vent','engman','pa','cargovent','acp3']]];
const OVS={open:false,sel:null};
/* positions on the map in picture units: every panel in its column, a pair sharing the column width at one height */
function ovLayout(){const L={};let x=0,H=0;
  for(const[w,items]of OV_COLS){let y=0;
    for(const it of items){if(Array.isArray(it)){const asp=it.map(k=>OVP[k][2]/OVP[k][3]),h=w/asp.reduce((a,b)=>a+b,0);let xx=x;
        it.forEach((k,i)=>{L[k]=[xx,y,asp[i]*h,h];xx+=asp[i]*h});y+=h}
      else{const h=w*OVP[it][3]/OVP[it][2];L[it]=[x,y,w,h];y+=h}}
    H=Math.max(H,y);x+=w}
  return{L,W:x,H}}
function ovBuild(){const deck=$('#deck');if(!deck||$('#ovhd'))return;const{L,W,H}=ovLayout(),pc=(v,t)=>(v/t*100).toFixed(3)+'%';
  /* the bar above the FCU: OVHD opens (or closes) the map; FCU puts the chosen panel away */
  const bar=document.createElement('div');bar.className='ovhd-bar';
  bar.innerHTML='<button type="button" class="ovhd-btn" id="ovhdOpen" title="Overhead panel">OVHD ▾</button><button type="button" class="ovhd-btn" id="ovhdFcu" title="Put the panel away: back to the FCU" hidden>FCU ▴</button>';
  deck.insertBefore(bar,deck.firstChild);
  const pn=document.createElement('div');pn.className='ovhd-pnl';pn.id='ovhdSel';pn.hidden=true;
  pn.innerHTML='<div class="ovhd-selin"><img id="ovhdSelImg" alt=""><div class="ovhd-lt" id="ovhdLt"></div></div>';deck.appendChild(pn);
  const o=document.createElement('div');o.className='ovhd';o.id='ovhd';o.setAttribute('aria-label','Overhead panel');o.setAttribute('aria-hidden','true');
  o.innerHTML='<div class="ovhd-mapw"><div class="ovhd-map" id="ovhdMap" style="aspect-ratio:'+W.toFixed(0)+'/'+H.toFixed(0)+'">'+
    Object.keys(L).map(k=>{const r=L[k];return'<button type="button" class="ovhd-p" data-ov="'+k+'" title="'+OVP[k][1]+'" style="left:'+pc(r[0],W)+';top:'+pc(r[1],H)+';width:'+pc(r[2],W)+';height:'+pc(r[3],H)+'"><img src="'+OVP[k][0]+'" alt="'+OVP[k][1]+'"></button>'}).join('')+
    '</div></div>';
  deck.appendChild(o);
  $('#ovhdOpen').addEventListener('click',()=>ovOpen(!OVS.open));$('#ovhdFcu').addEventListener('click',()=>{ovOpen(false);ovSel(null)});
  $('#ovhdMap').addEventListener('click',e=>{const b=e.target.closest('[data-ov]');if(b){ovSel(b.dataset.ov);ovOpen(false)}});
  pn.addEventListener('click',e=>{if(e.target.id==='ovhdSelImg'&&typeof ovPanelClick==='function')ovPanelClick(OVS.sel,e)});
  addEventListener('resize',ovFit);new ResizeObserver(ovFit).observe(deck)}
/* the map rolls down over the flying section; tapping a panel rolls it back up, leaving that panel in the FCU's place */
function ovOpen(on){OVS.open=on;const o=$('#ovhd');if(!o)return;o.classList.toggle('on',on);o.setAttribute('aria-hidden',on?'false':'true');
  $('#ovhdOpen').textContent=on?'OVHD ▴':'OVHD ▾';$('#ovhdOpen').classList.toggle('on',on)}
function ovSel(k){OVS.sel=k;const s=$('#ovhdSel');if(!s)return;s.hidden=!k;$('#ovhdFcu').hidden=!k;
  document.querySelectorAll('#ovhdMap [data-ov]').forEach(b=>b.classList.toggle('sel',b.dataset.ov===k));
  if(k){const p=OVP[k],im=$('#ovhdSelImg');im.src=p[0];im.alt=p[1]+' panel';$('#ovhdSel .ovhd-selin').style.aspectRatio=p[2]+'/'+p[3];ovFit()}}
/* the panel covers the FCU row at least; a tall one (ADIRS, APU) grows down over the PFD and ND, up to 60 % of the deck */
function ovFit(){const s=$('#ovhdSel'),g=$('#deck .glare'),d=$('#deck');if(!s||!g||!d||!OVS.sel)return;const p=OVP[OVS.sel],w=d.clientWidth,gh=g.offsetHeight;
  const h=Math.max(gh,Math.min(w*p[3]/p[2],d.clientHeight*0.6));s.style.top=g.offsetTop+'px';s.style.height=h+'px'}
ovBuild();
