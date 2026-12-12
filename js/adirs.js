'use strict';
/* ================= ADIRS (A320neo, FCOM DSC-34 concepts, simplified) =================
   Three ADIRUs, each with its mode selector OFF / NAV / ATT and its IR and ADR pushbuttons (OFF white, FAULT amber).
   OFF to NAV: the ADR comes up at once; the IR aligns (the time grows with latitude: about 5 min at the equator, 10 min near 73°);
   the ON BAT light comes on for the first seconds of the alignment (self test) and whenever the ADIRS are supplied by the batteries alone.
   ATT: attitude only, after about 30 s. OFF: the IR and ADR are lost; back to NAV starts a full alignment.
   ECAM memo: IRS IN ALIGN X MN (green) while an IR aligns. Power: AC ESS (ADIRU 1), AC BUS 2 (2 and 3), backed by the batteries. */
const ADK='img/ov-adirs-knob.webp';
const ADU=[1,2,3].map(()=>({sel:'NAV',irOff:false,adrOff:false,st:'nav',t0:0,tEnd:0,onBatTo:0}));
function adirsAlignS(){const o=typeof orig==='function'?orig():null,lat=o&&DB.apt[o]?Math.abs(DB.apt[o].pos[0]):25;return 300+300*Math.pow(Math.min(73,lat)/73,2)}
function adirsTick(){const now=performance.now()/1000,pw=typeof EL!=='undefined'&&(EL.dcBat||EL.acEss);
  ADU.forEach(u=>{if(u.sel==='OFF'||!pw){u.st='off';return}
    if(u.st==='off'){u.t0=now;u.onBatTo=now+5;if(u.sel==='NAV'){u.st='align';u.tEnd=now+adirsAlignS()}else{u.st='attalign';u.tEnd=now+30}}
    if(u.st==='align'&&now>=u.tEnd)u.st='nav';if(u.st==='attalign'&&now>=u.tEnd)u.st='att';
    if(u.sel==='ATT'&&(u.st==='nav'||u.st==='align')){u.st='attalign';u.tEnd=now+30}   /* to ATT: attitude after about 30 s */
    if(u.sel==='NAV'&&(u.st==='att'||u.st==='attalign')){u.st='align';u.t0=now;u.tEnd=now+adirsAlignS()}})}
const irOk=i=>{const u=ADU[i];return(u.st==='nav'||u.st==='att')&&!u.irOff};
const adrOk=i=>{const u=ADU[i];return u.st!=='off'&&!u.adrOff};
/* all three IRs in NAV: the MCDU IRS pages show them aligned */
function irsDone(){return ADU.every(u=>u.st==='nav')}
/* minutes left of the longest alignment (for the ECAM memo), or null */
function irsAlignMin(){const now=performance.now()/1000,a=ADU.filter(u=>u.st==='align');if(!a.length)return null;return Math.max(...a.map(u=>(u.tEnd-now)/60))}
/* ON BAT: some ADIRU on and no AC to it (batteries only), or the first seconds of an alignment */
function adirsOnBat(){const now=performance.now()/1000,ac=typeof EL!=='undefined'&&EL.acEss;return ADU.some(u=>u.st!=='off'&&(!ac||now<u.onBatTo))}
function adirsSel(i,dir){const o=['OFF','NAV','ATT'],u=ADU[i],j=Math.max(0,Math.min(2,o.indexOf(u.sel)+dir));u.sel=o[j]}
/* COLD & DARK: selectors OFF; READY: NAV and aligned */
function adirsSet(mode){ADU.forEach(u=>{u.sel=mode==='cold'?'OFF':'NAV';u.st=mode==='cold'?'off':'nav';u.irOff=u.adrOff=false;u.onBatTo=0})}
window.__adirs={ADU,done:irsDone,min:irsAlignMin,onBat:adirsOnBat,set:adirsSet};
/* FAST ALIGN (overhead bar, shown while an IR aligns): the alignment completes at once, as if its minutes had gone by */
function adirsFast(){const now=performance.now()/1000;ADU.forEach(u=>{if(u.st==='align'||u.st==='attalign')u.tEnd=now})}
addEventListener('load',()=>{const bar=$('#mcduHome');if(bar&&!$('#ovhdFastAlign')){const b=document.createElement('button');b.type='button';b.className='ovhd-btn du-right';b.id='ovhdFastAlign';b.textContent='FAST ALIGN';b.hidden=true;
  b.title='Complete the IRS alignment now';b.addEventListener('click',()=>{adirsFast();if(typeof elecTick==='function')elecTick()});bar.appendChild(b);
  setInterval(()=>{b.hidden=!ADU.some(u=>u.st==='align'||u.st==='attalign')},500)}});
