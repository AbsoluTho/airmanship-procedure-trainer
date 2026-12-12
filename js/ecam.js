'use strict';
/* ================= ECAM: upper display (E/WD) and lower display (SD) =================
   Shown in the MCDU slot, behind the MCDU (MCDU / ECAM switch). Values come from the
   simplified flight model (engines, fuel, configuration, flight phase); systems that are not
   simulated are shown in their normal state. Layouts follow the A320 ECAM in a simplified
   form, for procedure training only. */
const EC={on:false,ecp:false,page:null,manual:false,toCfg:false,toCfgT:-99,stsT:-99,eng:[null,null],t:null,allIx:0};
const SD_ORDER=['eng','bleed','press','elec','hyd','fuel','apu','cond','door','wheel','fctl'];
const SD_TITLE={eng:'ENGINE',bleed:'BLEED',press:'CAB PRESS',elec:'ELEC',hyd:'HYD',fuel:'FUEL',apu:'APU',cond:'COND',door:'DOOR/OXY',wheel:'WHEEL',fctl:'F/CTL',sts:'STATUS',crz:'CRUISE'};
const EC_C={w:'#ffffff',g:'#3df24e',b:'#3fd2ff',a:'#ff9a1f',m:'#ff8cf0',r:'#ff2020',gr:'#8a8b9f',bg:'#000'};

/* ---------- engine model (N1, N2, EGT, FF) from the thrust and vertical modes ---------- */
function engTarget(){const on=flying(),alt=on?FL.alt:elevO(),q=S.perf,flx=q.flex!=null&&S.phase!=='GA';
  if(!on||FL.stage==='STOP'||FL.stage==='IDLE')return{n1:19.6,n2:58.9,egt:395,ff:290};
  if(FL.stage==='LINEUP')return LV.thr==='N50'?{n1:50,n2:79,egt:520,ff:900}:{n1:19.6,n2:58.9,egt:395,ff:290};   /* thrust levers 50% N1 before FLX/TOGA */
  if(FL.stage==='ROLLOUT')return LV.thr==='REVMAX'?{n1:71,n2:88,egt:560,ff:1300}:LV.thr==='REVIDLE'?{n1:25,n2:63,egt:440,ff:350}:{n1:21,n2:60,egt:420,ff:300};
  if(FL.thr==='TO')return flx&&LV.thr!=='TOGA'?{n1:Math.max(80,92.4-(q.flex-30)*0.26),n2:96.2,egt:715,ff:2750}:{n1:92.8,n2:98.4,egt:760,ff:3000};
  const clbE=()=>({n1:Math.min(91.5,87.4+alt/1e4*1.2),n2:94+alt/1e4*0.8,egt:690-alt/1e4*25,ff:PM.clbFF(alt,gwNowF())});   /* OFP climb envelope (perf.js) */
  if(CLIMBING.includes(FL.ver)||FL.ver==='SRS')return clbE();
  /* V/S or FPA climb: the thrust is shared linearly between the level thrust (0 ft/min) and CLB thrust (the rate of climb CLB thrust holds
     at the speed, clbCapVs); at or above that rate CLB thrust (the speed then decays), and CLB thrust too while accelerating */
  if(['V/S','FPA'].includes(FL.ver)&&FL.vs>0&&typeof clbCapVs==='function'){const c=clbE(),lv=engHoldL(alt,gwNowF(),gwNowF()/64,true),cap=Math.max(1,clbCapVs()),
      f=(FL.spdT??0)-(FL.ias||0)>1?1:Math.min(1,FL.vs/cap),m=k=>lv[k]+(c[k]-lv[k])*f;
    return{n1:m('n1'),n2:m('n2'),egt:m('egt'),ff:m('ff')}}
  /* idle: OP DES and EXP DES (speed on elevator). A descent on the path (DES, V/S, FPA) keeps the thrust the path needs (see engHold) */
  if(FL.soe&&DESCENDING.includes(FL.ver))return{n1:21+alt/1e4*3.6,n2:62+alt/1e4*3,egt:430+alt/1e4*20,ff:330+alt/1e4*15};
  const gw=gwNowF(),k=gw/64,idleE={n1:21+alt/1e4*3.6,n2:62+alt/1e4*3,egt:430+alt/1e4*20,ff:330+alt/1e4*15};
  /* speed reduction (FL.thrIdle, flight.js): idle while more than 3 kt are left; then out of idle, back to the thrust that holds the speed
     over the last 3 kt. A reduction of 10 kt or less: half-way between idle and that thrust, then the same build-up. */
  const over=(FL.ias||0)-(FL.spdT??FL.ias),hold=engHold(alt,gw,k);
  if(FL.thrIdle)return idleE;
  /* faster speed selected (non speed-on-elevator, for example DES on the path): thrust above what holds the path, until the speed is reached */
  if(!FL.soe&&(FL.spdT??0)-(FL.ias||0)>1&&FL.vs<-100&&FL.ver!=='FLARE')return{n1:Math.min(85,hold.n1+15),n2:Math.min(95,hold.n2+5),egt:hold.egt+40,ff:hold.ff+350};
  if(over>0.3&&!FL.soe&&FL.ver!=='FLARE'){const f=over>3?0.5:0.5+0.5*(3-over)/3,mix=(a,b)=>a+(b-a)*f;
    return{n1:mix(idleE.n1,hold.n1),n2:mix(idleE.n2,hold.n2),egt:mix(idleE.egt,hold.egt),ff:mix(idleE.ff,hold.ff)}}
  return hold}
/* thrust that holds the speed in level flight or on the approach path */
function engHold(alt,gw,k){
  /* in a descent on the path (clean to CONF 2) the thrust that holds the speed is the share of the level thrust the drag still asks for:
     the idle deceleration at this rate of descent over the level one (level: all of it; 2000 ft/min clean: none, idle) */
  const vsD=flying()?FL.vs:0,conf=FL.conf==='0'?0:FL.conf==='FULL'?4:+FL.conf[0]||1;
  if(vsD<-100&&conf<3&&typeof idleDecel==='function'){const lvl=engHoldL(alt,gw,k,true),fr=Math.max(0,Math.min(1,idleDecel(vsD,FL.gs)/(idleBase()*(1+spbEff())))),
      idle={n1:21+alt/1e4*3.6,n2:62+alt/1e4*3,egt:430+alt/1e4*20,ff:330+alt/1e4*15},m=(a,b)=>a+(b-a)*fr;
    return{n1:m(idle.n1,lvl.n1),n2:m(idle.n2,lvl.n2),egt:m(idle.egt,lvl.egt),ff:idle.ff+(lvl.ff-idle.ff)*fr*fr}}   /* fuel flow near idle on the descent path, as the OFP descent (perf.js) */
  return engHoldL(alt,gw,k,false)}
