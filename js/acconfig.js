'use strict';
/* ================= AIRCRAFT CONFIGURATION (ground) =================
   A/C CONFIG in the flight bar opens a window to set the aircraft on the ground: the four cabin doors (their slides
   armed when a door is closed, disarmed when it is open), the cargo doors (FWD, AFT, BULK), the ground power unit (EXT PWR AVAIL) and
   the HP ground air cart. ECAM: DOOR/OXY page with open doors in amber (CABIN / CARGO) and SLIDE beside each armed cabin door; the SD
   shows the DOOR page on the ground until the first engine is started.
   PARK BRK: its own control at the bottom of the MASTER WARN / CAUT column (SET / OFF); PARK BRK memo while it is set. */
const ACD={park:true,parkT:-99,cabin:false,cabT:null,doors:{fl:false,fr:false,al:false,ar:false},cargo:{fwd:false,aft:false,bulk:false}};
const AC_DOOR=[['fl','FWD L'],['fr','FWD R'],['al','AFT L'],['ar','AFT R']],AC_CARGO=[['fwd','FWD'],['aft','AFT'],['bulk','BULK']];
const slideArmed=k=>!ACD.doors[k];
const anyDoorOpen=()=>Object.values(ACD.doors).some(Boolean)||Object.values(ACD.cargo).some(Boolean);
function acRow(label,on,key,onTxt,offTxt){return`<div class="acc-row"><span>${label}</span><button type="button" class="ovhd-btn${on?' on':''}" data-acc="${key}">${on?onTxt:offTxt}</button></div>`}
function acRender(){const w=$('#accWin');if(!w)return;const gpu=typeof OH!=='undefined'&&OH.gpu,air=typeof OH!=='undefined'&&OH.gndAir;
  w.querySelector('.acc-body').innerHTML=
    `<h4>Cockpit</h4><div class="acc-row"><span>Aircraft power <small>(COLD & DARK asks first)</small></span><button type="button" class="ovhd-btn" id="ovhdCold" data-acc="cold">${acColdLab()}</button></div>`+
    `<div class="acc-row"><span>APU <small>(${typeof APU!=='undefined'&&APU.avail?'AVAIL':'running at once, no start wait'})</small></span><button type="button" class="ovhd-btn${typeof APU!=='undefined'&&APU.avail?' on':''}" data-acc="apu">INSTANT START</button></div>`+
    `<h4>Cabin doors <small>(slides armed when closed)</small></h4>`+AC_DOOR.map(([k,n])=>acRow(n+(ACD.doors[k]?'':' · SLIDE ARMED'),ACD.doors[k],'door:'+k,'OPEN','CLOSED')).join('')+
    `<h4>Cabin crew</h4>`+acRow('Cabin report <small>(given 30 s after all cabin doors are closed with the SEAT BELTS on)</small>',ACD.cabin,'cabin','CABIN READY','NOT READY')+
    `<h4>Cargo doors</h4>`+AC_CARGO.map(([k,n])=>acRow(n,ACD.cargo[k],'cargo:'+k,'OPEN','CLOSED')).join('')+
    `<h4>Ground equipment</h4>`+acRow('Ground power unit (GPU)',gpu,'gpu','CONNECTED','DISCONNECTED')+acRow('HP ground air cart',air,'air','CONNECTED','DISCONNECTED')+
    `<div class="acc-all"><button type="button" class="ovhd-btn" data-acc="close-all">CLOSE ALL DOORS · ARM SLIDES</button><button type="button" class="ovhd-btn" data-acc="push">READY FOR PUSHBACK</button><button type="button" class="ovhd-btn" data-acc="gate">AT THE GATE</button></div>`+
    (ACD.note?`<p class="acc-note">${ACD.note}</p>`:'')}
/* the APU at 100 % and AVAIL at once (no 50 s start): MASTER SW on, START out, flap open */
function apuInstant(){if(typeof APU==='undefined')return;const t=performance.now()/1000;
  Object.assign(APU,{master:true,start:false,n:100,egt:400,flap:1,avail:true,tAvail:t-11,t95:t-13,cool:0,last:t})}
