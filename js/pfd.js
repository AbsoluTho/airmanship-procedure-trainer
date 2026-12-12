'use strict';
/* ================= PFD =================
   Drawn in the pixel coordinates of the reference PFD photo (screen 573 x 573, origin 55,39),
   then scaled to the canvas. */
const PC={bg:'#000000',sky:'#0698ff',gnd:'#9c480c',   /* sky and earth: FlyByWire SkyFill / EarthFill */
  tape:'#8a8b9f',htape:'#857d82',w:'#ffffff',g:'#3df24e',b:'#3fd2ff',m:'#ff8cf0',a:'#ff9a1f',y:'#ffe600',r:'#ff2020'};
const PF=(px,w)=>`${w||500} ${px}px "Helvetica Neue",Helvetica,Arial,sans-serif`;
function vmaxFor(conf,alt){const v={'0':350,'1':230,'1+F':215,'2':200,'3':185,'FULL':177}[conf]||350;return conf==='0'?Math.min(v,iasOf(0.82*sos(alt),alt)):v}
const VFE_NEXT={'0':230,'1':200,'1+F':200,'2':185,'3':177};
const FDB={r:0,p:0,t:null};   /* flight director bars as shown (px), travelling to their command */
function drawPFD(g,W,H,powered){g.save();g.setTransform(1,0,0,1,0,0);g.fillStyle='#000';g.fillRect(0,0,W,H);if(!powered){g.restore();return}
  const sc=W/592,Hp=H/sc,oy=(Hp-573)/2;g.scale(sc,sc);g.translate(-41,-39+oy);
  g.fillStyle=PC.bg;g.fillRect(41,39-oy,592,Hp);
  const on=flying(),o=orig(),ap=o?DB.apt[o]:DB.apt.OEJN,ac=acState();
  const altT=on?FL.alt:(S.active&&S.active.rwy?(ap.rwy[S.active.rwy].tdze??ap.elev):ap.elev),alt=indicatedAltitude(altT);
  const ias=on?FL.ias:0,vs=on?FL.vs:0,pitch=on?FL.pitch:0,roll=on?FL.roll:0;
  const hdgM=((ac.hdg)%360+360)%360,agl=on?FL.alt-groundElev():0;
  const T=(t,x,y,col,px,al,w)=>{g.font=PF(px||20,w);g.fillStyle=PC[col]||col;g.textAlign=al||'left';g.textBaseline='middle';g.fillText(t,x,y)};
  const L=(x1,y1,x2,y2,col,w)=>{g.strokeStyle=PC[col]||col;g.lineWidth=w||2;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()};
  const box=(x,y,w,h,col,lw)=>{g.strokeStyle=PC[col]||col;g.lineWidth=lw||2;g.strokeRect(x,y,w,h)};
  const CX=300,CY=346,SY=340;   /* sphere centre and aircraft symbol / reference line */
  /* ---- attitude: FlyByWire port (pfdfbw.js), drawn first: its mask frames the attitude window and the rest is drawn over it ---- */
  {const fdOn=EFIS.fd&&!FCU.trkFpa&&!['ROLLOUT','STOP'].includes(FL.stage),now=performance.now(),dt=Math.min(0.5,Math.max(0,(now-(FDB.t||now))/1000));FDB.t=now;
    /* FD bars: command against the aircraft (FlyByWire 0.44 unit per deg of roll command, 0.89 per deg of pitch), travelling at 6 deg/s */
    if(fdOn){const dr=on?Math.max(-45,Math.min(45,(FL.rollCmd??roll)-roll))*0.44:0,dp=on&&FL.pitchCmd!=null?-Math.max(-22.5,Math.min(22.5,FL.pitchCmd-pitch))*0.89:0;
      FDB.r+=Math.max(-2.64*dt,Math.min(2.64*dt,dr-FDB.r));FDB.p+=Math.max(-5.34*dt,Math.min(5.34*dt,dp-FDB.p))}else{FDB.r=0;FDB.p=0}
    const trkM=on?((FL.trkT-(ac.vr||0))%360+360)%360:hdgM,dh=S.p2&&S.p2.radio>0?S.p2.radio:null;
    g.save();g.translate(41,39);g.scale(FBW.K,FBW.K);
    fbwAttitude(g,{attFail:typeof irOk==='function'&&!irOk(0),stick:typeof FCK!=='undefined'&&FCK.on?{x:FCK.roll,y:FCK.pitch}:null,pitch,roll,on,hdg:hdgM,ra:on&&!FL.ground&&agl<2500?Math.max(0,agl):null,dh,ias,slip:0,
      fd:{show:fdOn,roll:FDB.r,pitch:FDB.p},fpv:FCU.trkFpa?{fpa:on?Math.atan2(FL.vs,Math.max(60,FL.gs)*101.27)/D2R:0,da:on?((FL.trkT-FL.hdgT+540)%360)-180:0}:null,
      hdgBug:!EFIS.fd&&!FCU.hdgMgd?(FCU.trkFpa?FCU.hdg+(trkM-hdgM):FCU.hdg):null,groundCursor:on&&FL.ground,
      tailstrike:on&&agl<=400&&ias>=50&&!['TAKEOFF','GA','CLB','PREFLIGHT'].includes(S.phase),bg:PC.bg});
    g.restore()}

  /* ---- FMA ---- */
  /* before the flight: with INIT B done and the FDs on, the FMA reads CLB and NAV armed (cyan) and 1 FD 2 */
  const preF=!on&&EFIS.fd&&S.fuel&&S.fuel.zfw!=null&&S.fuel.block!=null?{c1:[],c2:[null,['CLB','b']],c3:[null,S.active&&!S.active.noSid&&FCU.hdgMgd!==false?['NAV','b']:null],c4:[],c5:[null,['1 FD 2','w']]}:null;
  /* FlyByWire FMA layout (pfdfbw.js fbwFma); boxes for 10 s after a mode change in the first three columns and the shared mode */
  {const F=preF||FL.fma,bx={};['c1','c2','c3','land','c5_0','c5_1','c5_2'].forEach(c=>{bx[c]=on&&FL.t-(FL.fmaT[c]??-99)<10});
    g.save();g.translate(41,39);g.scale(FBW.K,FBW.K);fbwFma(g,F,bx,!(Math.floor(FL.t*2)%2===0));g.restore()}

  /* ---- ILS deviation (on approach) ---- */
  if((FCU.appr||FCU.loc)&&!EFIS.ls&&hasLsSel()&&Math.floor(Date.now()/500)%2===0)T('LS',215,525,'a',22,'center',700);   /* ILS / LOC approaches only */
  /* ---- landing system: FlyByWire port (pfdfbw.js fbwLs) ---- */
  const lsInfo=(()=>{const r=S.rad||{},p=S.active,ap=p&&p.appr&&(APPRS[destId()]||{})[p.appr],auto=!!(ap&&/^(ILS|LOC)/.test(p.appr)),ls=r.ls||(auto?{id:ap.nav,freq:ap.freq??null}:null);
    if(!ls)return null;const o={ident:ls.id||'',freq:ls.freq,crs:r.lsCrs!=null?r.lsCrs:(auto?ap.crs:null),loc:null,gs:null,dme:null};
    if(auto){const d=destRwy(),thr=d.r.pos,crsT=d.r.crs+(d.a.var||0),pos0=on?FL.pos:acState().pos,dist=gc(pos0,thr),ang=((brg(pos0,thr)-crsT+540)%360)-180;o.dme=dist;
      /* aircraft left of the course: localizer diamond to the right; above the glideslope: diamond low */
      if(dist<25&&Math.abs(ang)<35){o.loc=ang/0.8;if(/^ILS/.test(p.appr)){const G=typeof profGeo==='function'?profGeo():null,base=G?G.B[0][1]:d.tdze+50,gpa=G?Math.atan(G.fs/6076.12)/D2R:3;o.gs=(Math.atan2(alt-base,Math.max(0.1,dist)*6076)/D2R-gpa)/0.4}}}   /* the approach's glide path angle and TCH; a LOC approach has no glide slope */
    return o})();
  g.save();g.translate(41,39);g.scale(FBW.K,FBW.K);fbwLs(g,EFIS.ls&&lsInfo?Object.assign({ls:true},lsInfo):{ls:false});g.restore();

  /* ---- speed tape: FlyByWire port (pfdfbw.js fbwSpeed) ---- */
  {const air=on&&!FL.ground,sp=air?cfgSpeeds():null,vmax=air?Math.min(vmaxFor(FL.conf,FL.alt),FL.gear?280:999):null;   /* VFE of the configuration, VLE 280 with the gear down */
    const sel=!FCU.spdMgd&&FCU.spd!=null&&!(on&&FL.stage==='ROLL');   /* selected (cyan) also in SRS, below the acceleration altitude */
    const tgt=sel?Math.round(FCU.mach?iasOf(FCU.spd*sos(alt),alt):FCU.spd):on?Math.round((FL.ver==='FLARE'||['ROLLOUT','STOP'].includes(FL.stage))&&FL.tdSpd!=null?FL.tdSpd:['LINEUP','ROLL'].includes(FL.stage)?S.perf.v2:(FL.ver==='SRS'&&S.phase!=='GA'?S.perf.v2:FL.ver==='SRS'?FL.gaSpd||S.perf.v2+10:(S.phase==='APPR'&&!FL.ground&&FL.ver!=='SRS'?vappNow(cfgSpeeds(),S.p2):(FL.spdT??FL.ias)))):(S.perf.v2||null);   /* approach phase, managed: the magenta bug shows VAPP while the aircraft flies the speed of its configuration (green dot, S, F, VAPP) */
    /* above the tape: SPEED or MACH and the target in that unit (magenta managed, cyan selected) */
    const isM=air&&FL.ver!=='SRS'&&!!FL.spdIsMach,mTgt=isM?(sel?FCU.spd:FL.ver==='EXP DES'?0.80:S.phase==='DES'?mgd.desM():mgd.crzM()):null;
    const tko=!on||['PREFLIGHT','TAKEOFF'].includes(S.phase)&&!(air&&agl>1500);
    g.save();g.translate(41,39);g.scale(FBW.K,FBW.K);
    fbwSpeed(g,{fail:typeof adrOk==='function'&&!adrOk(0),ias,on,bars:air,vmax,vls:sp&&sp.VLS,ap:sp&&sp.AP,amax:sp&&sp.AMAX,vfeNext:air?VFE_NEXT[FL.conf]:null,
      gd:air&&FL.conf==='0'?sp.GD:null,sBug:air&&(FL.conf==='1'||FL.conf==='1+F')?sp.S:null,fBug:air&&(FL.conf==='2'||FL.conf==='3')?sp.F:null,
      v1:tko&&S.perf.v1?S.perf.v1:null,vr:tko&&S.perf.vr?S.perf.vr:null,tgt:tgt||null,tgtCol:sel?'c':'m',noUpper:air,mar:air&&!sel&&FL.spdMar?FL.spdMar:null,
      label:air&&tgt&&S.phase!=='APPR'?[isM?'MACH':'SPEED',isM?'.'+String(Math.round(mTgt*100)).padStart(2,'0'):String(tgt)]:null,
      trend:on&&FL.ias>=30&&FL.stage!=='STOP'?(FL.acc||0)*10:null,mach:on?FL.mach:0,decel:on&&FL.stage==='ROLLOUT'&&!!LV.decel});
    g.restore()}

  /* ---- altitude tape, readout and V/S: FlyByWire port (pfdfbw.js fbwAltitude, fbwVs) ---- */
  {const air=on&&!FL.ground,cstT=on&&typeof cstTarget==='function'?cstTarget():null,ign=on&&['G/S*','G/S','LAND','FLARE','ROLL OUT','FINAL APP'].includes(FL.ver);
    const tgtA=ign?FCU.alt:(cstT??FCU.alt),tgtC=ign?'w':cstT!=null?'m':'c';
    const ta=TA[o]||13000,tl=(TA[destId()]||13000)+2000;
    const climbAbove=on&&!EFIS.std&&altT>ta&&(['CLB','CRZ','GA'].includes(S.phase)||S.phase==='APPR'&&S.newCrzClb),descBelow=on&&EFIS.std&&altT<tl&&['DES','APPR'].includes(S.phase);
    /* landing elevation in the final approach and landing (below 800 ft in approach, until the end of the landing roll) */
    const ld=on&&(FL.stage==='ROLLOUT'||FL.stage==='STOP'&&S.phase==='DONE'||air&&['APPR','DES','GA'].includes(S.phase)&&FL.alt-groundElev()<800);
    const mda=air&&S.p2&&S.p2.baro!=null&&['APPR','DES','GA'].includes(S.phase)?S.p2.baro:null;
    let vdev=null;if(air&&(['DES','APPR'].includes(S.phase)||S.phase==='CRZ'&&(FL.s>=FL.td-25||DESCENDING.includes(FL.ver)))&&!['G/S*','G/S','LAND','FLARE','ROLL OUT'].includes(FL.ver)&&FL.path){const dtg=FL.path.sThr-FL.s;
      if(dtg>0.5&&!(S.phase==='APPR'&&I().crz&&profileAlt(dtg)>=I().crz*100-50))vdev=alt-(profileAlt(dtg)+(alt-FL.alt))}   /* not in the approach phase before the T/D (diversion) */
    g.save();g.translate(41,39);g.scale(FBW.K,FBW.K);
    fbwAltitude(g,{fail:typeof adrOk==='function'&&!adrOk(0),alt,std:EFIS.std,baro:EFIS.inhg?(baroHpa()*0.02953).toFixed(2):String(Math.round(baroHpa())),flash:climbAbove||descBelow,tgt:tgtA,tgtCol:tgtC,
      landElev:ld?groundElev()+(alt-FL.alt):null,mda,ra:air?Math.max(0,agl):null,vdev,metric:!!FCU.metric,metricTgt:FCU.alt});
    fbwVs(g,{fail:typeof irOk==='function'&&!irOk(0),vs,ra:air?agl:null,bg:PC.bg});
    g.restore()}

  /* ---- heading tape: FlyByWire port (pfdfbw.js fbwHeading) ---- */
  g.save();g.translate(41,39);g.scale(FBW.K,FBW.K);
  fbwHeading(g,{fail:typeof irOk==='function'&&!irOk(0),hdg:hdgM,trkDelta:on?((FL.trkT-FL.hdgT+540)%360)-180:null,sel:selHdgVal(),ils:EFIS.ls&&lsInfo?lsInfo.crs:null});
  g.restore();
  g.restore()}

/* ---------- 2D PFD (inside the display-unit photo) ---------- */
const pfdC=$('#pfd'),pfdG=pfdC?pfdC.getContext('2d'):null;
if($('#pfdBezel'))$('#pfdBezel').src=IMG_ND;
function drawPFD2D(){if(!pfdG)return;drawPFD(pfdG,pfdC.width,pfdC.height,true)}
/* the canvas takes the size and pixel density of the window it is shown in (the page, or its own pop-out window) */
function pfdFit(){if(!pfdC)return;const v=pfdC.ownerDocument.defaultView||window,d=v.devicePixelRatio||1,w=Math.round(pfdC.clientWidth*d),h=Math.round(pfdC.clientHeight*d);
  if(w&&(w!==pfdC.width||h!==pfdC.height)){pfdC.width=w;pfdC.height=h;drawPFD2D()}}
if(pfdC)new ResizeObserver(pfdFit).observe(pfdC);
