'use strict';
/* ================= BLEED, PACKS (A320neo, FCOM DSC-36 / DSC-21 concepts, simplified) and HYDRAULICS (DSC-29) =================
   AIR COND panel: PACK FLOW LO / NORM / HI, PACK 1 / 2 (OFF), ENG 1 / 2 BLEED (OFF), APU BLEED (ON), X BLEED SHUT / AUTO / OPEN,
   HOT AIR (OFF), RAM AIR (ON, guarded).
   ENG BLEED valve: open with its pushbutton in and its engine running, closed when the APU bleed valve is open (the APU bleed has priority).
   X BLEED AUTO: open while the APU bleed valve is open; OPEN / SHUT by hand. The APU bleed joins the left (engine 1) side.
   A pack flows with its pushbutton in and bleed air on its side; the pack valves close during an engine start.
   An engine starts only with bleed pressure on its side (APU bleed, the other engine's bleed through the X BLEED, or the HP ground
   air cart of the READY start; COLD & DARK has none, so the APU is needed).
   HYD panel: ENG 1 PUMP (green), BLUE ELEC PUMP (AUTO / OFF), PTU (AUTO / OFF), ENG 2 PUMP (yellow), YELLOW ELEC PUMP (ON).
   GREEN from the engine 1 pump, YELLOW from the engine 2 pump or the yellow electric pump, BLUE from its electric pump (AUTO: with AC
   power once an engine runs, or in flight). The PTU passes pressure between GREEN and YELLOW when they differ by more than 500 PSI;
   on the ground it is inhibited with only one ENG MASTER ON and the parking brake on (first engine start). */
const BLD={p:[0,0],pack:[false,false]};
const HYD={p:{g:0,b:0,y:0},ptu:null,last:null};
const engRunN=n=>typeof flying==='function'&&flying()?FL.eoEng!==n:!!(typeof ENG!=='undefined'&&ENG.e[n-1]&&ENG.e[n-1].st==='run');
const engStarting=()=>typeof ENG!=='undefined'&&ENG.e.some(e=>e.st==='start');
function ebOpen(n){return!!OH['eb'+n]&&engRunN(n)&&!(typeof apuBleedOpen==='function'&&apuBleedOpen())}
function xbOpen(){return OH.xbleed==='OPEN'||(OH.xbleed==='AUTO'&&typeof apuBleedOpen==='function'&&apuBleedOpen())}
/* bleed duct pressure, left (1) and right (2) */
function ductP(n){const apu=typeof apuBleedOpen==='function'&&apuBleedOpen(),x=xbOpen(),e1=ebOpen(1),e2=ebOpen(2);
  const gnd=!!OH.gndAir&&!(typeof flying==='function'&&flying()&&!FL.ground)?36:0;   /* READY: an HP ground air cart connected (both sides); COLD & DARK: none */
  const L=e1?44:apu?38:x&&e2?42:0,R=e2?44:x&&(apu||e1)?(apu?36:42):0;return Math.max(gnd,n===1?L:R)}
const startAir=n=>ductP(n)>=25;
function airTick(){BLD.p=[ductP(1),ductP(2)];BLD.pack=[1,2].map(n=>!!OH['pack'+n]&&BLD.p[n-1]>10&&!engStarting());
  /* hydraulics */
  const t=performance.now()/1000,dt=HYD.last==null?0:Math.min(1,t-HYD.last);HYD.last=t;
  const ac=!!(EL.ac1||EL.ac2),fl=typeof flying==='function'&&flying()&&!FL.ground;
  const pumpG=!!OH.hg&&engN2(1)>20,pumpY=!!OH.hy&&engN2(2)>20,yElec=!!OH.hye&&ac,bElec=!!OH.hb&&ac&&(fl||engRunN(1)||engRunN(2));
  const m1=typeof LV!=='undefined'&&LV.m1,m2=typeof LV!=='undefined'&&LV.m2,park=typeof ACD==='undefined'||ACD.park,inhib=!fl&&!!m1!==!!m2&&park&&!(typeof flying==='function'&&flying());
  const P=HYD.p,dp=P.g-P.y,ptuOk=!!OH.ptu&&!inhib;HYD.ptu=ptuOk&&Math.abs(dp)>500?(dp>0?'G2Y':'Y2G'):(ptuOk&&HYD.ptu&&Math.abs(dp)>150?HYD.ptu:null);
  const tgt={g:pumpG?3000:HYD.ptu==='Y2G'?2900:0,b:bElec?3000:0,y:pumpY||yElec?3000:HYD.ptu==='G2Y'?2900:0};
  for(const k in P){P[k]+=Math.max(-900*dt,Math.min(1500*dt,tgt[k]-P[k]));P[k]=Math.max(0,P[k])}
  HYD.pumps={g:pumpG,b:bElec,y:pumpY,ye:yElec}}
function engN2(n){return typeof ENG!=='undefined'&&ENG.e[n-1]?(typeof flying==='function'&&flying()?(FL.eoEng===n?0:80):ENG.e[n-1].n2):0}
window.__air={BLD,HYD,ductP,startAir,ebOpen,xbOpen};