/* thrust that holds the speed in level flight (lvl) or on the present path; approach thrust in landing configuration */
function engHoldL(alt,gw,k,lvl){
  if(alt>20000)return{n1:58+alt/34000*25*k,n2:84+alt/34000*7,egt:520+alt/34000*90,ff:lvl||FL.ver==='ALT'||FL.ver.startsWith('ALT')?(PM.ff(alt/100,I().ci)*PM.wf(gw)*500):1100};   /* level: OFP cruise envelope at the present level */
  const conf=FL.conf==='0'?0:FL.conf==='FULL'?4:+FL.conf[0]||1,fpa=lvl?0:FL.vs/Math.max(100,FL.gs)/101.27*57.3;
  /* approach in landing configuration, stabilised on a 3 degree path at VAPP: CONF 3 45 to 55 % N1, CONF FULL 55 to 63 % N1, rising with the
     gross weight (50 t to 66 t). More on a shallower path or in level flight, towards idle while still decelerating. */
  if(conf>=3){const kw=Math.max(0,Math.min(1,(gw-50)/16)),base=conf===4?55+8*kw:45+10*kw;
    const n1=FL.ver==='FLARE'?30:Math.max(30,Math.min(88,base+(fpa+3)*6));return{n1,n2:68+n1*0.24,egt:440+n1*2.4,ff:Math.max(350,n1*n1*0.22)}}   /* about 800 kg/h per engine on a 3 degree path in CONF FULL */
  return{n1:Math.max(30,52+conf*2.5+fpa*6+alt/1e4*6),n2:78+conf,egt:500+conf*10,ff:Math.max(350,PM.ff(alt/100,I().ci)*PM.wf(gw)*500+conf*80+fpa*240)}}   /* OFP level envelope below FL200 */
function engStep(){const tg=engTarget(),t=flying()?FL.t:0,dt=EC.t==null?99:Math.max(0,t-EC.t);EC.t=t;
  for(let i=0;i<2;i++){const e=EC.eng[i];if(!e||dt>60||!flying()){EC.eng[i]=Object.assign({},tg);continue}
    const mv=(k,r)=>{e[k]+=Math.max(-r*dt,Math.min(r*dt,tg[k]-e[k]))};mv('n1',6);mv('n2',4);mv('egt',30);mv('ff',400)}
  /* small difference between the engines, as on the aircraft */
  /* a failed engine (training failure from the flight bar) windmills: low N1 and N2, cooling EGT, no fuel flow */
  return EC.eng.map((e,i)=>flying()&&FL.eoEng===i+1?{n1:Math.min(e.n1,4+FL.ias*0.012),n2:Math.min(e.n2,10+FL.ias*0.04),egt:Math.min(e.egt,Math.max(satC()+40,120)),ff:0,fail:true}
    :{n1:e.n1+(i?0.2:0),n2:e.n2+(i?0.3:0),egt:e.egt+(i?6:0),ff:e.ff+(i?10:0)})}

/* ---------- shared figures ---------- */
const fobKg=()=>Math.round((flying()?FL.fob:(S.fuel.block!=null?S.fuel.block:null))*1000);
function tanks(kg){/* fill order outer, inner, centre; used in reverse */let r=kg;const o=Math.min(r/2,691);r-=2*o;const n=Math.min(r/2,5436);r-=2*n;return{o,n,c:Math.max(0,r)}}
const isaAt=a=>15-1.98*Math.min(36089,a)/1000;
/* SAT: ISA plus a deviation. Near the airport the METAR temperature (wx.js) sets the deviation, blending by 10000 ft above the
   airport into the INIT A deviation at the cruise level (or the METAR one when INIT A has none); without a METAR, INIT A or ISA +10. */
function satC(){const alt=flying()?FL.alt:elevO(),crz=I().temp!=null&&I().crz?I().temp-isaAt(I().crz*100):null;
  const id=typeof wxApt==='function'&&wxApt(flying()?FL.pos:null),m=id&&WX.metar[id],ap=id&&DB.apt[id];
  if(!m||m.temp==null||!ap)return isaAt(alt)+(crz??10);
  const sfc=m.temp-isaAt(ap.elev||0),k=Math.max(0,Math.min(1,(alt-(ap.elev||0))/10000));return isaAt(alt)+sfc+((crz??sfc)-sfc)*k}
function cabin(){const on=flying()&&!FL.ground,alt=on?FL.alt:elevO(),o=elevO(),d=(S.active&&idxK(S.active,'dest')>0)?destRwy().tdze:o;
  if(!on)return{alt:Math.round(o/10)*10,vs:0,dp:0,ldg:d};
  const ca=Math.max(Math.min(o,d)-200,Math.min(8000,alt*0.19+(S.phase==='CLB'||S.phase==='TAKEOFF'?o*0.5:d*0.6)));
  const dp=Math.max(0,(14.7*Math.exp(-ca/27000))-(14.7*Math.exp(-alt/27000)));return{alt:Math.round(ca/10)*10,vs:Math.round(FL.vs*0.15/10)*10,dp,ldg:d}}

/* ---------- slats and flaps position (SFCC synchro angles, as read by the FlyByWire EWD) ---------- */
/* configuration to position: slats 0 / 222.2 (CONF 1) / 271.7 (CONF 2 and 3) / 333.4 (FULL); flaps 0 / 117.7 (1+F) / 145 (2) / 167.7 (3) / 252 (FULL).
   Travel: slats 20 units a second (clean to CONF 1 in 11 s), flaps 7.5 units a second (0 to 1+F in 16 s, CONF 3 to FULL in 11 s). */
const SF={s:0,f:0,t:null,raf:false,S:{'0':0,'1':222.2,'1+F':222.2,'2':271.7,'3':271.7,'FULL':333.4},F:{'0':0,'1':0,'1+F':117.7,'2':145,'3':167.7,'FULL':252}};
function sfConf(){return flying()?(FL.conf||lvConf()):['0','1+F','2','3','FULL'][LV.flaps]}
function sfTick(){const now=flying()?FL.t:performance.now()/1000,key=flying()?'f':'g';if(SF.key!==key){SF.key=key;SF.t=now}
  const dt=Math.max(0,Math.min(600,now-(SF.t??now)))*(flying()?1:(FL.rate||1));SF.t=now;const cf=sfConf(),ts=SF.S[cf]??0,tf=SF.F[cf]??0;
  SF.s+=Math.max(-20*dt,Math.min(20*dt,ts-SF.s));SF.f+=Math.max(-7.5*dt,Math.min(7.5*dt,tf-SF.f))}