/* COLD & DARK (everything off, engines stopped; asks first) / READY (batteries and external power on, at once) */
function acColdLab(){return typeof OH!=='undefined'&&(OH.ext||OH.bat1||OH.bat2)?'COLD & DARK':'READY'}
function acSet(k){const[a,b]=k.split(':');ACD.note='';
  if(a==='cold'){if(acColdLab()==='READY'){elecSet('ready');acRender()}else ovConfirm($('#ovhdCold'),'Set the cockpit COLD & DARK?','Everything is switched off and the engines are stopped.',()=>{elecSet('cold');acRender()});return}
  if(a==='park'){ACD.park=!ACD.park;ACD.parkT=performance.now()/1000;if(ACD.park)setTimeout(()=>{if(typeof drawEcam==='function')drawEcam()},2050)}   /* the PARK BRK memo comes 2 s after setting, goes at once */else if(a==='door'){ACD.doors[b]=!ACD.doors[b];if(ACD.doors[b]){ACD.cabin=false;ACD.cabT=null}}else if(a==='cabin'){ACD.cabin=!ACD.cabin;ACD.cabT=null}else if(a==='cargo')ACD.cargo[b]=!ACD.cargo[b];
  else if(a==='gpu'){OH.gpu=!OH.gpu;if(!OH.gpu)OH.ext=false}else if(a==='air')OH.gndAir=!OH.gndAir;
  /* departure: doors closed (slides armed), ground power and air disconnected, parking brake set; gate: doors FWD L and cargo open, GPU and air on */
  else if(a==='close-all'){for(const d in ACD.doors)ACD.doors[d]=false;for(const c in ACD.cargo)ACD.cargo[c]=false}   /* every door closed: all slides armed */
  /* READY FOR PUSHBACK: doors closed (slides armed), parking brake set, APU running at once (MASTER SW, AVAIL, APU GEN, APU BLEED on),
     ground power disconnected (EXT PWR off, GPU and air cart removed); the batteries come on first if the cockpit is dark */
  else if(a==='push'){for(const d in ACD.doors)ACD.doors[d]=false;for(const c in ACD.cargo)ACD.cargo[c]=false;ACD.park=true;
    OH.bat1=OH.bat2=true;apuInstant();OH.apuGen=true;OH.apuBleed=true;OH.ext=false;OH.gpu=false;OH.gndAir=false}
  else if(a==='apu'){if(!OH.bat1&&!OH.bat2){OH.bat1=OH.bat2=true}apuInstant()}
  else if(a==='gate'){ACD.cabin=false;ACD.cabT=null;for(const d in ACD.doors)ACD.doors[d]=d==='fl';ACD.cargo.fwd=ACD.cargo.aft=true;ACD.cargo.bulk=false;OH.gpu=true;OH.gndAir=true;ACD.park=true}
  acRender();pbShow();if(typeof elecTick==='function')elecTick();if(typeof drawEcam==='function')drawEcam()}
function acOpen(on){let w=$('#accWin');if(!on){if(w)w.hidden=true;return}
  if(!w){w=document.createElement('div');w.id='accWin';w.className='acc-win';w.setAttribute('role','dialog');w.setAttribute('aria-label','Aircraft configuration');
    w.innerHTML='<div class="acc-head"><b>AIRCRAFT CONFIGURATION</b><button type="button" class="ovhd-btn" data-acc="close">CLOSE ▴</button></div><div class="acc-body"></div>';
    document.body.appendChild(w);w.addEventListener('click',e=>{const b=e.target.closest('[data-acc]');if(!b)return;if(b.dataset.acc==='close')acOpen(false);else acSet(b.dataset.acc)});
    addEventListener('keydown',e=>{if(e.key==='Escape'&&!w.hidden)acOpen(false)})}
  w.hidden=false;acRender()}
addEventListener('load',()=>{const row=document.querySelector('#flight .fl-row');if(!row||$('#accBtn'))return;const b=document.createElement('button');b.type='button';b.className='fb';b.id='accBtn';
  b.textContent='A/C CONFIG';b.title='Aircraft configuration on the ground: doors and slides, cargo doors, ground power and air';b.addEventListener('click',()=>acOpen($('#accWin')?.hidden!==false));row.appendChild(b)});
window.__acc={ACD,set:acSet,open:acOpen};
/* PARK BRK: at the bottom of the left column (under MASTER WARN / CAUT) */
function pbShow(){const b=$('#parkBrk');if(!b)return;b.classList.toggle('on',ACD.park);b.setAttribute('aria-pressed',String(ACD.park));b.querySelector('i').textContent=ACD.park?'SET':'OFF'}
addEventListener('load',()=>{const c=$('#mwc');if(!c||$('#parkBrk'))return;const b=document.createElement('button');b.type='button';b.className='park-brk';b.id='parkBrk';b.title='Parking brake: set / release';
  b.innerHTML='<span>PARK<br>BRK</span><i></i>';b.addEventListener('click',()=>acSet('park'));c.appendChild(b);pbShow()});
const parkMemo=()=>ACD.park&&performance.now()/1000-ACD.parkT>=2;

/* CABIN READY (FAP signal from the cabin crew, CABIN CHECK -> READY in the T.O memo): the crew reports 30 s after every cabin door
   is closed (slides armed) with the SEAT BELTS sign on; an open cabin door cancels it */
setInterval(()=>{const now=performance.now()/1000,shut=!Object.values(ACD.doors).some(Boolean),belts=typeof OH==='undefined'||OH.belts==='ON';
  if(!shut){if(ACD.cabin){ACD.cabin=false;acRender();if(typeof drawEcam==='function')drawEcam()}ACD.cabT=null;return}
  if(ACD.cabin||!belts){ACD.cabT=null;return}
  if(ACD.cabT==null)ACD.cabT=now;else if(now-ACD.cabT>=30){ACD.cabin=true;ACD.cabT=null;acRender();if(typeof drawEcam==='function')drawEcam()}},1000);
