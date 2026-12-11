'use strict';
/* ================= MASTER WARN / MASTER CAUT =================
   The two glareshield lights, beside the flying section on the left. A level 3 (red) failure: MASTER WARN flashes red
   with the continuous repetitive chime (CRC) until it is pressed. A level 2 (amber) failure: MASTER CAUT comes on steady
   with a single chime; pressing it puts the light out. Sounds: FlyByWire a32nx-wwise (masterwarning.wav, mastercaution.wav). */
const MWC={warn:false,caut:false,crc:null};
function mwBuild(){const deck=$('#deck');if(!deck||$('#mwc'))return;
  const c=document.createElement('div');c.className='mwc';c.id='mwc';c.setAttribute('aria-label','Master warning and master caution');
  c.innerHTML='<button type="button" class="mw-pb warn" id="mwWarn" aria-pressed="false" title="MASTER WARN: press to silence and reset"><span>MASTER</span><span>WARN</span></button>'+
    '<button type="button" class="mw-pb caut" id="mwCaut" aria-pressed="false" title="MASTER CAUT: press to reset"><span>MASTER</span><span>CAUT</span></button>';
  deck.parentNode.insertBefore(c,deck);
  $('#mwWarn').addEventListener('click',()=>masterWarn(false));$('#mwCaut').addEventListener('click',()=>masterCaut(false))}
function mwShow(){const w=$('#mwWarn'),c=$('#mwCaut');if(w){w.classList.toggle('lit',MWC.warn);w.setAttribute('aria-pressed',String(MWC.warn))}
  if(c){c.classList.toggle('lit',MWC.caut);c.setAttribute('aria-pressed',String(MWC.caut))}}
/* MASTER WARN on: the light flashes and the CRC repeats until the light is pressed (or the warning goes) */
function masterWarn(on){MWC.warn=!!on;clearInterval(MWC.crc);MWC.crc=null;
  if(on&&typeof cockpitAudio!=='undefined'){cockpitAudio.play('warning');MWC.crc=setInterval(()=>{if(MWC.warn)cockpitAudio.play('warning')},300)}
  mwShow()}
/* MASTER CAUT on: steady light and one single chime */
function masterCaut(on){MWC.caut=!!on;if(on&&typeof cockpitAudio!=='undefined')cockpitAudio.play('caution');mwShow()}
mwBuild();
window.__mw={warn:masterWarn,caut:masterCaut,state:()=>({warn:MWC.warn,caut:MWC.caut})};