/* ---------- automatic SD page (flight phase) ---------- */
function autoPage(){if(!flying()){if(typeof ENG!=='undefined'&&(ENG.mode==='IGN'||ENG.e.some(e=>e.st==='start')))return'eng';   /* ENGINE page during the engine start */
    /* APU page: from MASTER SW ON until 10 s after AVAIL */
    if(typeof APU!=='undefined'&&APU.master&&(!APU.avail||performance.now()/1000-APU.tAvail<10))return'apu';
    /* DOOR/OXY page on the ground until the first engine is started */
    if(typeof ENG!=='undefined'&&!ENG.e.some(e=>e.st==='run'))return'door';return'wheel'}
  const agl=FL.alt-groundElev();if(FL.stage==='ROLL'||FL.thr==='TO'||(!FL.ground&&agl<1500&&S.phase==='TAKEOFF'))return'eng';
  if(FL.ground)return'wheel';if(FL.gear&&S.phase==='APPR')return'wheel';return'crz'}
const sdPage=()=>EC.page||autoPage();

/* ---------- drawing helpers: drawn in the pixel coordinates of the reference photo (screen x0,y0,w,h) ---------- */
function ecTools(g,f){const F=px=>`500 ${Math.round(px*f)}px "Helvetica Neue",Helvetica,Arial,sans-serif`;
  const T=(t,x,y,col,px,al,w)=>{g.font=F(px||22).replace('500',String(w||500));g.fillStyle=EC_C[col]||col;g.textAlign=al||'left';g.textBaseline='middle';g.fillText(t,x,y)};
  const L=(pts,col,w)=>{g.strokeStyle=EC_C[col]||col;g.lineWidth=w||2.5;g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke()};
  const R=(x,y,w,h,col,lw)=>{g.strokeStyle=EC_C[col]||col;g.lineWidth=lw||2;g.strokeRect(x,y,w,h)};
  const title=(t,x,y,px,al)=>{T(t,x,y,'w',px||26,al);g.font=F(px||26);const w=g.measureText(t).width,x0=al==='center'?x-w/2:x;L([[x0,y+(px||26)*0.62],[x0+w,y+(px||26)*0.62]],'w',1.8)};
  return{g,T,L,R,title,F}}
function ecCtx(c,x0,y0,w,h){const g=c.getContext('2d'),s=c.width/w;g.setTransform(1,0,0,1,0,0);g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);
  g.setTransform(s,0,0,c.height/h,-x0*s,-y0*c.height/h);g.lineCap='round';g.lineJoin='round';return ecTools(g,1)}
/* dotted memo line: action in cyan with dots, or the done item in green */
function memo(D,x,y,a,b,done,end){const{T,g,F}=D;if(done){T(a+' '+b,x,y,'g',17);return}T(a,x,y,'b',17);g.font=F(17);
  const w=g.measureText(a).width,bw=g.measureText(b).width,e=end||x+262;T('.'.repeat(Math.max(2,Math.floor((e-bw-x-w-4)/4.7))),x+w+2,y,'b',17);T(b,e,y,'b',17,'right')}

