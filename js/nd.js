'use strict';
/* ================= ND (navigation display) =================
   ROSE NAV, ARC and PLAN drawn from the active and temporary flight plans.
   Drawn on a 768 x 768 design grid, scaled to whatever canvas it is given. */
const EFIS={mode:'ARC',range:10,cstr:false,wpt:false,vord:false,ndb:false,arpt:false,ctr:null,fd:true,ls:false,baro:1013,std:false,inhg:false,nav1:'OFF',nav2:'OFF'};
const baroHpa=()=>EFIS.baro;
/* actual QNH: the METAR QNH of the departure on the first half of the route, of the destination on the second (wx.js), else 1013.
   The PERF APPR QNH is the pilot's entry for the FMS and never changes the altimeter. */
function actualQnh(){const id=typeof wxApt==='function'&&wxApt(flying()?FL.pos:null),m=id&&WX.metar[id];return m&&m.qnh?m.qnh:1013}
/* indicated altitude: with a QNH set, the true altitude + (setting - actual QNH) x 27.3 ft/hPa, so a wrong setting shows as an error;
   in STD (above the transition altitude, 13000 ft in Saudi Arabia) the flight levels are flown on the standard setting and the AP levels
   exactly on them: no QNH error in STD */
function indicatedAltitude(alt){return EFIS.std?alt:alt+(baroHpa()-actualQnh())*27.3}
/* VOR/ADF stations: manual RAD NAV tuning, otherwise the nearest station is autotuned */
function navStation(n){const r=S.rad||{},sw=EFIS['nav'+n];if(sw==='OFF')return null;const ac=acState().pos,isA=sw==='ADF';
  const man=isA?r['adf'+n]:r['vor'+n];if(man&&man.id&&DB.nav[man.id])return{id:man.id,...DB.nav[man.id],adf:isA};
  const list=Object.entries(DB.nav||{}).filter(([id,x])=>(isA?/NDB/.test(x.type):/VOR|TACAN/.test(x.type))&&!(S.deselNav||[]).includes(id)).map(([id,x])=>({id,...x,d:gc(ac,x.pos),adf:isA})).sort((a,b)=>a.d-b.d);
  const st=list[n===1?0:1];return st&&st.d<200?st:null}
const MODES=['LS','VOR','NAV','ARC','PLAN'];
const EFIS_OPTS=['cstr','wpt','vord','ndb','arpt'];
const RANGES=[10,20,40,80,160,320];
const NC={g:'#3df24e',w:'#ffffff',b:'#3fd2ff',y:'#fff23d',m:'#ff6cf6',a:'#ffa21f',ac:'#ffe600',dim:'#8a949c'};
const NF=(px,w)=>`${w||500} ${px}px "Helvetica Neue",Helvetica,Arial,sans-serif`;

/* aircraft on the ground: at the threshold of the F-PLN runway, else at the airport */
function acState(){if(flying())return{pos:FL.pos,hdg:(FL.hdgT-(DB.apt[orig()].var||3)+360)%360,vr:DB.apt[orig()].var||3};const p=S.active,o=p?p.legs[0].id:'OEJN',ap=DB.apt[o]||DB.apt.OEJN;
  const r=p&&p.rwy&&ap.rwy[p.rwy];return{pos:r?r.pos:ap.pos,hdg:r?r.crs:156,vr:ap.var||0}}
function toWpt(){const p=S.active;if(!p)return null;const from=flying()?FL.fromIx:0;const l=p.legs.find((x,i)=>i>Math.max(0,from)&&(x.k==='wpt'||x.k==='dest'));if(l&&l.k==='dest')return{id:l.id+(l.rwy||''),pos:legPos(l)};return l?{id:l.id,pos:DB.wpt[l.id]}:null}

/* ---------- flight-plan geometry (lat/lon polylines) ---------- */
function arcPts(a,b,c){const r=gc(c,a),b1=brg(c,a);let d=((brg(c,b)-b1+540)%360)-180;const n=Math.max(4,Math.ceil(Math.abs(d)/4)),out=[];
  for(let i=0;i<=n;i++)out.push(dst(c,b1+d*i/n,r));return out}
/* published hold (missed approach): the same racetrack as a flown hold (FBW HX leg dimensions) */
function holdPts(F,crsT,right){return holdLoop(F,crsT,right,holdLen(null),holdR(null))}
/* from: the FROM leg in flight. The flown route behind it is erased; the FROM waypoint and the active leg stay (FBW: display from the FROM leg) */
/* DIR TO RADIAL IN, inserted, NAV not yet engaged (FCOM DIR TO / RADIAL IN): the radial into the fix and the intercept of the present track.
   NAV armed and the track converging on the radial before the fix: intercept point, a turn of the radius at the present ground speed
   (25 deg of bank) from the track onto the radial, and the radial from there to the fix, all solid. NAV not armed (HDG pulled) or no
   intercept: the radial dashed, out to the edge of the display, and NO INTERCEPT POINT on the MCDU while NAV is armed. */
function radInGeo(p){if(!p||!flying()||FL.ground)return null;const ti=p.legs.findIndex(l=>l.k==='tp'&&l.radIn!=null);if(ti<0||ti<FL.fromIx)return null;
  const wi=p.legs.findIndex((q,i)=>i>ti&&(q.k==='wpt'||q.k==='dest')),nx=p.legs[wi];const W=nx&&legPos(nx);if(!W)return null;
  const vr=(DB.apt[destId()]||{}).var||0,radT=p.legs[ti].radIn+vr,cIn=(radT+180)%360,far=dst(W,radT,300),out={ti,wi,W,cIn,far,cap:FL.lat==='NAV'};
  if(out.cap||FL.latArm!=='NAV')return out;
  const ig=interceptGeo();if(!ig||ig.legIx!==wi){out.none=true;return out}
  Object.assign(out,{I:ig.I,L:ig.L,path:ig.path});return out}
function planGeo(p,base,from,showMissed=true){const G={lines:[],wpts:[],rwys:[]};let prev=null,vr=0;from=from??-1;
  const crs=t=>{const m=String(t||'').match(/(\d{3})/);return m?+m[1]:null};
  p.legs.forEach((l,ix)=>{const col=l.seg==='map'?'b':base;
    if(l.seg==='map'&&!showMissed){prev=null;return}
    if(l.k==='orig'||l.k==='dest'){const ap=DB.apt[l.id],r=l.rwy&&ap.rwy[l.rwy],pos=r?r.pos:ap.pos;vr=ap.var||0;
      if(l.k==='dest'&&prev)G.lines.push({pts:[prev,pos],col,ix});
      G.rwys.push({k:l.k,id:l.id,rwy:l.rwy,pos,crsT:r?r.crs+vr:null,len:r?r.len/1852:0});prev=pos;return}
    if(l.k==='wpt'){const pos=DB.wpt[l.id]||(typeof fixReg==='function'&&fixReg(l.id)?DB.wpt[l.id]:null);if(!pos){prev=null;return}
      if(prev)G.lines.push({pts:l.lbl==='ARC'&&l.ctr&&DB.wpt[l.ctr]?arcPts(prev,pos,DB.wpt[l.ctr]):[prev,pos],col,ix});
      G.wpts.push({id:l.id,pos,col,alt:l.alt,spd:l.spd,ix});prev=pos;return}
    if(l.k==='tp'){const a=typeof dirArc==='function'?dirArc(p,ix):[];if(a.length)G.lines.push({pts:[l.pos,...a],col,ix});prev=a.length?a[a.length-1]:l.pos;return}
    if(l.k==='ca'&&prev){const o=p.legs[0],ap=DB.apt[o.id],r=ap.rwy[o.rwy];if(!r){prev=null;return}
      const q=dst(r.pos,r.crs+vr,r.len/1852+Math.min(3,l.aal/320));G.lines.push({pts:[prev,q],col,ix});prev=q;return}
    if(l.k==='hdg'&&prev){const c=crs(l.lbl);if(c==null){prev=null;return}const q=dst(prev,c+vr,5);G.lines.push({pts:[prev,q],col,ix});prev=q;return}
    if(l.k==='hold'&&prev&&l.fix){const R=l._R??holdR(l),L=l._L??holdLen(l),right=l.turn!=='L',LL=G.lines[G.lines.length-1],a=LL&&LL.pts.length>1?LL.pts[LL.pts.length-2]:null;
      /* the entry is drawn until the racetrack itself is reached (FBW: the entry path is removed once flown) */
      const en=flying()&&FL.inHold===ix?{pts:[]}:holdEntry(prev,a?brg(a,prev):null,l.crs+vr,right,L,R);
      if(en.pts.length)G.lines.push({pts:[prev,...en.pts,prev],col,ix});G.lines.push({pts:holdLoop(prev,l.crs+vr,right,L,R),col,ix});return}   /* pilot-entered hold */
    if(l.k==='hold'&&prev){const c=crs(l.lbl);if(c!=null)G.lines.push({pts:holdPts(prev,c+vr,/R$/.test(l.id)),col,ix});return}
    prev=null});
  /* the active DIR TO turn stays drawn from its turning point (FlyByWire: the active leg with its transition), so there is no gap between the aircraft and the turn */
  if(from>=0){G.lines=G.lines.filter(L=>L.ix==null||L.ix>from||(L.ix===from&&p.legs[from]&&p.legs[from].k==='tp'));G.wpts=G.wpts.filter(w=>w.ix>=from)}
  return G}

