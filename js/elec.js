'use strict';
/* ================= ELECTRICAL SYSTEM (A320neo, FCOM DSC-24 concepts, simplified) =================
   Overhead ELEC panel pushbuttons (OH), the network they make, and the power of the cockpit displays.
   Sources: BAT 1 / BAT 2, EXT PWR (ground power unit connected on the ground), APU GEN (APU running), GEN 1 / GEN 2 (engines).
   AC BUS 1 / 2: own GEN first; through BUS TIE (AUTO) EXT PWR, then APU GEN, then the other GEN.
   AC ESS from AC BUS 1 (AC BUS 2 with AC ESS FEED ALTN). TR 1 / TR 2: DC BUS 1 / 2; DC BAT BUS from a DC BUS, else from the batteries
   (BAT pushbuttons AUTO); DC ESS from the DC BAT BUS. Batteries alone (on the ground): DC BAT and DC ESS only, the AC buses are not supplied
   (the static inverter is not used below 50 kt), so the displays stay dark.
   Displays: CAPT PFD, ND, upper ECAM and MCDU on AC ESS; lower ECAM on AC BUS 2; FCU on DC ESS / DC BUS 2. */
const OH_READY={gndAir:true,bat1:true,bat2:true,ext:true,gen1:true,gen2:true,apuGen:true,busTie:true,essAltn:false,galy:true,comm:true,gpu:true,apuBleed:false,fpl1:true,fpl2:true,fpc1:true,fpc2:true,fpr1:true,fpr2:true,fuelMan:false,xfeed:false,pack1:true,pack2:true,eb1:true,eb2:true,xbleed:'AUTO',packFlow:'NORM',hotAir:true,ram:false,hg:true,hy:true,hb:true,ptu:true,hye:false,strobe:'AUTO',beacon:'OFF',wing:'OFF',nav:'1',rwy:'OFF',landL:'RETRACT',landR:'RETRACT',nose:'OFF',belts:'OFF',smoke:'AUTO',emer:'ARM',ice:'OFF',dome:'OFF',ann:'BRT'};
const OH_COLD={gndAir:false,bat1:false,bat2:false,ext:false,gen1:true,gen2:true,apuGen:true,busTie:true,essAltn:false,galy:true,comm:true,gpu:true,apuBleed:false,fpl1:true,fpl2:true,fpc1:true,fpc2:true,fpr1:true,fpr2:true,fuelMan:false,xfeed:false,pack1:true,pack2:true,eb1:true,eb2:true,xbleed:'AUTO',packFlow:'NORM',hotAir:true,ram:false,hg:true,hy:true,hb:true,ptu:true,hye:false,strobe:'OFF',beacon:'OFF',wing:'OFF',nav:'OFF',rwy:'OFF',landL:'RETRACT',landR:'RETRACT',nose:'OFF',belts:'OFF',smoke:'OFF',emer:'OFF',ice:'OFF',dome:'OFF',ann:'BRT'};
let OH=Object.assign({},OH_READY);
const EL={};   /* the network as last computed */
/* battery charge, as its own voltage: supplying the aircraft alone it runs down slowly (0.1 V in 10 s), on charge it comes back */
const BATQ={v:[25.7,25.8],full:[25.7,25.8],t:null,tc:[-99,-99],chg:[true,true]};   /* the trainer starts with the batteries on charge */
function batTick(){const t=performance.now()/1000,dt=BATQ.t==null?0:Math.min(2,t-BATQ.t);BATQ.t=t;const chg=!!(EL.dc1||EL.dc2);
  /* a battery connected to a powered DC BAT BUS takes a charge current of about 60 A that falls to about 2 A in about 3 s */
  [0,1].forEach(i=>{const c=chg&&OH['bat'+(i+1)];if(c&&!BATQ.chg[i])BATQ.tc[i]=t;BATQ.chg[i]=c});
  [0,1].forEach(i=>{if(!OH['bat'+(i+1)])return;BATQ.v[i]=chg?Math.min(BATQ.full[i],BATQ.v[i]+0.02*dt):Math.max(20,BATQ.v[i]-0.01*dt)})}