/* ---------- E/WD (reference photo: screen x 76-598, y 82-592) ---------- */
function drawEWD(c){const D=ecCtx(c,76,82,522,510),{g,T,L,R}=D,E=engStep(),q=S.perf,on=flying();
  const flx=q.flex!=null&&S.phase!=='GA',tl=!on||FL.thr==='TO'?(flx?'FLX':'TOGA'):'CLB',n1l=tl==='FLX'?Math.max(80,92.4-(q.flex-30)*0.26):tl==='TOGA'?92.8:Math.min(91.5,87.4+(on?FL.alt:0)/1e4*1.2);
  const tla=!on||FL.stage==='STOP'||FL.stage==='ROLLOUT'?0:FL.thr==='TO'?n1l:Math.min(91.5,87.4+FL.alt/1e4*1.2);   /* thrust lever position (cyan circle) */
  const pol=(cx,cy,r,a)=>[cx+Math.cos(a)*r,cy-Math.sin(a)*r];
  /* N1: arc from idle (lower left) to 110 %, red above 100 %, amber N1 limit, cyan thrust lever, green needle, readout box */
  const n1a=v=>(215-Math.max(0,Math.min(110,v))/100*190)*Math.PI/180;
  const rev=on&&/^REV/.test(LV.thr||'');if(rev&&EC.revT==null)EC.revT=FL.t;if(!rev)EC.revT=null;
  [222,432].forEach((cx,i)=>{const cy=150,r=43,n=E[i].n1;
    g.strokeStyle=EC_C.w;g.lineWidth=2.4;g.beginPath();g.arc(cx,cy,r,-n1a(0),-n1a(100));g.stroke();
    g.strokeStyle=EC_C.r;g.lineWidth=3.5;g.beginPath();g.arc(cx,cy,r,-n1a(100),-n1a(110));g.stroke();
    [[0,'',8],[50,'5',8],[100,'10',8]].forEach(([v,l,k])=>{L([pol(cx,cy,r,n1a(v)),pol(cx,cy,r-k,n1a(v))],'w',2);if(l)T(l,...pol(cx,cy,r-16,n1a(v)),'w',13,'center')});
    L([pol(cx,cy,r+1,n1a(n1l)),pol(cx,cy,r+9,n1a(n1l))],'a',4);
    g.strokeStyle=EC_C.b;g.lineWidth=2;g.beginPath();g.arc(...pol(cx,cy,r,n1a(tla)),3.5,0,7);g.stroke();
    L([pol(cx,cy,4,n1a(n)),pol(cx,cy,r-2,n1a(n))],'g',3.2);
    g.fillStyle='#000';g.fillRect(cx-11,cy+5,64,22);R(cx-11,cy+5,64,22,'#7d8296',1.6);
    const t=(Math.floor(n*10)/10).toFixed(1);T(t.slice(0,-1),cx+40,cy+17,'g',19,'right');T(t.slice(-1),cx+41,cy+18,'g',14);
    /* engine start: AVAIL boxed in green for 3 s once the engine is stabilised */
    if(E[i].avail){g.fillStyle='#000';g.fillRect(cx-30,cy-27,60,21);R(cx-30,cy-27,60,21,EC_C.g,1.8);T('AVAIL',cx,cy-16,'g',16,'center')}
    /* reverser: REV amber while in transit (about 2 s), then green when deployed */
    if(rev){const tr=EC.revT!=null&&FL.t-EC.revT<2,c=tr?'a':'g';g.fillStyle='#000';g.fillRect(cx-22,cy-27,44,21);R(cx-22,cy-27,44,21,EC_C[c],1.8);T('REV',cx,cy-16,c,16,'center')}});
  T('N1',330,152,'w',18,'center');T('%',330,170,'b',15,'center');
  /* EGT */
  const ea=v=>(180-Math.max(0,Math.min(1100,v))/1100*180)*Math.PI/180;
  [222,432].forEach((cx,i)=>{const cy=230,r=38,v=E[i].egt;g.strokeStyle=EC_C.w;g.lineWidth=2.4;g.beginPath();g.arc(cx,cy,r,-ea(0),-ea(1060));g.stroke();
    g.strokeStyle=EC_C.r;g.lineWidth=3.5;g.beginPath();g.arc(cx,cy,r,-ea(1060),-ea(1100));g.stroke();L([pol(cx,cy,r+1,ea(915)),pol(cx,cy,r+8,ea(915))],'a',3);
    L([pol(cx,cy,r*0.55,ea(v)),pol(cx,cy,r-1,ea(v))],'g',3.2);g.fillStyle='#000';g.fillRect(cx-22,cy-11,47,22);R(cx-22,cy-11,47,22,'#7d8296',1.6);T(String(Math.round(v/5)*5),cx+21,cy+1,'g',19,'right')});
  T('EGT',330,220,'w',18,'center');T('°C',330,238,'b',15,'center');
  /* N2 and FF with the slanted label lines */
  [[0,247],[1,457]].forEach(([i,x])=>{const n2=E[i].n2.toFixed(1);if(E[i].st==='start'){g.fillStyle='#4d525e';g.fillRect(x-50,273,56,22)}   /* N2 on a grey background during the start */T(n2.slice(0,-1),x-9,287,'g',19,'right');T(n2.slice(-1),x-8,288,'g',14);T(String(Math.round(E[i].ff/10)*10),x+5,334,'g',19,'right')});
  T('N2',330,276,'w',18,'center');T('%',330,294,'b',15,'center');L([[281,289],[311,281]],'w',1.8);L([[350,281],[380,289]],'w',1.8);
  T('FF',330,323,'w',18,'center');T('KG/H',330,341,'b',15,'center');L([[281,337],[311,329]],'w',1.8);L([[350,329],[380,337]],'w',1.8);
  /* thrust limit */
  T(tl,515,97,'b',18);T(n1l.toFixed(1).slice(0,-1),556,117,'g',18,'right');T(n1l.toFixed(1).slice(-1),557,118,'g',14);T('%',566,117,'b',15);if(tl==='FLX')T(q.flex+'°C',575,137,'b',15,'right');
  /* slats and flaps: FlyByWire A32NX EWD/Slats.tsx (GPL-3.0), drawn in its own units (768-wide display, origin at the wing tip box)
     and scaled to this display. Positions are the SFCC synchro angles: the surfaces travel to the position of the configuration; in transit
     the configuration is cyan with a cyan target mark, green once there. Nothing but the grey wing box and the surfaces when clean. */
  {sfTick();const cf=sfConf(),sl=SF.s,fl=SF.f,P=d=>new Path2D(d);
    const cClean=cf==='0',c1=cf==='1'||cf==='1+F',auto=cf==='1',c2=cf==='2',c3=cf==='3',cFull=cf==='FULL';
    /* slats */
    let so=0,pf=0.43,po=0;if(sl>=222.8&&sl<272.8){so=18;pf=1.8;po=7.71}else if(sl>=272.8){so=22;pf=1.44;po=14.92}
    const sv=(sl*0.081-so)*pf+po,sx=-4.5766*sv-18,sy=1.519*sv;
    const sT=cClean&&sl>6.1?'M -26,23 l -7,2 l -1,4 l 7,-2 Z':c1&&(sl<209.9||sl>234.6)?'M -63,34 l -7,2 l -1,4 l 7,-2 Z':(c2||c3)&&(sl<259.3||sl>284)?'M -96,45 l -7,2 l -1,4 l 7,-2 Z':cFull&&(sl<327.2||sl>339.5)?'M -129,56 l -7,2 l -1,4 l 7,-2 Z':'';
    /* flaps */
    let fo=0,ff=0.97,fp=0;if(fl>=120.5&&fl<145.5){fo=10.63;ff=1.4;fp=10.34}else if(fl>=145.5&&fl<168.3){fo=16.3;ff=1.62;fp=18.27}else if(fl>=168.3){fo=21.19;ff=0.43;fp=26.21}
    const fv=Math.max((fl*0.22-15.88-fo)*ff+fp,0),fx=4.71*fv,fy=0.97*fv+1;
    const fT=(cClean||auto)&&fl>73.1?'M 12,23 l 3,5 l 5,1 l 0,-4 Z':c1&&!auto&&(fl<113.1||fl>122.2)?'M 58,32 l 3,5 l 5,1 l 0,-4 Z':c2&&(fl<140.4||fl>149.5)?'M 95,40 l 3,5 l 5,1 l 0,-4 Z':c3&&(fl<163.1||fl>172.2)?'M 133,48 l 3,5 l 5,1 l 0,-4 Z':cFull&&(fl<246.8||fl>257.2)?'M 170,56 l 3,5 l 5,1 l 0,-4 Z':'';
    const vis=sl>6.1||fl>73.1||!cClean,moving=sT!==''||fT!=='';
    g.save();g.translate(442,375.5);g.scale(0.68,0.68);g.lineJoin='bevel';g.lineCap='butt';g.lineWidth=2;
    g.strokeStyle='#787878';g.stroke(P('M0,0 l -18,0 l -4,14 l 28,1 Z'));
    if(vis){g.fillStyle=moving?EC_C.b:EC_C.g;g.font=`500 30px "Helvetica Neue",Helvetica,Arial,sans-serif`;g.textAlign='center';g.textBaseline='alphabetic';g.fillText(auto?'1':cf,-3,59);
      g.fillStyle=EC_C.w;g.font=`500 22px "Helvetica Neue",Helvetica,Arial,sans-serif`;g.fillText('S',-101,15);g.fillText('F',105,15);
      g.strokeStyle=EC_C.w;['M -63,19 l -7,2 l -1,4 l 7,-2 Z','M -96,30 l -7,2 l -1,4 l 7,-2 Z','M -129,41 l -7,2 l -1,4 l 7,-2 Z','M 58,17 l 3,5 l 5,1 l 0,-4 Z','M 95,25 l 3,5 l 5,1 l 0,-4 Z','M 133,33 l 3,5 l 5,1 l 0,-4 Z','M 170,41 l 3,5 l 5,1 l 0,-4 Z'].forEach(d=>g.stroke(P(d)));
      g.strokeStyle=EC_C.b;if(sT)g.stroke(P(sT));if(fT)g.stroke(P(fT))}
    g.strokeStyle=EC_C.g;g.stroke(P(`M ${sx},${sy} l -22,7 l -5,14 l 23,-8 Z`));g.beginPath();g.moveTo(-18,0);g.lineTo(sx,sy);g.stroke();
    g.stroke(P(`M${fx},${fy} l 24.5,6 l 0,13.5 l -18,-4 Z`));g.beginPath();g.moveTo(0,0);g.lineTo(fx,fy);g.stroke();
    g.restore();if(moving&&!SF.raf){SF.raf=true;setTimeout(()=>{SF.raf=false;if(window.drawEcam)drawEcam()},120)}}   /* keeps drawing while the surfaces travel on the ground */
  /* FOB */
  const fob=fobKg(),ok=fob!=null&&!isNaN(fob);T('FOB :',84,406,'w',18);T(ok?String(Math.round(fob/10)*10):'XX',210,406,ok?'g':'a',19,'right');T('KG',232,407,'b',16);
  /* memo area */
  L([[76,423],[378,423]],'w',2);L([[427,423],[598,423]],'w',2);L([[402,432],[402,570]],'w',2);
  /* T.O and LDG memos laid out alike: the title in its own column, the items in a column clear of the wider LDG title */
  const agl=on?FL.alt-groundElev():0,x0=84,y0=438,dy=18.5,xi=x0+46;
  /* T.O memo (FWS, FWC flight phase 2): on the ground 2 min after the second engine start (FCOM; the FBW code confirms either engine 120 s),
     or at once when T.O CONFIG is pressed, until take-off power (phase 3) or until both engines are shut down (phase 1).
     Here in the flight: shown on the ground before the take-off roll. */
  const nowS=performance.now()/1000,runN=typeof ENG!=='undefined'?ENG.e.filter(e=>e.st==='run').length:0;
  if(runN>=2){if(EC.eng1T==null)EC.eng1T=nowS}else EC.eng1T=null;   /* eng1T: time both engines have been running */
  if(EC.engAny&&!runN&&!on){EC.toReq=false;EC.toCfg=false}EC.engAny=runN>0;   /* phase 1 again: the T.O CONFIG memo request goes */
  /* T.O CONFIG NORMAL stays only while the take-off configuration stays normal (the FWS memory is reset otherwise: test again) */
  if(EC.toCfg&&!toCfgOk())EC.toCfg=false;
  const toMemo=on?FL.ground&&FL.stage==='LINEUP':runN>0&&((EC.eng1T!=null&&nowS-EC.eng1T>=120)||!!EC.toReq);EC.toMemo=toMemo;
  /* SIGNS ON: SEAT BELTS ON and NO SMOKING on (ON, or AUTO with the gear down) */
  const ohL=typeof OH!=='undefined'?OH:{belts:'ON',smoke:'ON'},gearDn=!on||FL.ground||!!FL.gear,smokeOn=ohL.smoke==='ON'||(ohL.smoke==='AUTO'&&gearDn),signsOn=ohL.belts==='ON'&&smokeOn;
  EC.toItems=null;
  if(toMemo){EC.toItems=[];[['AUTO BRK','MAX',LV.abrk==='MAX'],['SIGNS','ON',signsOn],['CABIN','CHECK',typeof ACD==='undefined'||!!ACD.cabin],['SPLRS','ARM',!!LV.gsArm],['FLAPS','T.O',LV.flaps>=1&&LV.flaps<=3],['T.O CONFIG','TEST',EC.toCfg]].forEach(([a,b,d],k)=>{
      EC.toItems.push(k===5&&d?'T.O CONFIG NORMAL':a+' '+(d&&b==='CHECK'?'READY':b)+(d?' (g)':' (b)'));
      if(k===0)T('T.O',x0,y0,'w',17);if(k===5&&d)T('T.O CONFIG NORMAL',xi,y0+k*dy,'g',17);else memo(D,xi,y0+k*dy,a,d&&b==='CHECK'?'READY':b,d,360)})}
  else if(S.phase==='APPR'&&agl<2000&&!FL.ground){const full=!S.p2.conf3;
    [['LDG GEAR','DN',FL.gear],['SIGNS','ON',signsOn],['CABIN','READY',true],['SPLRS','ARM',!!LV.gsArm],['FLAPS',full?'FULL':'CONF 3',FL.conf===(full?'FULL':'3')]].forEach(([a,b,d],k)=>{if(k===0)T('LDG',x0,y0,'w',17);memo(D,xi,y0+k*dy,a,b,d,360)})}
  const rm=[];if(typeof apOffMemo==='function'&&apOffMemo())rm.push(['AP OFF','r']);   /* AP OFF (red) for 9 s after an AP disconnection */
  if(on&&(FL.thr==='TO'||(!FL.ground&&agl<1500&&S.phase==='TAKEOFF')))rm.push(['T.O INHIBIT','m']);
  if(on&&(!FL.ground&&S.phase==='APPR'&&agl<800||FL.stage==='ROLLOUT'))rm.push(['LDG INHIBIT','m']);
  if(on&&FL.stage==='ROLLOUT'&&LV.gsArm)rm.push(['GND SPLRS','g']);else if(LV.gsArm)rm.push(['GND SPLRS ARMED','g']);   /* armed: green memo; extended on the landing roll */
  if(on&&typeof spbEff==='function'&&spbEff()>0)rm.push(['SPEED BRK','g']);
  /* IRS IN ALIGN X MN while an IR aligns (> 7 MN above 7 minutes); APU AVAIL, APU BLEED */
  if(typeof irsAlignMin==='function'){const m=irsAlignMin();if(m!=null)rm.push([m>7?'IRS IN ALIGN > 7 MN':'IRS IN ALIGN '+Math.max(1,Math.ceil(m))+' MN','g'])}
  /* lights and signs memos */
  if(ohL.belts==='ON')rm.push(['SEAT BELTS','g']);if(smokeOn)rm.push(['NO SMOKING','g']);
  if(on&&!FL.ground&&ohL.strobe==='OFF')rm.push(['STROBE LT OFF','g']);
  if(ohL.landL&&(ohL.landL!=='RETRACT'||ohL.landR!=='RETRACT'))rm.push(['LDG LT','g']);
  if(typeof xfeedOpen==='function'&&xfeedOpen())rm.push(['FUEL X FEED','g']);
  if(typeof APU!=='undefined'&&APU.avail)rm.push([typeof apuBleedOpen==='function'&&apuBleedOpen()?'APU BLEED':'APU AVAIL','g']);
  /* NW STRG DISC (simple): on the ground before the engines are started green, amber with one engine running, gone with both */
  if(!on&&typeof ENG!=='undefined'){const nr=ENG.e.filter(e=>e.st==='run').length;if(nr<2)rm.push(['NW STRG DISC',nr===1?'a':'g'])}
  if(!on&&(typeof parkMemo==='undefined'||parkMemo()))rm.push(['PARK BRK','g']);   /* parking brake set: the memo 2 s after setting, gone at once when released */
  if(on&&FCU.athr===false&&FL.stage==='AIR')rm.push(['A/THR OFF','a']);
  rm.forEach(([t,c],k)=>T(t,426,y0+k*dy,c,17))}

