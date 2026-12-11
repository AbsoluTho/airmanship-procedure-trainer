'use strict';
/* ================= APU (A320neo, APS 3200; FCOM DSC-49 concepts, timings after FlyByWire, simplified) =================
   MASTER SW ON (DC power needed): ON blue, the air intake flap opens (about 4 s), the ECAM shows the APU page.
   START (with MASTER SW ON): ON blue; the starter turns the APU once the flap is open; N reaches 100 % in about 45 s, the EGT peaking
   near 750 °C on the way and settling near 400 °C. At N 95 %, two seconds later: START ON goes out, AVAIL green (pushbutton and ECAM).
   APU GEN then supplies the AC buses through the BUS TIE (EXT PWR first when it is ON); APU BLEED (AIR COND panel) opens the APU bleed valve.
   MASTER SW OFF: AVAIL goes, the generator and the bleed are lost; the APU runs on for its cooling (60 s if the bleed was used, else 10 s),
   then runs down; the flap closes when it has stopped. */
const APU={master:false,start:false,n:0,egt:null,flap:0,avail:false,tAvail:null,t95:null,cool:0,bleedUsed:0,last:null};
const apuEgtAmb=()=>typeof satC==='function'?satC():25;
function apuTick(){const t=performance.now()/1000,dt=APU.last==null?0:Math.min(1,t-APU.last);APU.last=t;if(APU.egt==null)APU.egt=apuEgtAmb();
  const dc=typeof EL!=='undefined'&&EL.dcBat;
  if(!dc&&APU.n<1){APU.master=false;APU.start=false}   /* no DC power: the ECB is off, the switches do nothing */
  /* the flap opens with MASTER SW (and stays open while the APU turns) */
  APU.flap=Math.max(0,Math.min(1,APU.flap+((APU.master||APU.n>7)?1:-1)*dt/4));
  const run=APU.master&&APU.start&&APU.flap>=1;
  if(!APU.master&&APU.cool>0){APU.cool-=dt}   /* cooling run after MASTER SW OFF */
  const spin=run||(APU.n>0&&!APU.master&&APU.cool>0&&APU.n>=95)||(APU.master&&APU.n>=95);
  if(spin&&APU.n<100){const r=APU.n<20?1.6:APU.n<60?2.6:APU.n<95?2.4:1.5;APU.n=Math.min(100,APU.n+r*dt)}
  else if(!spin&&APU.n>0){APU.n=Math.max(0,APU.n-(APU.n>50?3.5:2.5)*dt)}
  /* EGT: light-off near 15 %, a peak near 750 °C around 50 %, then about 400 °C at 100 % */
  const amb=apuEgtAmb(),tg=APU.n<12?amb:APU.n<50&&spin?amb+(APU.n-12)/38*(750-amb):spin?750-(APU.n-50)/50*350:amb+APU.n*3;
  APU.egt+=Math.max(-30*dt,Math.min(60*dt,tg-APU.egt));
  if(APU.n>=95&&APU.master){if(APU.t95==null)APU.t95=t;if(!APU.avail&&t-APU.t95>=2){APU.avail=true;APU.tAvail=t;APU.start=false}}
  else{APU.t95=APU.n>=95?APU.t95:null;if(!APU.master)APU.avail=false}
  if(APU.avail&&typeof OH!=='undefined'&&OH.apuBleed)APU.bleedUsed=t;
  if(APU.n<1&&!APU.master){APU.n=0;APU.start=false}}
function apuMaster(){if(!(typeof EL!=='undefined'&&EL.dcBat))return;APU.master=!APU.master;
  if(!APU.master){APU.start=false;if(APU.n>0)APU.cool=performance.now()/1000-APU.bleedUsed<60?60:10;APU.avail=false}}
function apuStart(){if(!APU.master||APU.avail)return;APU.start=true}
const apuBleedOpen=()=>APU.avail&&typeof OH!=='undefined'&&!!OH.apuBleed;
window.__apu=APU;