function showMissedApproach(p,mode){
  const centre=EFIS.ctr;
  if(mode!=='PLAN'||centre?.plan!==p)return false;
  const firstFix=p.legs.findIndex(l=>l.seg==='map'&&l.k==='wpt'&&legPos(l));
  return firstFix>=0&&centre.ix===firstFix
}

/* ---------- projection ----------
   Design grid is 768 wide; its height follows the screen (the ND screen in the panel photo is 395 x 416). */
function ndView(Hg){const ac=acState(),m=EFIS.mode,hT=ac.hdg+ac.vr;
  if(m==='ARC')return{m,ac,cx:385,cy:Hg-156,R:519,nm:EFIS.range,ctr:ac.pos,rot:hT,map:true};
  const cy=Math.round(Hg/2)+14;
  return{m,ac,cx:384,cy,R:282,nm:EFIS.range/2,ctr:m==='PLAN'&&EFIS.ctr?EFIS.ctr.pos:ac.pos,rot:m==='PLAN'?0:hT,map:m!=='LS'&&m!=='VOR'}}
function projF(V){const k=V.R/V.nm;return pos=>{const d=gc(V.ctr,pos);if(d<1e-6)return[V.cx,V.cy];const b=(brg(V.ctr,pos)-V.rot)*D2R;
  return[V.cx+d*k*Math.sin(b),V.cy-d*k*Math.cos(b)]}}