/* ---------- SD ---------- */
/* ---------- SD (reference photo: screen x 77-598, y 68-562; permanent data below y 497) ---------- */
function drawSD(c){const P=ecCtx(c,77,68,521,494),pg=sdPage(),on=flying(),E=EC.eng[0]?EC.eng:engStep();
  /* pages ported from FlyByWire are drawn as SVG over the screen (sdpages.js); the canvas keeps the permanent data */
  const ov=$('#sdsvg'),ported=typeof sdPageSvg==='function'&&window.SDP_PORTED.includes(pg);if(ov){const h=ported?sdPageSvg(pg):'';if(ov._h!==h){ov.innerHTML=h;ov._h=h}}
  if(!ported)P.title(SD_TITLE[pg],338,85,19,'center');
  const g=P.g;g.save();const k=0.838;g.translate(77+(521-600*k)/2,78);g.scale(k,k);const D=ecTools(g,1.12),{T,L,R}=D;
  const used=Math.max(0,((S.fuel.block??0)-(S.fuel.taxi??0.2)-(on?FL.fob:(S.fuel.block??0)-(S.fuel.taxi??0.2)))*1000)+(on?0:0);
  const fu=[Math.round(used/2/10)*10,Math.round(used/2/10)*10+(used>0?10:0)];
  const eng2=(lbl,unit,y,v,col)=>{T(lbl,300,y,'w',21,'center');if(unit)T(unit,300,y+22,'b',18,'center');v.forEach((x,i)=>T(x,i?440:160,y+(unit?11:0),col||'g',26,'center'))};
  const cab=cabin();
  if(ported){}
  else if(pg==='crz'){T('ENG',40,75,'w',22);eng2('F.USED','KG',100,fu.map(String));eng2('OIL','QT',160,['14.5','14.0']);
    eng2('VIB  (N1)','',220,[(0.6).toFixed(1),(0.7).toFixed(1)]);eng2('VIB  (N2)','',252,['0.9','1.0']);
    L([[20,285],[580,285]],'gr',1.5);T('AIR',40,310,'w',22);T('LDG ELEV',260,310,'w',20);T('AUTO',372,310,'g',20);T(String(Math.round(cab.ldg/50)*50),510,310,'g',24,'right');T('FT',518,310,'b',18);
    T('ΔP',60,360,'w',22);T(cab.dp.toFixed(1),150,360,'g',26,'right');T('PSI',158,360,'b',18);
    T('CAB V/S',330,360,'w',20);T(String(cab.vs),520,360,'g',26,'right');T('FT/MIN',525,385,'b',16,'right');
    T('CAB ALT',330,415,'w',20);T(String(cab.alt),520,415,'g',26,'right');T('FT',528,415,'b',18);
    T('CKPT',70,455,'w',20,'center');T('FWD',170,455,'w',20,'center');T('AFT',270,455,'w',20,'center');['22','23','23'].forEach((x,i)=>T(x,70+i*100,482,'g',24,'center'));T('°C',320,482,'b',18)}
  else if(pg==='eng'){eng2('F.USED','KG',80,fu.map(String));eng2('OIL','QT',140,['14.5','14.0']);
    const op=E.map(e=>Math.round(25+e.n2*0.45));eng2('OIL PSI','',200,op.map(String));eng2('OIL °C','',240,E.map(e=>String(Math.round(60+e.n2*0.35))));
    eng2('VIB N1','',290,['0.6','0.7']);eng2('VIB N2','',325,['0.9','1.0']);eng2('NAC °C','',365,E.map(e=>String(Math.round(80+e.egt*0.12))));
    T('F.USED IN T',300,430,'gr',16,'center')}
  else if(pg==='wheel'){const dn=on?FL.gear:true;[[150,190],[300,140],[450,190]].forEach(([x,y],k)=>{if(dn){[-24,24].forEach(o=>{g.strokeStyle=EC_C.g;g.lineWidth=3;g.beginPath();g.moveTo(x+o-16,y-20);g.lineTo(x+o+16,y-20);g.lineTo(x+o,y);g.closePath();g.stroke()})}});
    T(dn?'':'L/G UP',300,170,'w',20,'center');T('BRAKES',300,270,'w',20,'center');T('°C',300,300,'b',18,'center');
    const bt=on&&FL.stage!=='AIR'?(FL.stage==='STOP'||FL.stage==='ROLLOUT'?['185','190','205','195']:['65','70','70','65']):['65','70','70','65'];
    [[110,'1'],[190,'2'],[410,'3'],[490,'4']].forEach(([x,n],k)=>{T(n,x,330,'w',20,'center');T(bt[k],x,360,'g',26,'center')});
    T('AUTO BRK',300,430,'w',20,'center');T(on&&S.phase==='APPR'?'MED':on?'':'MAX',300,458,'g',22,'center');T('NORM BRK',300,500,'g',18,'center')}
  else if(pg==='fuel'){const kg=fobKg()||0,t=tanks(kg),r=x=>String(Math.round(x/10)*10);
    T('F.USED',300,70,'w',20,'center');T('1+2',300,92,'w',18,'center');T(String(Math.round(used/10)*10),300,118,'g',26,'center');T('KG',345,118,'b',18);
    [130,470].forEach((x,i)=>{T(String(i+1),x,80,'w',22,'center');L([[x,100],[x,175]],'g',3)});
    L([[40,230],[560,230],[560,320],[40,320],[40,230]],'w',2);[150,240,360,450].forEach(x=>L([[x,230],[x,320]],'w',2));
    [[95,t.o],[195,t.n],[300,t.c],[405,t.n],[505,t.o]].forEach(([x,v])=>{T(r(v),x+22,280,'g',22,'right')});
    T('LEFT',95,345,'w',16,'center');T('CTR',300,345,'w',16,'center');T('RIGHT',505,345,'w',16,'center');
    T('FOB :',60,420,'w',22);T(r(kg),260,420,'g',28,'right');T('KG',268,420,'b',20)}
  else if(pg==='fctl'){T('G  B',150,80,'g',20,'center');T('G  Y',450,80,'g',20,'center');T('SPD BRK',300,110,'w',20,'center');
    for(let k=0;k<5;k++){const x=180+k*28,x2=420-k*28+(k?0:0);L([[x,140],[x+18,140]],'g',3);L([[600-x-18,140],[600-x,140]],'g',3)}
    T('L AIL',80,200,'w',20,'center');T('R AIL',520,200,'w',20,'center');[80,520].forEach(x=>{L([[x,225],[x,320]],'w',2);L([[x-10,272],[x+10,272]],'g',4)});
    T('PITCH TRIM',300,250,'w',20,'center');T((S.perf.ths||'UP0.0').replace('UP','').replace('DN','-')+'°',300,280,'g',24,'center');T(String(S.perf.ths||'').startsWith('DN')?'DN':'UP',345,280,'g',18);
    T('L ELEV',150,380,'w',20,'center');T('R ELEV',450,380,'w',20,'center');[150,450].forEach(x=>{L([[x,400],[x,490]],'w',2);L([[x-10,445],[x+10,445]],'g',4)});
    T('RUD',300,420,'w',20,'center');g.strokeStyle=EC_C.w;g.lineWidth=2;g.beginPath();g.arc(300,430,70,0.6,Math.PI-0.6);g.stroke();L([[300,470],[300,500]],'g',4)}
  else if(pg==='door'){}
  else if(pg==='hyd'){[['GREEN',120],['BLUE',300],['YELLOW',480]].forEach(([n,x])=>{T(n,x,80,'w',22,'center');T('3000',x,115,'g',26,'center');L([[x,135],[x,330]],'g',3);
      g.strokeStyle=EC_C.g;g.lineWidth=2.5;g.strokeRect(x-26,330,52,40);T(n==='BLUE'?'ELEC':'ENG '+(n==='GREEN'?1:2),x,395,'w',18,'center');T(n==='BLUE'?'':'PUMP',x,350,'g',16,'center')});
    T('PTU',210,200,'g',18,'center');L([[150,210],[270,210]],'g',2)}
  else if(pg==='elec'){T('BAT 1',120,80,'w',20,'center');T('BAT 2',480,80,'w',20,'center');['28 V','28 V'].forEach((v,i)=>T(v,i?480:120,108,'g',22,'center'));['0 A','0 A'].forEach((v,i)=>T(v,i?480:120,134,'g',22,'center'));
    T('DC 1',140,190,'g',20,'center');T('DC BAT',300,190,'g',20,'center');T('DC 2',460,190,'g',20,'center');T('AC 1',140,260,'g',20,'center');T('ESS',300,260,'g',20,'center');T('AC 2',460,260,'g',20,'center');
    const gen=on||!S.elec||!S.elec.ext;[['GEN 1',120],['GEN 2',480]].forEach(([n,x])=>{R(x-62,330,124,120,'w',2);T(n,x,350,'w',20,'center');T(gen?'34 %':'',x,380,'g',22,'center');T(gen?'116 V':'',x,405,'g',22,'center');T(gen?'400 HZ':'',x,430,'g',22,'center')});
    T(S.elec&&S.elec.ext&&!on?'EXT PWR':'',300,390,'g',20,'center')}
  else if(pg==='bleed'){[['1',150],['2',450]].forEach(([n,x])=>{T(n,x,480,'w',22,'center');L([[x,460],[x,250]],'g',3);T('IP',x-30,420,'w',16,'center');T('HP',x+30,420,'w',16,'center');T(String(on?40:28),x+50,330,'g',22,'right');T('PSI',x+56,330,'b',16);T('180',x+50,360,'g',22,'right');T('°C',x+56,360,'b',16)});
    T('X BLEED',300,250,'w',18,'center');T('PACK 1',150,140,'w',18,'center');T('PACK 2',450,140,'w',18,'center');T('RAM AIR',300,90,'w',18,'center');L([[150,160],[150,250]],'g',3);L([[450,160],[450,250]],'g',3)}
  else if(pg==='press'){T('ΔP',100,110,'w',22,'center');T(cab.dp.toFixed(1),100,145,'g',28,'center');T('PSI',100,172,'b',18,'center');
    T('V/S',300,110,'w',22,'center');T(String(cab.vs),300,145,'g',28,'center');T('FT/MIN',300,172,'b',18,'center');
    T('CAB ALT',500,110,'w',22,'center');T(String(cab.alt),500,145,'g',28,'center');T('FT',500,172,'b',18,'center');
    T('LDG ELEV',300,240,'w',20,'right');T('AUTO',320,240,'g',20);T(String(Math.round(cab.ldg/50)*50),500,240,'g',24,'right');T('FT',508,240,'b',18);
    T('SYS 1',450,300,'g',20);T('SAFETY',150,420,'w',18,'center');T('VENT',300,420,'w',18,'center');T('OUTFLOW',460,420,'w',18,'center')}
  else if(pg==='cond'){T('TEMP :',60,70,'w',20);T('°C',150,70,'b',18);[['CKPT',120],['FWD',300],['AFT',480]].forEach(([n,x])=>{T(n,x,140,'w',22,'center');T('22',x,175,'g',26,'center');T('24',x,210,'b',22,'center')});
    T('HOT AIR',300,330,'w',18,'center');L([[60,300],[540,300]],'g',3)}
  else if(pg==='apu'){T('APU',300,80,'w',22,'center');T('AVAIL',300,110,S.elec&&S.elec.apu&&!on?'g':'#000',22,'center');T('N',150,250,'w',22,'center');T('%',150,276,'b',18,'center');T(S.elec&&S.elec.apu&&!on?'100':'0',150,320,'g',28,'center');
    T('EGT',450,250,'w',22,'center');T('°C',450,276,'b',18,'center');T(S.elec&&S.elec.apu&&!on?'345':String(Math.round(satC())),450,320,'g',28,'center');T('FLAP',300,420,'w',18,'center');T('CLOSED',300,446,'g',20,'center')}
  else if(pg==='sts'){T('NORMAL',300,250,'g',30,'center')}
  g.restore();
  /* permanent data */
  {const{T,L}=P;L([[77,497],[598,497]],'w',2);L([[250,497],[250,560]],'w',2);L([[425,497],[425,560]],'w',2);
  const sat=satC(),m=on?FL.mach:0,tat=(sat+273.15)*(1+0.2*m*m)-273.15,sg=v=>(v>=0?'+':'')+Math.round(v);
  T('TAT',110,510,'w',17);T(sg(tat),192,510,'g',17,'right');T('°C',210,512,'b',14);T('SAT',110,530,'w',17);T(sg(sat),192,530,'g',17,'right');T('°C',210,532,'b',14);
  const ut=new Date(on?FL.utc0+FL.t*1000:Date.now());T(String(ut.getUTCHours()).padStart(2,'0'),326,529,'g',17,'right');T('H',336,530,'b',14,'center');T(String(ut.getUTCMinutes()).padStart(2,'0'),345,529,'g',17);
  const gw=S.fuel.zfw!=null&&(on||S.fuel.block!=null)?Math.round((S.fuel.zfw+(on?FL.fob:S.fuel.block-(S.fuel.taxi??0.2)))*1000/100)*100:null;
  T('GW',441,509,'w',17);T(gw!=null?String(gw):'XX',547,509,gw!=null?'g':'a',17,'right');T('KG',566,510,'b',14)}}
