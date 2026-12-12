'use strict';
/* ================= FUEL (A320neo, FCOM DSC-28 concepts, simplified) =================
   Overhead FUEL panel: L TK PUMPS 1 / 2, CTR TK PUMP 1 / 2, MODE SEL (AUTO / MAN), R TK PUMPS 1 / 2, X FEED.
   A pump runs when its pushbutton is in and its AC bus is powered (pumps 1: AC BUS 1, pumps 2: AC BUS 2); FAULT when it is selected
   on but gives no pressure (no power; centre pumps: only while commanded to run). OFF white when released.
   Centre tank pumps, MODE SEL AUTO: they run for 2 min after each engine start, then (in flight) with the slats retracted while the
   centre tank has fuel; MAN: they run whenever selected on and the centre tank has fuel. MODE SEL FAULT: centre tank above 250 kg
   with a wing inner tank below 5000 kg. X FEED: ON white; the valve takes about 2 s, OPEN green once open (and FUEL X FEED memo). */
const FUEL={xOpen:0};
const FUEL_P=['l1','l2','c1','c2','r1','r2'];
function fuelKg(){return typeof FL!=='undefined'&&FL.active&&FL.fob!=null?FL.fob*1000:(typeof S!=='undefined'&&S.fuel&&S.fuel.block?S.fuel.block*1000:6000)}
/* centre pumps commanded to run (AUTO logic or MAN) */
function ctrCmd(){const t=tanks(fuelKg());if(t.c<1)return false;if(OH.fuelMan)return true;const now=performance.now();
  const after=typeof ENG!=='undefined'&&ENG.e.some(e=>e.st==='run'&&e.avT&&now-e.avT<120000);
  const air=typeof FL!=='undefined'&&FL.active&&!FL.ground,slatsIn=typeof FL!=='undefined'&&FL.conf==='0';
  return after||(air&&slatsIn)}
/* a pump giving pressure */
function pumpOn(k){if(!OH['fp'+k])return false;const ac=k.endsWith('1')?EL.ac1:EL.ac2;if(!ac)return false;return k[0]==='c'?ctrCmd():true}
function pumpFault(k){if(!OH['fp'+k])return false;const ac=k.endsWith('1')?EL.ac1:EL.ac2;return k[0]==='c'?(ctrCmd()&&!ac):!ac}
function modeFault(){const t=tanks(fuelKg());return t.c>250&&t.n<5000&&!OH.fuelMan&&!ctrCmd()}
function fuelTick(){const dt=0.25,want=OH.xfeed&&!!(EL.dcEss||EL.dc2)?1:0;FUEL.xOpen=Math.max(0,Math.min(1,FUEL.xOpen+(want?dt:-dt)/2))}
const xfeedOpen=()=>FUEL.xOpen>=1;
window.__fuel={FUEL,pumpOn,pumpFault,ctrCmd,modeFault};