function elecCalc(){const air=typeof FL!=='undefined'&&FL.active&&!FL.ground,fl=typeof flying==='function'&&flying();
  /* an engine drives its generator when it runs (in flight: unless it has failed) */
  const eng=n=>fl?FL.eoEng!==n:!!(typeof ENG!=='undefined'&&ENG.e[n-1]&&ENG.e[n-1].st==='run');
  const gpu=!air&&OH.gpu,ext=gpu&&OH.ext,apu=typeof APU!=='undefined'&&APU.avail&&OH.apuGen;
  const g1=eng(1)&&OH.gen1,g2=eng(2)&&OH.gen2;
  const tie=OH.busTie?(ext?'EXT':apu?'APU':null):null;
  const ac1=g1?'GEN1':tie||(OH.busTie&&g2?'GEN2':null),ac2=g2?'GEN2':tie||(OH.busTie&&g1?'GEN1':null);
  const acEss=!!(OH.essAltn?ac2:ac1);
  const dc1=!!ac1,dc2=!!ac2,bat=OH.bat1||OH.bat2,dcBat=dc1||dc2||bat,dcEss=dcBat;
  Object.assign(EL,{air,gpu,ext,apu,g1,g2,ac1,ac2,acEss,dc1,dc2,dcBat,dcEss,bat,
    /* battery: on charge (about 28 V) when a TR supplies the DC BAT BUS, else its own voltage (25.5 V), discharging when it is the source */
    batV:[1,2].map(n=>(dc1||dc2)&&OH['bat'+n]?28.1-0.1*n:BATQ.v[n-1]),batA:[1,2].map(n=>!OH['bat'+n]?0:(dc1||dc2)?Math.round(2+58*Math.exp(-(performance.now()/1000-BATQ.tc[n-1])/0.8)):-(18+n)),
    pwr:{pfd:acEss,nd:acEss,ewd:acEss,mcdu:acEss,sd:!!ac2,fcu:dcEss||dc2,ann:dcBat||dc2}});
  /* the old flags the ECAM pages read */
  if(S.elec){S.elec.bat1=OH.bat1;S.elec.bat2=OH.bat2;S.elec.ext=ext;S.elec.apu=typeof APU!=='undefined'&&APU.avail}
  return EL}
/* display units (FlyByWire DisplayUnit): OFF - power on - SELF TEST IN PROGRESS (15 s) - ON; power lost: STANDBY for 10 s
   (power back within that time: ON at once), then OFF. While not ON the screen is black (the self test shows its message). */
const DU={};['pfd','nd','ewd','sd'].forEach(k=>DU[k]={st:'on',t:0});
function duTick(){const now=performance.now()/1000,P=EL.pwr;if(!P)return;
  for(const k in DU){const u=DU[k],on=P[k];
    if(u.st==='on'&&!on){u.st='stby';u.t=now+10}
    else if(u.st==='stby'){if(on)u.st='on';else if(now>=u.t)u.st='off'}
    else if(u.st==='off'&&on){u.st='test';u.t=now+15}
    else if(u.st==='test'){if(!on)u.st='off';else if(now>=u.t)u.st='on'}
    const c=$('#'+k);if(!c)continue;const box=c.parentElement;let o=box.querySelector(':scope>.du-test');
    if(u.st==='test'){if(!o){o=document.createElement('div');o.className='du-test';o.innerHTML='<span>SELF TEST IN PROGRESS</span><span>(MAX 40 SECONDS)</span>';box.appendChild(o)}
      const r=c.getBoundingClientRect(),q=box.getBoundingClientRect();Object.assign(o.style,{left:(r.left-q.left)+'px',top:(r.top-q.top)+'px',width:r.width+'px',height:r.height+'px',fontSize:Math.max(8,r.width*0.04)+'px'})}
    else if(o)o.remove()}}
