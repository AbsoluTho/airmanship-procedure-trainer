'use strict';
/* ================= FLIGHT CONTROL CHECK =================
   FLT CTL CHK (left column, above PARK BRK) runs the check of the FCOM flow, at a speed the surfaces can be followed on the F/CTL page:
   sidestick full up, full down, neutral; full left, full right, neutral; rudder full left, full right, neutral. The SD shows the F/CTL
   page during the check; the PFD shows the sidestick position (crosses in its MAX brackets). Surfaces move only with hydraulic pressure
   (after engine start); without it only the sidestick indication moves. Next in the flow: T.O CONFIG. */
const FCK={on:false,t0:0,pitch:0,roll:0,rud:0};
const FCK_SEQ=[['pitch',1],['pitch',-1],['pitch',0],['roll',-1],['roll',1],['roll',0],['rud',-1],['rud',1],['rud',0]];   /* pitch 1: stick back (nose up) */
const FCK_MOVE=1.6,FCK_HOLD=0.7;
const fckHyd=()=>typeof HYD==='undefined'||Math.max(HYD.p.g,HYD.p.b,HYD.p.y)>1450;
function fckTick(){if(!FCK.on)return;const t=performance.now()/1000-FCK.t0,seg=FCK_MOVE+FCK_HOLD,i=Math.floor(t/seg);
  if(i>=FCK_SEQ.length){FCK.on=false;FCK.pitch=FCK.roll=FCK.rud=0;setTimeout(()=>{if(!FCK.on&&window.__EC&&__EC.page==='fctl'&&__EC.fckPage){__EC.page=null;__EC.fckPage=false}if(typeof drawEcam==='function')drawEcam()},2500);fckBtn();return}
  /* each move from where the previous one left the axis, then a hold */
  const st={pitch:0,roll:0,rud:0};for(let k=0;k<i;k++)st[FCK_SEQ[k][0]]=FCK_SEQ[k][1];
  const[ax,tg]=FCK_SEQ[i],f=Math.min(1,(t-i*seg)/FCK_MOVE),e=f<0.5?2*f*f:1-Math.pow(-2*f+2,2)/2;st[ax]=st[ax]+(tg-st[ax])*e;Object.assign(FCK,st);
  if(typeof drawEcam==='function')drawEcam();if(window.drawPFD2D)drawPFD2D()}
function fckStart(){if(typeof flying==='function'&&flying()&&!FL.ground)return;FCK.on=true;FCK.t0=performance.now()/1000;
  if(window.__EC){__EC.page='fctl';__EC.fckPage=true}fckBtn()}
function fckBtn(){const b=$('#fltCtlChk');if(b)b.classList.toggle('on',FCK.on)}
/* surface deflections (deg, FlyByWire signs: positive down / left rudder negative) and roll spoilers for the F/CTL page */
function fckSurf(){if(!FCK.on&&!(FCK.pitch||FCK.roll||FCK.rud))return null;const h=fckHyd();
  return{elev:h?(FCK.pitch>0?-30*FCK.pitch:-15*FCK.pitch):0,ail:h?25*FCK.roll:0,rud:h?100*FCK.rud:0,spL:h&&FCK.roll<0?-FCK.roll:0,spR:h&&FCK.roll>0?FCK.roll:0}}
setInterval(fckTick,50);
addEventListener('load',()=>{const c=$('#mwc');if(!c||$('#fltCtlChk'))return;const b=document.createElement('button');b.type='button';b.className='fck-btn';b.id='fltCtlChk';
  b.title='Flight control check: sidestick full up, down, left, right, rudder left, right (F/CTL page)';b.textContent='FLT CTL CHK';b.addEventListener('click',fckStart);
  const pk=$('#parkBrk');c.insertBefore(b,pk||null)});
window.__fck=FCK;