/* ---------- ECAM control panel (photo 526 x 248, brightness knobs cropped) over the lower half of the ND; MCDU / ECAM switch ---------- */
/* photo cropped at x=150 (no brightness knobs): 526 x 248 */
const ECP_PH=[['tocfg',104,43],['emer',330,50,60,48],['eng',36,113],['bleed',104,113],['press',169,113],['elec',236,113],['hyd',304,113],['fuel',369,113],
  ['apu',36,157],['cond',104,157],['door',169,157],['wheel',236,157],['fctl',304,157],['all',369,157],['clr',36,202],['sts',169,202],['rcl',236,202],['clr2',369,202]];
const IMG_EWD='img/ecam-ewd.webp',IMG_SD='img/ecam-sd.webp',IMG_ECP='img/ecam-ecp.webp';
function ecamUI(){const pan=$('#ecp');if(pan){pan.hidden=!EC.ecp;pan.querySelectorAll('[data-ecp]').forEach(b=>{const k=b.dataset.ecp;b.classList.toggle('lit',EC.page===k)})}
  const nb=$('#ecpBtn');if(nb){nb.setAttribute('aria-pressed',String(!!EC.ecp));nb.textContent=EC.ecp?'ECP ▴':'ECP ▾'}}
/* take-off configuration normal (as the FWS checks it on T.O CONFIG): slats/flaps in a T.O position agreeing with the MCDU,
   speed brake retracted, parking brake released, all doors closed, V1 / VR / V2 inserted */
