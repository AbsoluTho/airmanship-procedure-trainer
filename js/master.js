'use strict';
/* ================= MASTER WARN / MASTER CAUT =================
   The two glareshield lights, beside the flying section on the left. A level 3 (red) failure: MASTER WARN flashes red
   with the continuous repetitive chime (CRC) until it is pressed. A level 2 (amber) failure: MASTER CAUT comes on steady
   with a single chime; pressing it puts the light out. Sounds: FlyByWire a32nx-wwise (masterwarning.wav, mastercaution.wav). */
const MWC={warn:false,caut:false,crc:null};
function mwBuild(){const deck=$('#deck');if(!deck||$('#mwc'))return;
  const c=document.createElement('div');c.className='mwc';c.id='mwc';c.setAttribute('aria-label','Master warning and master caution');
  /* MASTER WARN / MASTER CAUT on the glareshield, outboard of the EFIS control panel as in the aircraft (the overhead buttons under them);
     the left column keeps FLT CTL CHK, AP DISC and PARK BRK */
  const g=document.createElement('div');g.className='glare-mw';g.id='glareMw';g.setAttribute('aria-label','Master warning and master caution');
  g.innerHTML='<button type="button" class="mw-pb warn" id="mwWarn" aria-pressed="false" title="MASTER WARN: press to silence and reset"><span>MASTER</span><span>WARN</span></button>'+
    '<button type="button" class="mw-pb caut" id="mwCaut" aria-pressed="false" title="MASTER CAUT: press to reset"><span>MASTER</span><span>CAUT</span></button>';
  const gl=deck.querySelector('.glare');(gl||deck).insertBefore(g,gl?gl.firstChild:deck.firstChild);
  c.setAttribute('aria-label','Flight control check, autopilot disconnect and parking brake');deck.parentNode.insertBefore(c,deck);
  $('#mwWarn').addEventListener('click',()=>{masterWarn(false);MWC.apOffT=null});$('#mwCaut').addEventListener('click',()=>masterCaut(false))}
function mwShow(){const w=$('#mwWarn'),c=$('#mwCaut');if(w){w.classList.toggle('lit',MWC.warn);w.setAttribute('aria-pressed',String(MWC.warn))}
  if(c){c.classList.toggle('lit',MWC.caut);c.setAttribute('aria-pressed',String(MWC.caut))}}
/* MASTER WARN on: the light flashes and the CRC repeats until the light is pressed (or the warning goes) */
function masterWarn(on,silent){MWC.warn=!!on;clearInterval(MWC.crc);MWC.crc=null;clearTimeout(MWC.apT);
  if(on&&!silent&&typeof cockpitAudio!=='undefined'){cockpitAudio.play('warning');MWC.crc=setInterval(()=>{if(MWC.warn)cockpitAudio.play('warning')},300)}
  mwShow()}
/* MASTER CAUT on: steady light and one single chime */
function masterCaut(on){MWC.caut=!!on;if(on&&typeof cockpitAudio!=='undefined')cockpitAudio.play('caution');mwShow()}
mwBuild();
window.__mw={warn:masterWarn,caut:masterCaut,state:()=>({warn:MWC.warn,caut:MWC.caut})};
/* AP OFF (instinctive disconnect pushbutton, or an AP pushbutton on the FCU): both APs off, the cavalry charge, MASTER WARN flashing
   and AP OFF (red) on the EWD; the light goes after about 3 s, or at once with a second press (or MASTER WARN) */
function apOffWarn(){if(typeof cockpitAudio!=='undefined')cockpitAudio.play('apDisconnect');masterWarn(true,true);MWC.apOffT=performance.now()/1000;
  MWC.apT=setTimeout(()=>{if(MWC.warn&&!MWC.crc)masterWarn(false)},3000);if(typeof drawEcam==='function')drawEcam()}
function apDiscPress(){if(typeof FCU==='undefined')return;
  if(FCU.ap1||FCU.ap2){FCU.ap1=FCU.ap2=false;if(typeof fcuRefresh==='function')fcuRefresh();apOffWarn()}
  else if(MWC.apOffT!=null){masterWarn(false);MWC.apOffT=null;if(typeof cockpitAudio!=='undefined'&&cockpitAudio.stop)cockpitAudio.stop();if(typeof drawEcam==='function')drawEcam()}}
const apOffMemo=()=>MWC.apOffT!=null&&performance.now()/1000-MWC.apOffT<9;
addEventListener('load',()=>{const c=$('#mwc');if(!c||$('#apDisc'))return;const b=document.createElement('button');b.type='button';b.className='ap-disc';b.id='apDisc';
  b.title='Autopilot instinctive disconnect (sidestick): both APs off';b.innerHTML='<i></i><span>AP DISC</span>';b.addEventListener('click',apDiscPress);
  const pk=$('#parkBrk');c.insertBefore(b,pk||null)});