const duOn=k=>!DU[k]||DU[k].st==='on';
/* a display without power: its picture is gone (the glass of the bezel shows) */
function elecScreens(){const P=EL.pwr;if(!P)return;duTick();
  /* the screen keeps covering its bezel picture but goes black */
  const dark=(el,on)=>{const v=on?'':'brightness(0)';if(el&&el.style.filter!==v)el.style.filter=v};
  const vis=(el,on)=>{if(el&&el.style.visibility!==(on?'':'hidden'))el.style.visibility=on?'':'hidden'};
  dark($('#pfd'),duOn('pfd'));dark($('#nd'),duOn('nd'));dark($('#ewd'),duOn('ewd'));dark($('#sd'),duOn('sd'));vis($('#sdsvg'),duOn('sd'));vis($('#scr'),P.mcdu);
  const f=typeof fcuG!=='undefined'&&fcuG?fcuG.canvas:null;dark(f,P.fcu);document.querySelectorAll('#efis canvas').forEach(c=>dark(c,P.fcu))}
let elSig='';
function elecTick(){elecCalc();if(typeof apuTick==='function')apuTick();if(typeof adirsTick==='function')adirsTick();if(typeof fuelTick==='function')fuelTick();if(typeof airTick==='function')airTick();batTick();elecCalc();elecScreens();if(typeof ovLights==='function')ovLights();
  /* the network changed: the ECAM pages and displays are drawn again */
  const A_=typeof APU!=='undefined'?[APU.master,APU.start,APU.avail,Math.round(APU.n),Math.round(APU.egt/5),APU.flap>=1]:0;
  const AD_=typeof ADU!=='undefined'?[ADU.map(u=>u.st+u.sel+u.irOff+u.adrOff),Math.ceil(irsAlignMin()||0),adirsOnBat()]:0;
  const FU_=typeof pumpOn==='function'?[FUEL_P.map(k=>pumpOn(k)+''+pumpFault(k)),xfeedOpen()]:0;
  const AI_=typeof BLD!=='undefined'?[BLD.p,BLD.pack,HYD.ptu,Object.values(HYD.p).map(v=>Math.round(v/100))]:0;
  const g=JSON.stringify([AI_,FU_,AD_,OH,EL.ac1,EL.ac2,EL.acEss,EL.dcBat,EL.ext,EL.g1,EL.g2,EL.batA,EL.batV.map(v=>Math.round(v*10)),A_]);if(g!==elSig){elSig=g;if(typeof fcuLights==='function')fcuLights();if(typeof refreshAll==='function')refreshAll();else if(typeof drawEcam==='function')drawEcam()}
  /* flags flash for their first 9 s: the PFD and ND are drawn on the tick while one is shown */
  if(typeof irOk==='function'&&(!irOk(0)||!adrOk(0))){if(window.drawPFD2D)drawPFD2D();if(typeof drawND2D==='function')drawND2D()}}
/* COLD & DARK: batteries and external power off (the ground power unit stays connected: EXT PWR AVAIL); READY: BAT AUTO, EXT PWR ON */
function elecSet(mode){if(typeof EFIS!=='undefined')EFIS.fd=mode!=='cold';if(typeof FCU!=='undefined'&&mode==='cold'){FCU.ap1=FCU.ap2=FCU.athr=FCU.loc=FCU.appr=FCU.exped=false}   /* cold and dark: FD off (dark) until the pilot selects it */
  if(typeof adirsSet==='function')adirsSet(mode);if(typeof APU!=='undefined'){Object.assign(APU,{master:false,start:false,n:0,egt:null,flap:0,avail:false,t95:null,cool:0})}OH=Object.assign({},mode==='cold'?OH_COLD:OH_READY);for(const k in DU)DU[k].st=mode==='cold'?'off':'on';if(mode!=='cold')BATQ.v=BATQ.full.slice();
  /* cold and dark: the engines are stopped too (on the ground) */
  if(mode==='cold'&&!(typeof flying==='function'&&flying())&&typeof engInit==='function'){engInit(0,false);engInit(1,false);if(typeof LV!=='undefined'){LV.m1=LV.m2=false}}elecTick();if(typeof refreshAll==='function')refreshAll()}
setInterval(elecTick,250);
window.__elec={DU,BATQ,OH:()=>OH,EL:()=>EL,set:elecSet,press:k=>{ovPress&&ovPress(k)}};