function toCfgOk(){const p=S.perf||{};return LV.flaps>=1&&LV.flaps<=3&&(!p.flaps||+p.flaps===LV.flaps)&&LV.spb===0&&
  (typeof ACD==='undefined'||(!ACD.park&&!anyDoorOpen()))&&!!(p.v1&&p.vr&&p.v2)}
function ecpPress(k){
  if(k==='clr'||k==='clr2'||k==='rcl'){EC.page=null}
  else if(k==='emer'){}
  /* T.O CONFIG (phase 2: an engine running, on the ground): calls the T.O memo at once; T.O CONFIG NORMAL if the configuration is normal */
  else if(k==='tocfg'){if(!flying()&&typeof ENG!=='undefined'&&ENG.e.some(e=>e.st==='run')){EC.toReq=true;EC.toCfg=toCfgOk()}}
  else if(k==='all'){EC.page=SD_ORDER[EC.allIx%SD_ORDER.length];EC.allIx++}
  else EC.page=EC.page===k?null:k;
  drawEcam()}
function ecamShow(on){EC.on=on;if(!on)EC.ecp=false;   /* the ECP opens only with its ECP button, not when the ECAM is shown */
  const h=$('#mcduHome');if(h)h.classList.toggle('ecam-on',on);const b=$('#duToggle');if(b){b.textContent=on?'MCDU ▾':'ECAM ▾';b.setAttribute('aria-pressed',String(on))}drawEcam();ecamUI()}