/* ---------- drawing ---------- */
function drawND(g,W,H,powered){g.save();g.setTransform(1,0,0,1,0,0);g.fillStyle='#000';g.fillRect(0,0,W,H);
  if(!powered){g.restore();return}
  const sc=W/768,Hg=H/sc;g.scale(sc,sc);const V=ndView(Hg),pj=projF(V),ac=V.ac,hdg=ac.hdg;g.lineCap='butt';g.lineJoin='round';
  /* no IR heading or position (alignment, ADIRS 1 off): red HDG flag, no compass, MAP NOT AVAIL (ROSE / ARC / PLAN) */
  if(typeof irOk==='function'&&!irOk(0)){const fl=typeof fbwFlagOn==='function'?fbwFlagOn('ndhdg',true):true;
    g.font=NF(30);g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ff0000';if(fl)g.fillText('HDG',384,V.m==='ARC'?Math.max(120,V.cy-V.R-20):V.cy-V.R-30);
    g.font=NF(26);g.fillText('MAP NOT AVAIL',384,V.cy-(V.m==='ARC'?V.R*0.45:0));
    g.font=NF(22);g.textAlign='left';g.fillStyle='#ffffff';g.fillText('GS',20,30);g.fillText('TAS',110,30);g.restore();return}
  if(typeof fbwFlagOn==='function')fbwFlagOn('ndhdg',false);
  const A=S.active,T=S.tmpy,to=toWpt(),inPlan=new Set();
  const label=(t,x,y,col,px,al)=>{g.font=NF(px||22);g.fillStyle=NC[col];g.textAlign=al||'left';g.textBaseline='middle';g.fillText(t,x,y)};
  if(V.map){
  g.save();g.beginPath();
  if(V.m==='PLAN'){/* PLAN: the map uses the whole screen outside the data fields (FlyByWire PlanModeUnderlay clip) */
    const ky=Hg/768;[[45,112],[140,112],[280,56],[488,56],[628,112],[723,112],[723,720],[114,720],[114,633],[45,633]].forEach(([x,y],i)=>i?g.lineTo(x,y*ky):g.moveTo(x,y*ky));g.closePath()}
  else g.arc(V.cx,V.cy,V.R,0,Math.PI*2);
  g.clip();const inMap=(x,y,m)=>V.m==='PLAN'?(x>-40&&x<808&&y>-40&&y<Hg+40):Math.hypot(x-V.cx,y-V.cy)<=V.R+(m||0);
  const line=(pts,col,dash,w)=>{g.strokeStyle=NC[col];g.lineWidth=w||3.5;g.setLineDash(dash||[]);g.beginPath();pts.forEach((p,i)=>{const[x,y]=pj(p);i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();g.setLineDash([])};
  const diamond=(x,y,col,s)=>{g.beginPath();g.moveTo(x,y-s);g.lineTo(x+s,y);g.lineTo(x,y+s);g.lineTo(x-s,y);g.closePath();g.strokeStyle=NC[col];g.lineWidth=3;g.stroke()};
  const star=(x,y,col)=>{g.strokeStyle=NC[col];g.lineWidth=3;g.beginPath();for(let i=0;i<4;i++){const a=i*Math.PI/4;g.moveTo(x-11*Math.cos(a),y-11*Math.sin(a));g.lineTo(x+11*Math.cos(a),y+11*Math.sin(a))}g.stroke()};
  const fr=flying()&&!FL.ground?FL.fromIx:-1,geos=[];
  const displayGeo=(p,col,from)=>planGeo(p,col,from,showMissedApproach(p,V.m));
  if(A)geos.push([displayGeo(A,'g',fr),false]);
  if(T)geos.push([displayGeo(T,'y',fr),true]);
  if(S.secMode&&S.sec)geos.push([displayGeo(S.sec,'w'),'sec']);
  if(V.m==='PLAN'&&A&&I().altn&&DB.apt[I().altn]){const d=A.legs[idxK(A,'dest')],dp=legPos(d),ap=DB.apt[I().altn].pos,R=typeof altRte==='function'?altRte():{wpts:[],dct:true};const AL=typeof altArrLegs==='function'?altArrLegs():[],wp=R.wpts.map(id=>DB.wpt[id]).filter(Boolean),wa=AL.map(l=>DB.wpt[l.id]);line([dp,...wp,...(R.dct||AL.length?[...wa,ap]:[])],'b',[14,10]);   /* with its STAR and approach */
    AL.forEach(l=>{const q=DB.wpt[l.id],[x,y]=pj(q);if(!inMap(x,y,30))return;diamond(x,y,'b',9);label(l.id,x+16,y+2,'b',26)});
    R.wpts.forEach(id=>{const q=DB.wpt[id];if(!q)return;const[x,y]=pj(q);if(!inMap(x,y,30))return;diamond(x,y,'b',9);label(id,x+16,y+2,'b',26)});   /* ALTN F-PLN waypoints: cyan diamond and name */
    const[x,y]=pj(ap);star(x,y,'b');label(I().altn,x+16,y+2,'b')}
  /* offset: the original route dashed between the entry point and the rejoin point, the offset path solid */
  const ofR=p=>{if(!p||!p.ofst)return null;const ie=p.legs.findIndex(l=>l.seg==='arr'||l.k==='dest');return[p.ofst.ix0??0,ie]};
  const oA=ofR(A),oT=ofR(T);
  /* HDG / TRK (NAV not engaged): the active F-PLN dashed and a solid green track line from the aircraft (actual track, wind drift included) */
  const trkMode=flying()&&!FL.ground&&['HDG','TRK','RWY TRK','GA TRK'].includes(FL.lat);
  const rA=radInGeo(A),gI=!rA&&typeof interceptGeo==='function'?interceptGeo():null,rInt=rA&&rA.path||gI&&gI.path,iLeg=gI?gI.legIx:rA?rA.wi:null,rT0=T?T.legs.findIndex(l=>l.k==='tp'&&l.radIn!=null):-1,rT=rT0>=0?T.legs.findIndex((q,i)=>i>rT0&&(q.k==='wpt'||q.k==='dest')):-1;   /* the radial is drawn with the leg to the fix */
  for(const[G,tm]of geos){const o=tm===true?oT:tm?null:oA;for(const L of G.lines){const inO=o&&L.ix!=null&&L.ix>o[0]&&L.ix<=o[1];
    /* RADIAL IN: intercept path drawn below; otherwise the radial dashed out to the edge of the display (and the temporary one, yellow) */
    if(!tm&&rA&&!rA.cap&&L.ix===rA.wi){if(!rInt)line([rA.far,rA.W],L.col,[16,10]);continue}
    /* NAV armed with an intercept: the intercepted leg is drawn from the intercept (below), the legs before it stay dashed */
    if(!tm&&gI&&L.ix!=null){if(L.ix===gI.legIx)continue;if(L.ix<gI.legIx){line(L.pts,L.col,[16,10]);continue}}
    if(tm===true&&rT>=0&&L.ix===rT){const pl=L.pts,W=pl[pl.length-1];line([dst(W,brg(W,pl[0]),300),W],'y',[16,10]);continue}
    line(L.pts,tm==='sec'?'w':tm?'y':L.col,tm===true||inO||(!tm&&trkMode&&!rInt)?[16,10]:null)}}
  if(rInt){const iG=rA&&rA.path?rA:gI;line(iG.path,'g',null);const[x,y]=pj(iG.I);g.beginPath();g.arc(x,y,7,0,7);g.strokeStyle=NC.g;g.lineWidth=3;g.stroke()}   /* intercept point */
  for(const[pl,c]of[[A,'g'],[T,'y']]){if(!pl||!pl.ofst)continue;let Pp=null;try{Pp=pl===A&&flying()&&FL.path?FL.path:buildPath(pl)}catch(e){}
    if(Pp&&Pp.ofstStart!=null){const seg=Pp.pts.filter(q=>q.s>=Pp.ofstStart-0.01&&q.s<=Pp.ofstEnd+0.01).map(q=>q.p);if(seg.length>1)line(seg,c,c==='y'||trkMode?[16,10]:null)}}
  if(trkMode&&FL.pos&&!rInt)line([FL.pos,dst(FL.pos,FL.trkT,V.nm*2.5)],'g',null,3.5);
  if(typeof ndFixInfo==='function')ndFixInfo(g,pj,V);
  /* one runway only: the departure runway until the departure is flown, then the runway of the approach (FBW) */
  const useDest=flying()&&(FL.ground?['ROLLOUT','STOP'].includes(FL.stage):(['CRZ','DES','APPR','GA','DONE'].includes(S.phase)||(A&&FL.fromIx>=A.legs.reduce((m,l,i)=>l.seg==='dep'||l.k==='orig'?i:m,0))));
  const rws=geos.length?geos[0][0].rwys.filter(r=>r.k===(useDest?'dest':'orig')):[];
  for(const r of rws){const[x1,y1]=pj(r.pos);
    if(r.crsT!=null){let[x2,y2]=pj(dst(r.pos,r.crsT,r.len));let dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy);
      if(L<16){const k=16/Math.max(L,1e-3);dx*=k;dy*=k;L=16}
      const nx=-dy/L*4,ny=dx/L*4;g.strokeStyle=NC.w;g.lineWidth=2.5;g.beginPath();
      g.moveTo(x1+nx,y1+ny);g.lineTo(x1+dx+nx,y1+dy+ny);g.moveTo(x1-nx,y1-ny);g.lineTo(x1+dx-nx,y1+dy-ny);g.stroke();
      if(!(V.m==='ARC'&&Math.hypot(x1-V.cx,y1-V.cy)<40))label(r.id+r.rwy,x1+16,y1+20,'w')}
    else{star(x1,y1,'w');label(r.id,x1+16,y1+2,'w')}}
  for(const[G]of geos)G.wpts.forEach(w=>inPlan.add(w.id));
  if(EFIS.wpt)for(const[id,pos]of Object.entries(DB.wpt)){if(inPlan.has(id))continue;const[x,y]=pj(pos);
    if(!inMap(x,y))continue;diamond(x,y,'m',7);label(id,x+12,y+2,'m',19)}
  /* VOR D / NDB options: navaids from OurAirports (magenta) */
  if((EFIS.vord||EFIS.ndb)&&DB.nav)for(const[id,n]of Object.entries(DB.nav)){const isN=/^NDB/.test(n.type);if(isN?!EFIS.ndb:!EFIS.vord)continue;
    const[x,y]=pj(n.pos);if(!inMap(x,y))continue;g.strokeStyle=NC.m;g.lineWidth=2.5;g.beginPath();
    if(isN){g.moveTo(x,y-11);g.lineTo(x+10,y+7);g.lineTo(x-10,y+7);g.closePath()}
    else{if(n.type!=='DME'){g.moveTo(x-12,y);g.lineTo(x+12,y);g.moveTo(x,y-12);g.lineTo(x,y+12)}if(n.type!=='VOR')g.arc(x,y,8,0,Math.PI*2)}
    g.stroke();label(id,x+14,y+14,'m',21)}
  if(EFIS.arpt){const used=new Set([A&&A.legs[0].id,A&&A.legs[idxK(A,'dest')].id,I().altn]);
    for(const[id,ap]of Object.entries(DB.apt)){if(used.has(id))continue;const[x,y]=pj(ap.pos);star(x,y,'m');label(id,x+16,y+2,'m')}}
  for(const[G,tm]of geos)for(const w of G.wpts){const[x,y]=pj(w.pos);if(!inMap(x,y,30))continue;
    const col=tm==='sec'?'w':tm?'y':(to&&w.id===to.id&&w.col==='g')?'w':w.col;diamond(x,y,col,9);label(w.id,x+16,y+2,col,26);
    if(EFIS.cstr&&!tm&&(w.alt||w.spd)){let yy=y+27;if(w.alt){label(fAlt(w.alt),x+16,yy,'m',24);yy+=25}if(w.spd)label(String(w.spd),x+16,yy,'m',24)}
    /* altitude constraint circle: in flight magenta if predicted met, amber if missed, white if not taken into account (NAV or managed vertical mode not engaged) */
    if(!tm&&w.alt&&(EFIS.cstr||flying())){let cc='m';if(flying()){const vp=vPred(),q=vp&&vp.wp[w.ix];cc=FL.lat!=='NAV'||!(vp&&vp.mgd)?'w':q&&!q.met?'a':'m'}
      g.strokeStyle=NC[cc]||NC.m;g.lineWidth=2.5;g.beginPath();g.arc(x,y,17,0,Math.PI*2);g.stroke()}}
  g.restore()}
  /* compass scale: ticks outward, numbers tangential, big every 30 degrees */
  const pol=(a,r)=>[V.cx+r*Math.sin(a*D2R),V.cy-r*Math.cos(a*D2R)];
  const tick=(a,r1,r2,col,w)=>{const[x1,y1]=pol(a,r1),[x2,y2]=pol(a,r2);g.strokeStyle=NC[col||'w'];g.lineWidth=w||3;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()};
  const num=(h,a)=>{const n=((h%360)+360)%360/10,big=n%3===0,[x,y]=pol(a,V.R+(big?46:40));g.save();g.translate(x,y);g.rotate(a*D2R);
    g.font=NF(big?41:27);g.fillStyle=NC.w;g.textAlign='center';g.textBaseline='middle';g.fillText(String(n),0,0);g.restore()};
  const ring=(r,a1,lab)=>{g.strokeStyle=NC.w;g.lineWidth=4.5;g.setLineDash([19,12]);g.beginPath();g.arc(V.cx,V.cy,r,-Math.PI/2-a1*D2R,-Math.PI/2+a1*D2R);g.stroke();g.setLineDash([]);
    if(lab!=null)[-61,61].forEach(a=>{const[x,y]=pol(a,r*0.91);label(String(lab),x,y,'b',27,'center')})};
  const rl=x=>Number.isInteger(x)?x:x.toFixed(1);
  const selHdg=sweep=>{const sh=selHdgVal();if(sh==null)return;const d=((sh-hdg+540)%360)-180,v=String(sh).padStart(3,'0');
    if(Math.abs(d)<=sweep){const[x,y]=pol(d,V.R);g.save();g.translate(x,y);g.rotate(d*D2R);g.strokeStyle=NC.b;g.lineWidth=3.5;g.beginPath();g.moveTo(0,-2);g.lineTo(-11,-22);g.lineTo(11,-22);g.closePath();g.stroke();g.restore()}
    else if(V.m==='ARC'){if(d<0)label(v,24,150,'b',27);else label(v,744,150,'b',27,'right')}};
  if(V.m==='ARC'){ring(V.R/4,90,null);ring(V.R/2,81,rl(EFIS.range/2));ring(V.R*3/4,65,rl(EFIS.range*3/4));
    g.strokeStyle=NC.w;g.lineWidth=3.5;g.beginPath();g.arc(V.cx,V.cy,V.R,-Math.PI/2-1.25,-Math.PI/2+1.25);g.stroke();
    for(let h=Math.ceil((hdg-70)/5)*5;h<=hdg+70;h+=5){const a=h-hdg;tick(a,V.R,V.R+(h%10?13:22));if(h%10===0)num(h,a)}
    selHdg(48);tick(0,V.R-18,V.R+20,'ac',6)}
  else{const k=V.R/250;ring(V.R/2,180,null);
    /* range labels lower left of the rings (FlyByWire ROSE/PLAN underlay, every ROSE mode) */
    if(V.m!=='ARC'){label(String(rl(EFIS.range/4)),V.cx-74*k,V.cy+84*k,'b',25);label(String(rl(EFIS.range/2)),V.cx-172*k,V.cy+166*k,'b',25)}
    g.strokeStyle=NC.w;g.lineWidth=3.5;g.beginPath();g.arc(V.cx,V.cy,V.R,0,Math.PI*2);g.stroke();
    if(V.m==='PLAN')[['N',0],['E',90],['S',180],['W',270]].forEach(([t,a])=>{const[x,y]=pol(a,V.R*0.856);label(t,x,y,'w',29,'center');
      const[ax,ay]=pol(a,V.R*0.97),[b1x,b1y]=pol(a-1.4,V.R*0.932),[b2x,b2y]=pol(a+1.4,V.R*0.932);g.fillStyle=NC.w;g.beginPath();g.moveTo(ax,ay);g.lineTo(b1x,b1y);g.lineTo(b2x,b2y);g.closePath();g.fill()});
    /* ROSE (FlyByWire RoseModeOverlayHeadingRing): ticks outward from the ring, 12 (10 deg) and 6 (5 deg) long; a figure every 30 deg only
       (0, 3, 6 ... 33), all the same size */
    else{for(let h=0;h<360;h+=5){const a=h-hdg;tick(a,V.R,V.R+(h%10?6:12)*k,'w',2.5*k);
        if(h%30===0){const[x,y]=pol(a,V.R+30*k);g.save();g.translate(x,y);g.rotate(a*D2R);g.font=NF(27);g.fillStyle=NC.w;g.textAlign='center';g.textBaseline='middle';g.fillText(String(h/10),0,0);g.restore()}}selHdg(180);tick(0,V.R-18,V.R+20,'ac',6);
      /* FlyByWire RoseModeUnderlay: fixed white triangles every 45 deg (not at 12 o'clock) and range ticks every 30 deg on the inner (R 62) ring */
      g.save();g.translate(V.cx,V.cy);g.scale(k,k);g.fillStyle=NC.w;g.strokeStyle=NC.w;g.lineWidth=2;g.lineCap='round';
      for(let a=45;a<360;a+=45){g.save();g.rotate(a*D2R);g.beginPath();g.moveTo(0,-252);g.lineTo(-5,-261);g.lineTo(5,-261);g.closePath();g.fill();g.restore()}
      for(let a=0;a<360;a+=30){g.save();g.rotate(a*D2R);g.beginPath();g.moveTo(0,-57);g.lineTo(0,-67);g.stroke();g.restore()}
      g.restore();if(V.m==='VOR'||V.m==='LS')ndRoseRadio(g,V,k)}}
  /* VOR / ADF bearing pointers and the bottom-corner radio info: FlyByWire RadioNeedle / RadioNavInfo port (GPL-3.0) */
  if(V.m!=='PLAN'){ndNeedles(g,V,Hg);[1,2].forEach(n=>ndRadioInfo(g,V,Hg,n))}
  /* pseudo waypoints on the route: T/C or level-off (cyan), T/D (white), DECEL (magenta D) */
  if(V.map&&A&&!T){const pw=pseudoWpts();if(pw)pw.forEach(q=>{const[x,y]=pj(q.pos);if(V.m==='PLAN'?(x<30||x>738||y<90||y>Hg-40):Math.hypot(x-V.cx,y-V.cy)>V.R)return;g.lineWidth=3;
    if(q.k==='D'){g.strokeStyle=NC.m;g.beginPath();g.arc(x,y,11,0,7);g.stroke();label('D',x,y+1,'m',18,'center');return}
    g.strokeStyle=NC[q.c];g.beginPath();
    /* drawn so that the arrow tip sits on the route at the computed point */
    if(q.k==='up'){g.moveTo(x-38,y+12);g.lineTo(x-20,y);g.lineTo(x,y);g.moveTo(x-8,y-6);g.lineTo(x,y);g.lineTo(x-8,y+6)}
    else if(q.k==='dn'){g.moveTo(x-38,y-12);g.lineTo(x-20,y);g.lineTo(x,y);g.moveTo(x-8,y-6);g.lineTo(x,y);g.lineTo(x-8,y+6)}
    else if(q.k==='sc'){g.moveTo(x-36,y+12);g.lineTo(x-16,y+12);g.lineTo(x,y);g.moveTo(x-10,y-1);g.lineTo(x,y);g.lineTo(x-2,y+10)}
    else{g.moveTo(x-36,y-12);g.lineTo(x-16,y-12);g.lineTo(x,y);g.moveTo(x-10,y+1);g.lineTo(x,y);g.lineTo(x-2,y-10)}
    g.stroke()})}
  /* aircraft symbol */
  const plane=(x,y,rot)=>{g.save();g.translate(x,y);g.rotate(rot*D2R);g.strokeStyle=NC.ac;g.lineWidth=7;g.beginPath();
    g.moveTo(0,-33);g.lineTo(0,35);g.moveTo(-37,-3);g.lineTo(37,-3);g.moveTo(-14,27);g.lineTo(14,27);g.stroke();g.restore()};
  if(V.m==='PLAN'){const[x,y]=pj(ac.pos);if(x>40&&x<728&&y>100&&y<Hg-60)plane(x,y,ac.hdg+ac.vr)}else plane(V.cx,V.cy,0);
  /* data fields */
  g.textBaseline='alphabetic';g.textAlign='left';
  g.font=NF(22);g.fillStyle=NC.w;g.fillText('GS',12,40);g.font=NF(31);g.fillStyle=NC.g;g.fillText(flying()?String(Math.round(FL.gs)):'0',56,40);
  g.font=NF(22);g.fillStyle=NC.w;g.fillText('TAS',124,40);g.font=NF(31);g.fillStyle=NC.g;g.fillText(flying()&&FL.tas>=60?String(Math.round(FL.tas)):'---',176,40);
  /* approach of the active F-PLN: its name at the top centre (ILS34R-Z, RNP16C, VOR31-2) */
  /* FlyByWire GuidanceController: shown after the cruise phase, or in cruise within 250 NM of the destination; nothing for a runway alone */
  {const ap=S.active&&S.active.appr,dd=flying()&&FL.path?FL.path.sThr-FL.s:1e9,shw=flying()&&(['DES','APPR','GA'].includes(S.phase)||S.phase==='CRZ'&&dd<250);
   if(shw&&ap&&!/^RWY/.test(ap)&&(APPRS[destId()]||{})[ap]){const m=ap.match(/^(ILS|LOC|RNP|VOR)(\d\d[LCR]?)([YZ])$/),nm=m?m[1]+m[2]+'-'+m[3]:ap;
    g.textAlign='center';g.font=NF(29);g.fillStyle=NC.g;g.fillText(nm,384,40);g.textAlign='left'}}
  /* wind: true direction / speed, and an arrow showing where it blows relative to the heading (above 100 kt TAS and 2 kt of wind) */
  {const w=flying()&&FL.wind&&FL.tas>=100&&FL.wind.spd>=2?FL.wind:null;
   g.font=NF(31);g.fillStyle=NC.g;g.fillText(w?String(Math.round(w.dir)%360||360).padStart(3,'0'):'---',6,74);g.fillStyle=NC.w;g.fillText('/',56,74);g.fillStyle=NC.g;g.fillText(w?String(Math.round(w.spd)):'---',70,74);
   if(w){g.save();g.translate(30,104);g.rotate((w.dir+180-FL.hdgT)*D2R);g.strokeStyle=NC.g;g.lineWidth=3;g.beginPath();g.moveTo(0,20);g.lineTo(0,-20);g.moveTo(-8,-9);g.lineTo(0,-20);g.lineTo(8,-9);g.stroke();g.restore()}}
  if(to&&to.pos&&V.map){const b=Math.round((brg(ac.pos,to.pos)-ac.vr+360)%360)||360,d=gc(ac.pos,to.pos);
    g.textAlign='left';g.font=NF(31);g.fillStyle=NC.w;g.fillText(to.id,520,40);
    g.textAlign='right';g.fillStyle=NC.g;g.fillText(String(b).padStart(3,'0')+'°',756,40);
    g.fillText(d<20?d.toFixed(1):String(Math.round(d)),708,76);g.font=NF(23);g.fillStyle=NC.b;g.fillText('NM',756,76)}
  if(T){g.textAlign='center';g.font=NF(20);g.fillStyle=NC.y;g.fillText('TMPY',384,Hg-20)}
  /* message box (GPS PRIMARY until cleared on the MCDU) */
  if(hasMsg('GPS PRIMARY')){const bw=438,bx=384-bw/2,by=Hg-70;g.strokeStyle=NC.w;g.lineWidth=2.5;g.strokeRect(bx,by,bw,33);label('GPS PRIMARY',384,by+18,'w',27,'center')}
  g.restore()}

/* ---------- ROSE VOR / ROSE LS (FlyByWire RoseVorPage, RoseLSPage, VorInfoIndicator, IlsInfoIndicator, Glideslope) ----------
   Drawn in FlyByWire's 768 grid (rose centre 384,384, R 250), scaled onto this ND's rose. Course pointer and deviation bar turn with
   (course - heading); deviation dots at 74 px (VOR 5 deg a dot, LOC 0.8 deg a dot); glideslope scale at x 750, 64 px a dot (0.4 deg). */
/* ---- VOR / ADF bearing pointers: FlyByWire A32NX RadioNeedle.tsx (GPL-3.0), paths in the 768 ND grid.
   ARC: centre (384,620), arc R 492, clipped to the ARC map area. ROSE (NAV/VOR/LS): centre (384,384), R 250. Not shown in PLAN.
   VOR white, ADF green; 1 = single needle, 2 = double needle. The VOR needle follows the bearing with FBW's 800 ms lag. ---- */
const NDL={
  vor:{ARC:['M384,251 L384,179 M384,128 L384,155 L370,179 L398,179 L384,155 M384,1112 L384,1085 M384,989 L384,1061 L370,1085 L398,1085 L384,1061',
            'M377,251 L377,219 L370,219 L384,195 L398,219 L391,219 L391,251 M384,195 L384,128 M384,1112 L384,1045 M377,989 L377,1045 L391,1045 L391,989'],
       ROSE:['M384,257 L384,185 M384,134 L384,161 L370,185 L398,185 L384,161 M384,634 L384,607 M384,511 L384,583 L370,607 L398,607 L384,583',
            'M377,257 L377,225 L370,225 L384,201 L398,225 L391,225 L391,256 M384,201 L384,134 M384,634 L384,567 M377,511 L377,567 L391,567 L391,511']},
  adf:{ARC:['M384,251 L384,128 M370,179 L384,155 L398,179 M384,1112 L384,989 M370,1085 L384,1061 L398,1085',
            'M370,251 L370,219 L384,195 L398,219 L398,251 M384,195 L384,128 M384,1112 L384,1023 M370,989 L370,1040 L384,1023 L398,1040 L398,989'],
       ROSE:['M384,257 L384,134 M370,185 L384,161 L398,185 M384,634 L384,511 M370,607 L384,583 L398,607',
            'M370,257 L370,225 L384,201 L398,225 L398,257 M384,201 L384,134 M384,634 L384,545 M370,511 L370,562 L384,545 L398,562 L398,511']},
  arcClip:'M0,312 a492,492 0 0 1 768,0 L768,562 L648,562 L591,625 L591,768 L174,768 L174,683 L122,625 L0,625 L0,312',
  filt:{},id:{},t:0};
/* received: VOR about 130 NM, NDB about 75 NM (the needle and ident need the signal; otherwise the frequency shows) */
function navRx(st){return !!st&&gc(acState().pos,st.pos)<(st.adf?75:130)}
function ndNeedles(g,V,Hg){const arc=V.m==='ARC',k=V.R/(arc?492:250),oy=arc?620:384,now=performance.now(),dt=Math.min(now-(NDL.t||now),100);NDL.t=now;
  g.save();g.translate(V.cx,V.cy);g.scale(k,k);g.translate(-384,-oy);
  if(arc)g.clip(new Path2D(NDL.arcClip));
  g.lineCap='round';g.lineJoin='round';
  [1,2].forEach(n=>{const st=navStation(n);if(!navRx(st)){delete NDL.filt[n];return}
    const raw=((brg(V.ac.pos,st.pos)-V.rot)%360+360)%360;let b=raw;
    /* FBW 800 ms lag in flight only (the ND redraws continuously); on the ground, or for a newly tuned station, the needle shows the bearing at once */
    if(!st.adf){const f=NDL.filt[n],live=typeof flying==='function'&&flying()&&FL.running&&NDL.id[n]===st.id;
      if(f!=null&&live){const d=((raw-f)%360+540)%360-180;b=Math.abs(d)<0.1?f:(f+dt/800*d+360)%360}NDL.filt[n]=b;NDL.id[n]=st.id}
    const d=new Path2D(NDL[st.adf?'adf':'vor'][arc?'ARC':'ROSE'][n-1]);
    g.save();g.translate(384,oy);g.rotate(b*D2R);g.translate(-384,-oy);
    g.strokeStyle='#000';g.lineWidth=3.7+2;g.stroke(d);g.strokeStyle=st.adf?NC.g:NC.w;g.lineWidth=3.2;g.stroke(d);g.restore()});
  g.restore()}
/* ---- bottom-corner VOR/ADF info: FlyByWire RadioNavInfo.tsx (GPL-3.0). Symbol, VOR1/ADF1 label, ident when received
   (frequency otherwise, decimals small), DME distance green (--- without DME), NM cyan, M underlined when manually tuned ---- */
function ndRadioInfo(g,V,Hg,n){const sw=EFIS['nav'+n];if(sw==='OFF')return;const adf=sw==='ADF',st=navStation(n),rx=navRx(st),oy=Hg-768,x=n===1?37:668,col=adf?NC.g:NC.w;
  g.save();g.translate(0,oy);g.lineCap='round';g.lineJoin='round';
  const sym=adf?(n===1?'M31,686 L25,680 L19,686 M25,680 L25,719':'M749,719 L749,696 L743,690 L737,696 L737,719 M743,690 L743,675')
               :(n===1?'M25,675 L25,680 L37,696 L13,696 L25,680 M25,696 L25,719':'M749,719 L749,696 L755,696 L743,680 L731,696 L737,696 L737,719 M743,680 L743,675');
  g.strokeStyle=col;g.lineWidth=2;g.stroke(new Path2D(sym));
  const T=(t,tx,ty,c,px,al)=>{g.font=NF(px);g.fillStyle=c;g.textAlign=al||'left';g.textBaseline='alphabetic';g.fillText(t,tx,ty);return g.measureText(t).width};
  T((adf?'ADF':'VOR')+n,x,692,col,24);
  const r=S.rad||{},man=r[(adf?'adf':'vor')+n],fq=st?(st.freq??(man&&man.freq)):(man&&man.freq);
  if(st&&rx)T(st.id,x,722,col,24);
  else if(fq){if(adf)T(String(Math.floor(fq)),x,722,col,24);else{const[i,dd]=(+fq).toFixed(2).split('.'),x0=n===2?x-26:x;const w=T(i,x0,722,col,24);T('.'+dd,x0+w,722,col,20)}}
  if(!adf){const dme=st&&rx&&/DME|TAC/.test(st.type)?gc(V.ac.pos,st.pos):0,sx=n===1?-16:0;
    if(dme>0){const xr=(dme>20?x+46:x+58)+sx;if(dme>=20)T(dme.toFixed(0),xr,759,NC.g,24,'right');else{const[i,dd]=dme.toFixed(1).split('.');g.font=NF(20);const wd=g.measureText('.'+dd).width;T('.'+dd,xr,759,NC.g,20,'right');T(i,xr-wd,759,NC.g,24,'right')}}
    else T('---',x+58+sx,759,NC.g,24,'right');
    T('NM',x+66+sx,759,NC.b,20)}
  if(man&&man.id){const tx=n===1?138:616,w=T('M',tx,720,NC.w,20);g.fillRect(tx,722,w,1.5)}
  g.restore()}
function ndRoseRadio(g,V,k){const ac=V.ac,hdg=ac.hdg,vor=V.m==='VOR',r=S.rad||{},wrap=a=>((a%360)+540)%360-180;
  let st=null,crs=null,cdi=null,toward=true,gs=null,freq=null,ident='',man=false,ilsOk=false;
  if(vor){st=(()=>{const sw=EFIS.nav1;EFIS.nav1='VOR';try{return navStation(1)}finally{EFIS.nav1=sw}})();   /* ROSE VOR shows VOR 1 whatever the VOR/ADF selector */
    const tuned=r.vor1;man=!!(tuned&&tuned.id);if(st&&!st.adf){freq=st.freq||(tuned&&tuned.freq)||null;ident=st.id;crs=r.crs1}
    if(st&&!st.adf&&crs!=null&&gc(ac.pos,st.pos)<130){const dev=wrap(brg(ac.pos,st.pos)-(st.var??ac.vr)-crs);
      if(Math.abs(dev)<=90)cdi=dev;else{toward=false;cdi=-wrap(dev+180)}}}
  else{const p=S.active,ap=p&&p.appr&&(APPRS[destId()]||{})[p.appr],auto=ap&&/^(ILS|LOC)/.test(p.appr);
    const ls=r.ls||(auto?{id:ap.nav,freq:ap.freq??null}:null);man=!!r.ls;
    if(ls){freq=ls.freq;ident=ls.id||'';crs=r.lsCrs!=null?r.lsCrs:(auto?ap.crs:null);
      if(auto){const d=destRwy(),thr=d.r.pos,crsT=d.r.crs+(d.a.var||0),pos0=flying()?FL.pos:ac.pos,dist=gc(pos0,thr),ang=wrap(brg(pos0,thr)-crsT);
        if(dist<25&&Math.abs(ang)<35){ilsOk=true;cdi=ang/0.8*5;   /* in VOR degrees for the common scale: 0.8 deg of LOC = 1 dot */
          if(/^ILS/.test(p.appr)){const G=typeof profGeo==='function'?profGeo():null,base=G?G.B[0][1]:d.tdze+50,gpa=G?Math.atan(G.fs/6076.12)/D2R:3,alt0=flying()?FL.alt:(d.tdze),gsAng=Math.atan2(alt0-base,Math.max(0.1,dist)*6076)/D2R;gs=(gsAng-gpa)/0.4}}}}}
  const col=vor?NC.b:NC.m,sh='#000';
  g.save();g.translate(V.cx,V.cy);g.scale(k,k);g.translate(-384,-384);g.lineCap='round';g.lineJoin='round';
  const P=(d,c,w)=>{g.strokeStyle=c;g.lineWidth=w;g.stroke(new Path2D(d))};
  if(crs!=null){g.save();g.translate(384,384);g.rotate(wrap(crs-hdg)*D2R);g.translate(-384,-384);
    g.strokeStyle=NC.w;g.lineWidth=3;[236,310,458,532].forEach(x=>{g.beginPath();g.arc(x,384,5,0,7);g.stroke()});
    if(freq){P('M352,256 L416,256 M384,134 L384,294 M384,474 L384,634',sh,4.5+3);P('M352,256 L416,256 M384,134 L384,294 M384,474 L384,634',col,4)}
    if(cdi!=null){const px=Math.max(-12,Math.min(12,cdi))*74/5;
      if(vor){g.save();g.translate(px,toward?0:160);if(!toward){g.translate(384,304);g.rotate(Math.PI);g.translate(-384,-304)}P('M372,322 L384,304 L396,322',sh,7.5);P('M372,322 L384,304 L396,322',col,4);g.restore()}
      g.save();g.translate(px,0);P('M384,304 L384,464',sh,7.5);P('M384,304 L384,464',col,4);g.restore()}
    g.restore()}
  g.restore();
  /* glideslope scale (LS only): at x 750 of the screen, beside the rose (not scaled with it) */
  if(!vor){g.save();g.translate(750,V.cy);g.scale(1,k);g.translate(-750,-384);g.lineCap='round';g.lineJoin='round';
    g.strokeStyle=NC.w;g.lineWidth=2.5;[-128,-64,64,128].forEach(y=>{g.beginPath();g.ellipse(750,384+y,4,4/k,0,0,7);g.stroke()});
    g.strokeStyle=NC.y;g.lineWidth=5/k;g.beginPath();g.moveTo(738,384);g.lineTo(762,384);g.stroke();
    if(gs!=null){const px=gs*64;g.save();g.translate(750,384);g.lineWidth=3;
      if(px<128){g.save();g.translate(0,Math.max(-128,px));P('M10,0 L0,-16 L-10,0',NC.m,3);g.restore()}
      if(px>-128){g.save();g.translate(0,Math.min(128,px));P('M-10,0 L0,16 L10,0',NC.m,3);g.restore()}g.restore()}g.restore()}
  /* info top right (Layer 748,28) */
  const T=(t,x,y,c,px,al)=>{g.font=NF(px);g.fillStyle=c;g.textAlign=al||'right';g.textBaseline='alphabetic';g.fillText(t,x,y)};
  const X=748,Y=28;T((vor?'VOR':'ILS')+'1',X-102,Y,NC.w,25);
  if(freq){const[a,b]=freq.toFixed(2).split('.');g.font=NF(20);const wb=g.measureText('.'+b).width;T('.'+b,X,Y,vor?NC.w:NC.m,20);T(a,X-wb,Y,vor?NC.w:NC.m,25)}
  T('CRS',X-56,Y+30,NC.w,25);
  {const ct=freq&&crs!=null?String(Math.round(crs)%360||360).padStart(3,'0'):'---';g.font=NF(25);const wd=g.measureText('°').width;T('°',X+20,Y+30,NC.b,25);T(ct,X+20-wd,Y+30,vor?NC.b:NC.m,25)}
  if(freq&&man){T('M',X-80,Y+58,NC.w,20);g.font=NF(20);const w=g.measureText('M').width;g.strokeStyle=NC.w;g.lineWidth=1.5;g.beginPath();g.moveTo(X-80-w,Y+61);g.lineTo(X-80,Y+61);g.stroke()}
  T(ident,X,Y+60,vor?NC.w:NC.m,25)}

/* ---------- pseudo waypoints from the vertical profile ---------- */
let _pwCache={sig:null,P:null};
function pseudoWpts(){try{const out=[],crz=I().crz*100;if(!S.active||!S.active.appr||!I().crz)return null;
  let P,s0,alt0,vs0;if(flying()){P=FL.path;s0=FL.s;alt0=FL.alt;vs0=FL.vs}else{const sig=planSig();if(_pwCache.sig!==sig){_pwCache={sig,P:buildPath()}}P=_pwCache.P;s0=0;alt0=elevO();vs0=0}
  const at=s=>posAt(P,Math.max(0,Math.min(P.len,s))).pos,td=P.sThr-tdDist(),A=FCU.alt;
  if(flying()&&!FL.ground){const climbing=['SRS','CLB','OP CLB','EXP CLB','V/S','FPA','ALT*'].includes(FL.ver)&&FL.vs>200,desc=FL.vs<-200&&!['G/S*','G/S','LAND','FLARE'].includes(FL.ver);
    const ct=cstTarget(),cw=ct!=null?(FL.cst.clbIx!=null&&FL.ver!=='DES'&&FL.verArm[0]!=='DES'?FL.cst.clbIx:FL.cst.desIx):null;
    /* level-off arrows: only in NAV, on the route at the distance flown along it to the altitude (the tip touches the route line);
       none in HDG / TRK or any other lateral mode */
    const along=d=>at(s0+d),nav=FL.lat==='NAV';
    if(!nav){if(['HDG','TRK','RWY TRK','GA TRK'].includes(FL.lat)&&((climbing&&A>alt0)||(desc&&A<alt0))){   /* HDG / TRK: on the green track line */
      /* with an intercept (NAV armed, the track line replaced by the intercept path): on the track up to the intercept point, then on the
         route beyond it, so the arrow always sits on a drawn line */
      const d=Math.max(0,(A-alt0)/(FL.vs||1)*60*FL.gs/3600),ig=typeof interceptGeo==='function'?interceptGeo():null,dI=ig?gc(FL.pos,ig.I):null;
      out.push({k:climbing?'up':'dn',c:A===crz?'w':'b',pos:ig&&d>dI-ig.L?at(ig.s+(d-(dI-ig.L))*0.98):dst(FL.pos,FL.trkT,d)})}}
    else if(ct!=null){const up=ct>alt0+30||FL.verArm.includes('CLB')&&ct>=alt0-30;
      if(Math.abs(ct-alt0)>30&&Math.abs(FL.vs)>200){const d=Math.max(0,(ct-alt0)/FL.vs*60*FL.gs/3600);out.push({k:up?'up':'dn',c:'m',pos:along(d)})}
      /* start of climb (cyan) or descent (white) again at the constraint waypoint */
      const pt=cw!=null&&FL.path.pts.find(q=>q.ix===cw);if(pt&&pt.s>s0)out.push({k:up?'sc':'td',c:up?'b':'w',pos:at(pt.s)})}
    else if((climbing&&A>alt0)||(desc&&A<alt0)){const t=(A-alt0)/(FL.vs||1)*60,d=Math.max(0,t*FL.gs/3600);const c=A===crz?'w':'b';
      out.push({k:climbing?'up':'dn',c,pos:along(d)})}}
  else if(!flying()){out.push({k:'up',c:'w',pos:at(PM.climb(I().crz).d)});const vp=vPred();if(vp)vp.lv.forEach(q=>out.push({k:q.k,c:q.k==='up'?'m':'w',pos:at(q.s)}))}
  if(s0<td&&(!flying()||['CLB','CRZ','TAKEOFF'].includes(S.phase)))out.push({k:'td',c:'w',pos:at(td)});
  {const dn=decelNm();if(P.sThr-s0>dn&&(!flying()||S.phase!=='APPR'))out.push({k:'D',pos:at(P.sThr-dn)})}
  return out}catch(e){return null}}

/* ---------- 2D ND (in the panel photo) ---------- */
const IMG_ND='img/nd-bezel.webp',IMG_EFIS='img/efis.webp';
const ndC=$('#nd'),ndG=ndC?ndC.getContext('2d'):null;
if($('#ndBezel'))$('#ndBezel').src=IMG_ND;
function drawND2D(){if(!ndG)return;drawND(ndG,ndC.width,ndC.height,true);efisUI()}
function ndFit(){if(!ndC)return;const v=ndC.ownerDocument.defaultView||window,d=v.devicePixelRatio||1,w=Math.round(ndC.clientWidth*d),h=Math.round(ndC.clientHeight*d);
  if(w&&(w!==ndC.width||h!==ndC.height)){ndC.width=w;ndC.height=h;drawND2D()}}
if(ndC)new ResizeObserver(ndFit).observe(ndC);

/* ---------- EFIS control panel (photo 676 x 401, live buttons and knobs) ---------- */
const EW=676,EH=401;
const EK={mode:{cx:342,cy:233,r:52,photo:45,ang:{LS:-90,VOR:-45,NAV:0,ARC:45,PLAN:90}},
          range:{cx:567,cy:231,r:52,photo:-90,ang:{10:-90,20:-45,40:0,80:45,160:90,320:135}}};
const EB=[['cstr',281],['wpt',365],['vord',449],['ndb',533],['arpt',617]];      /* x centres of the five pushbuttons */
const ELBL={mode:[['LS',247,232],['VOR',273,167],['NAV',343,147],['ARC',407,165],['PLAN',440,226],['NAV',268,147]],
            range:[[10,484,223],[20,505,168],[40,567,145],[80,628,165],[160,650,224],[320,636,280]]};   /* label centres measured on the photo */
const pct=(v,t)=>(v/t*100).toFixed(3)+'%';
function buildEfis(){const host=$('#efis');if(!host)return;
  let h=`<img class="efis-img" src="${IMG_EFIS}" alt="EFIS control panel">`;
  for(const[k,x]of EB)h+=`<button class="efb" type="button" data-efis="${k}" aria-label="${k.toUpperCase()}" style="left:${pct(x-36,EW)};top:${pct(70,EH)};width:${pct(72,EW)};height:${pct(48,EH)}"><i></i></button>`;
  for(const k of['mode','range']){const K=EK[k],d=2*K.r;
    h+=`<div class="knob" id="knob-${k}" style="left:${pct(K.cx-K.r,EW)};top:${pct(K.cy-K.r,EH)};width:${pct(d,EW)};height:${pct(d,EH)}"><img src="${IMG_EFIS}" alt="" style="width:${(EW/d*100).toFixed(2)}%;left:${(-(K.cx-K.r)/d*100).toFixed(2)}%;top:${(-(K.cy-K.r)/d*100).toFixed(2)}%"></div>`;
    h+=`<button class="kz" type="button" data-turn="${k}:-1" aria-label="Turn ${k} selector left" style="left:${pct(K.cx-K.r,EW)};top:${pct(K.cy-K.r,EH)};width:${pct(K.r,EW)};height:${pct(d,EH)}"></button>`;
    h+=`<button class="kz" type="button" data-turn="${k}:1" aria-label="Turn ${k} selector right" style="left:${pct(K.cx,EW)};top:${pct(K.cy-K.r,EH)};width:${pct(K.r,EW)};height:${pct(d,EH)}"></button>`;
    const lw=k==='range'?56:48,lh=k==='range'?36:28;   /* the range figures are short: larger targets than the text, as wide as the mode words */
    for(const[v,x,y]of ELBL[k])h+=`<button class="kl" type="button" data-efis="${k}:${v}" aria-label="${k} ${v}" style="left:${pct(x-lw/2,EW)};top:${pct(y-lh/2,EH)};width:${pct(lw,EW)};height:${pct(lh,EH)}"></button>`}
  h+=`<button type="button" class="efb2" id="efis-fd" data-efis="fd" aria-label="FD" style="left:${pct(67,EW)};top:${pct(330,EH)};width:${pct(70,EW)};height:${pct(45,EH)}"><i style="left:19%;width:60%;top:13%;height:31%"></i></button>`;
  h+=`<button type="button" class="efb2" id="efis-ls" data-efis="ls" aria-label="LS" style="left:${pct(150,EW)};top:${pct(330,EH)};width:${pct(70,EW)};height:${pct(45,EH)}"><i style="left:19%;width:60%;top:13%;height:31%"></i></button>`;
  h+=`<canvas class="qnh-disp" style="position:absolute;left:${pct(76,EW)};top:${pct(99,EH)};width:${pct(131,EW)};height:${pct(64,EH)};pointer-events:none"></canvas>`;
  h+=`<button type="button" class="fz knobz" id="efis-baro" aria-label="Baro knob: turn, pull STD, push QNH" style="left:${pct(108,EW)};top:${pct(213,EH)};width:${pct(84,EW)};height:${pct(84,EH)}"></button>`;
  h+=`<button type="button" class="kl" data-efis="inhg:1" aria-label="in Hg" style="left:${pct(66,EW)};top:${pct(186,EH)};width:${pct(46,EW)};height:${pct(24,EH)}"></button>`;
  h+=`<button type="button" class="kl" data-efis="inhg:0" aria-label="hPa" style="left:${pct(186,EW)};top:${pct(186,EH)};width:${pct(40,EW)};height:${pct(24,EH)}"></button>`;
  [[1,337,342],[2,567,345]].forEach(([n,cx,cy])=>{h+=`<span class="vsw" id="vsw${n}" style="left:${pct(cx-15,EW)};top:${pct(cy-15,EH)};width:${pct(30,EW)};height:${pct(30,EH)}"><i></i></span>`;
    h+=`<button type="button" class="kl" data-efis="nav${n}:ADF" aria-label="ADF ${n}" style="left:${pct(cx-62,EW)};top:${pct(cy-16,EH)};width:${pct(42,EW)};height:${pct(32,EH)}"></button>`;
    h+=`<button type="button" class="kl" data-efis="nav${n}:VOR" aria-label="VOR ${n}" style="left:${pct(cx+18,EW)};top:${pct(cy-16,EH)};width:${pct(48,EW)};height:${pct(32,EH)}"></button>`;
    h+=`<button type="button" class="kl" data-efis="nav${n}:OFF" aria-label="OFF ${n}" style="left:${pct(cx-24,EW)};top:${pct(cy+18,EH)};width:${pct(48,EW)};height:${pct(26,EH)}"></button>`});
  host.innerHTML=h;
  const qc=host.querySelector('.qnh-disp');new ResizeObserver(()=>{const d=devicePixelRatio||1;qc.width=Math.round(qc.clientWidth*d);qc.height=Math.round(qc.clientHeight*d);drawQnh()}).observe(qc);
  $('#efis-baro').addEventListener('click',e=>openKnob('baro',e.currentTarget));
  $('#efis-baro').addEventListener('wheel',e=>{e.preventDefault();fcuTurn('baro',e.deltaY<0?1:-1)},{passive:false});
  host.querySelectorAll('[data-efis]').forEach(b=>b.addEventListener('click',()=>{const[k,v]=b.dataset.efis.split(':');efisSet(k,v)}));
  host.querySelectorAll('[data-turn]').forEach(b=>b.addEventListener('click',()=>{const[k,d]=b.dataset.turn.split(':');efisTurn(k,+d)}))}
function drawQnh(){const c=$('#efis .qnh-disp');if(!c)return;const g=c.getContext('2d'),k=c.width/131;g.setTransform(k,0,0,k,0,0);
  g.fillStyle='#0b0a08';g.fillRect(0,0,131,64);g.fillStyle='#fde990';g.textBaseline='alphabetic';
  if(EFIS.std){g.font='34px AirbusFCU,monospace';g.textAlign='center';g.fillText('Std',65,52)}
  else{g.font='600 13px "Helvetica Neue",Arial,sans-serif';g.textAlign='right';g.fillText('QNH',124,16);g.font='34px AirbusFCU,monospace';g.textAlign='center';
    g.fillText(EFIS.inhg?(EFIS.baro*0.02953).toFixed(2):String(Math.round(EFIS.baro)),65,56)}}
function efisUI(){document.querySelectorAll('.efb').forEach(b=>b.setAttribute('aria-pressed',String(!!EFIS[b.dataset.efis])));
  [1,2].forEach(n=>{const el=$('#vsw'+n);if(el)el.dataset.pos=EFIS['nav'+n]});drawQnh();
  for(const k of['mode','range']){const el=$('#knob-'+k);if(!el)continue;const K=EK[k];el.style.transform=`rotate(${K.ang[EFIS[k]]-K.photo}deg)`}}
function efisTurn(k,d){const list=k==='mode'?MODES:RANGES,i=list.indexOf(EFIS[k])+d;if(i<0||i>=list.length)return;efisSet(k,String(list[i]))}
function efisSet(k,v){if(k==='range')EFIS.range=+v;else if(k==='mode')EFIS.mode=v==='ROSE'?'NAV':v;
  else if(k==='nav1'||k==='nav2')EFIS[k]=v;
  else if(k==='inhg')EFIS.inhg=v==='1';
  else if(EFIS_OPTS.includes(k)){const on=!EFIS[k];EFIS_OPTS.forEach(o=>EFIS[o]=false);EFIS[k]=on}   /* options are mutually exclusive: one at a time */
  else EFIS[k]=!EFIS[k];   /* FD, LS */
  drawND2D();tasks();if(window.__draw3D)window.__draw3D();if(window.drawPFD2D)drawPFD2D();if(typeof setFma==='function'&&flying())setFma();if(window.drawFcu)fcuLights()}
buildEfis();
