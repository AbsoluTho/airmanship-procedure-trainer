'use strict';
/* ================= ELECTRICAL SYSTEM (A320neo, FCOM DSC-24 concepts, simplified) =================
   Overhead ELEC panel pushbuttons (OH), the network they make, and the power of the cockpit displays.
   Sources: BAT 1 / BAT 2, EXT PWR (ground power unit connected on the ground), APU GEN (APU running), GEN 1 / GEN 2 (engines).
   AC BUS 1 / 2: own GEN first; through BUS TIE (AUTO) EXT PWR, then APU GEN, then the other GEN.
   AC ESS from AC BUS 1 (AC BUS 2 with AC ESS FEED ALTN). TR 1 / TR 2: DC BUS 1 / 2; DC BAT BUS from a DC BUS, else from the batteries
   (BAT pushbuttons AUTO); DC ESS from the DC BAT BUS. Batteries alone (on the ground): DC BAT and DC ESS only, the AC buses are not supplied
   (the static inverter is not used below 50 kt), so the displays stay dark.
   Displays: CAPT PFD, ND, upper ECAM and MCDU on AC ESS; lower ECAM on AC BUS 2; FCU on DC ESS / DC BUS 2. */
const OH_READY={bat1:true,bat2:true,ext:true,gen1:true,gen2:true,apuGen:true,busTie:true,essAltn:false,galy:true,comm:true,gpu:true};
const OH_COLD={bat1:false,bat2:false,ext:false,gen1:true,gen2:true,apuGen:true,busTie:true,essAltn:false,galy:true,comm:true,gpu:true};
let OH=Object.assign({},OH_READY);
const EL={};   /* the network as last computed */
function elecCalc(){const air=typeof FL!=='undefined'&&FL.active&&!FL.ground,fl=typeof flying==='function'&&flying();
  /* an engine drives its generator when it runs (in flight: unless it has failed) */
  const eng=n=>fl?FL.eoEng!==n:!!(typeof ENG!=='undefined'&&ENG.e[n-1]&&ENG.e[n-1].st==='run');
  const gpu=!air&&OH.gpu,ext=gpu&&OH.ext,apu=!!(S.elec&&S.elec.apu)&&OH.apuGen;
  const g1=eng(1)&&OH.gen1,g2=eng(2)&&OH.gen2;
  const tie=OH.busTie?(ext?'EXT':apu?'APU':null):null;
  const ac1=g1?'GEN1':tie||(OH.busTie&&g2?'GEN2':null),ac2=g2?'GEN2':tie||(OH.busTie&&g1?'GEN1':null);
  const acEss=!!(OH.essAltn?ac2:ac1);
  const dc1=!!ac1,dc2=!!ac2,bat=OH.bat1||OH.bat2,dcBat=dc1||dc2||bat,dcEss=dcBat;
  Object.assign(EL,{air,gpu,ext,apu,g1,g2,ac1,ac2,acEss,dc1,dc2,dcBat,dcEss,bat,
    /* battery: on charge (about 28 V) when a TR supplies the DC BAT BUS, else its own voltage (25.5 V), discharging when it is the source */
    batV:[1,2].map(n=>(dc1||dc2)&&OH['bat'+n]?28.1-0.1*n:25.6+0.1*n),batA:[1,2].map(n=>!OH['bat'+n]?0:(dc1||dc2)?2:-(18+n)),
    pwr:{pfd:acEss,nd:acEss,ewd:acEss,mcdu:acEss,sd:!!ac2,fcu:dcEss||dc2,ann:dcBat||dc2}});
  /* the old flags the ECAM pages read */
  if(S.elec){S.elec.bat1=OH.bat1;S.elec.bat2=OH.bat2;S.elec.ext=ext}
  return EL}
/* a display without power: its picture is gone (the glass of the bezel shows) */
function elecScreens(){const P=EL.pwr;if(!P)return;
  /* the screen keeps covering its bezel picture but goes black */
  const dark=(el,on)=>{const v=on?'':'brightness(0)';if(el&&el.style.filter!==v)el.style.filter=v};
  const vis=(el,on)=>{if(el&&el.style.visibility!==(on?'':'hidden'))el.style.visibility=on?'':'hidden'};
  dark($('#pfd'),P.pfd);dark($('#nd'),P.nd);dark($('#ewd'),P.ewd);dark($('#sd'),P.sd);vis($('#sdsvg'),P.sd);vis($('#scr'),P.mcdu);
  const f=typeof fcuG!=='undefined'&&fcuG?fcuG.canvas:null;dark(f,P.fcu);document.querySelectorAll('#efis canvas').forEach(c=>dark(c,P.fcu))}
let elSig='';
function elecTick(){elecCalc();elecScreens();if(typeof ovLights==='function')ovLights();
  /* the network changed: the ECAM pages and displays are drawn again */
  const g=JSON.stringify([OH,EL.ac1,EL.ac2,EL.acEss,EL.dcBat,EL.ext,EL.g1,EL.g2]);if(g!==elSig){elSig=g;if(typeof drawEcam==='function')drawEcam()}}
/* COLD & DARK: batteries and external power off (the ground power unit stays connected: EXT PWR AVAIL); READY: BAT AUTO, EXT PWR ON */
function elecSet(mode){OH=Object.assign({},mode==='cold'?OH_COLD:OH_READY);
  /* cold and dark: the engines are stopped too (on the ground) */
  if(mode==='cold'&&!(typeof flying==='function'&&flying())&&typeof engInit==='function'){engInit(0,false);engInit(1,false);if(typeof LV!=='undefined'){LV.m1=LV.m2=false}}elecTick();if(typeof refreshAll==='function')refreshAll()}
setInterval(elecTick,250);
window.__elec={OH:()=>OH,EL:()=>EL,set:elecSet,press:k=>{ovPress&&ovPress(k)}};