/* the ECAM is drawn when it is shown in the page, or when one of its displays is in its own window */
function drawEcam(){const pw=typeof POP!=='undefined'?POP.wins:{},e=EC.on||!!pw.ewd,s=EC.on||!!pw.sd;
  if(e||s){const a=$('#ewd'),b=$('#sd');if(e&&a&&a.width)drawEWD(a);if(s&&b&&b.width)drawSD(b);if(!e)engStep()}else engStep();ecamUI()}
function buildEcam(){const home=$('#mcduHome');if(!home||$('#ecam'))return;const pc=(v,t)=>(v/t*100).toFixed(3)+'%';
  home.insertAdjacentHTML('afterbegin',`<button type="button" class="dutoggle" id="duToggle" aria-pressed="false" title="Switch between MCDU and ECAM">ECAM ▾</button>
   <div class="ecam" id="ecam" aria-label="ECAM upper and lower displays">
     <div class="ecdu ewd"><img alt="" src="${IMG_EWD}"><canvas id="ewd" aria-label="Engine and warning display"></canvas></div>
     <div class="ecdu sdu"><img alt="" src="${IMG_SD}"><canvas id="sd" aria-label="System display"></canvas><svg id="sdsvg" viewBox="0 0 600 569" preserveAspectRatio="xMinYMin meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"></svg></div>
   </div>`);
  const nd=$('#ndBezel')&&$('#ndBezel').parentElement;
  if(nd){nd.insertAdjacentHTML('beforeend',`<div class="ecp-pan" id="ecp" hidden aria-label="ECAM control panel"><img alt="" src="${IMG_ECP}">${ECP_PH.map(([k,x,y,w,h])=>{w=w||46;h=h||32;
      return`<button type="button" class="ecp-k" data-ecp="${k}" aria-label="${k.toUpperCase()}" style="left:${pc(x-w/2,526)};top:${pc(y-h/2,248)};width:${pc(w,526)};height:${pc(h,248)}"><i></i></button>`}).join('')}</div>
     <button type="button" class="ecp-btn" id="ecpBtn" aria-pressed="false" title="ECAM control panel on/off">ECP ▾</button>`);
    $('#ecpBtn').addEventListener('click',()=>{EC.ecp=!EC.ecp;ecamUI()})}
  $('#duToggle').addEventListener('click',()=>{const r=typeof POP!=='undefined'&&POP.wins.mcdu;if(r&&EC.on){try{r.w.focus()}catch(e){}return}ecamShow(!EC.on)});   /* MCDU in its own window: the button brings it to the front */
  document.querySelectorAll('[data-ecp]').forEach(b=>b.addEventListener('click',()=>ecpPress(b.dataset.ecp)));
  ['#ewd','#sd'].forEach(id=>{const c=$(id);new ResizeObserver(()=>{const d=devicePixelRatio||1,w=Math.round(c.clientWidth*d),h=Math.round(c.clientHeight*d);if(w&&(w!==c.width||h!==c.height)){c.width=w;c.height=h;drawEcam()}}).observe(c)})}
buildEcam();
/* the trainer opens on the ECAM (upper and lower displays); the MCDU is one press away (MCDU ▾) */
addEventListener('load',()=>{if(!EC.on)ecamShow(true)});
window.drawEcam=drawEcam;window.__EC=EC;window.__ecam={show:ecamShow,press:ecpPress,page:sdPage};
/* the T.O memo comes 2 min after the second engine start: the EWD is drawn again when that moment passes */
setInterval(()=>{if(typeof ENG==='undefined'||!EC.eng1T)return;const t=performance.now()/1000-EC.eng1T;if(t>=120&&t<121.2&&typeof drawEcam==='function')drawEcam()},1000);
