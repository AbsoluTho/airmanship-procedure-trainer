'use strict';
/* ================= automatic flight, guided by the FCU and the FMGS =================
   A procedure trainer, not a flight model. The aircraft is steered by the engaged
   lateral and vertical modes (NAV, HDG/TRK, LOC, RWY; SRS, CLB, OP CLB, DES, OP DES,
   V/S, FPA, ALT, G/S...) and holds the managed or selected speed. Without an AP the
   pilot is assumed to follow the FD. Mode names follow the FlyByWire A32NX FMA.
   Figures are approximations for training the procedures only. */
const FL={active:false,running:false,rate:1,t:0,utc0:0,path:null,s:0,seg:1,xtk:0,pos:null,hdgT:0,trkT:0,roll:0,pitch:0,alt:0,vs:0,ias:0,tas:0,gs:0,mach:0,ground:true,
  lat:'RWY',latArm:null,ver:'SRS',verArm:[],thr:'TO',conf:'1+F',gear:true,fob:0,fromIx:0,td:null,tdReached:false,loc:false,gsCap:false,
  fma:{c1:[],c2:[],c3:[],c4:[],c5:[]},fmaT:{},stage:'IDLE'};
const KT2NMS=1/3600;

/* ---------- lateral path from the F-PLN ---------- */
function buildPath(plan){const p=plan||S.active,pts=[],holds=[];let vr=DB.apt[p.legs[0].id].var||0;
  const push=(pos,ix)=>{const last=pts[pts.length-1];if(last&&gc(last.p,pos)<0.01){if(ix!=null)last.ix=ix;return}pts.push({p:pos,ix})};
  let tp=-1;p.legs.forEach((l,i)=>{if(l.k==='tp')tp=i});   /* after a DIR TO the path starts at the turn point */
  for(let ix=Math.max(0,tp);ix<p.legs.length;ix++){const l=p.legs[ix];
    if(l.k==='tp'){push(l.pos,ix);dirArc(p,ix).forEach(q=>push(q,null));continue}
    if(l.seg==='map')break;
    /* go-around heading leg: the heading flown until its altitude (about 600 ft per NM) */
    if(l.k==='hdg'&&pts.length){const c=+((String(l.lbl).match(/(\d{3})/)||[0,0])[1]),vd=DB.apt[p.legs[idxK(p,'dest')].id].var||0,from=flying()?FL.alt:0,L=l.alt?Math.max(2,(l.alt.v-from)/600):5;
      push(dst(pts[pts.length-1].p,c+vd,L),ix);continue}
    if(l.k==='orig'){const ap=DB.apt[l.id],r=ap.rwy[l.rwy];vr=ap.var||0;if(!r){push(ap.pos,ix);continue}push(r.pos,ix);push(dst(r.pos,r.crs+vr,Math.min(1.6,r.len/1852*0.7)),null);continue}
    /* climb leg (e.g. (1526) after NO SID): drawn on runway track, at most 3 NM past the runway end, clear of the waypoints that follow */
    if(l.k==='ca'){const o=p.legs[0],ap=DB.apt[o.id],r=ap.rwy[o.rwy];push(dst(r.pos,r.crs+vr,r.len/1852+Math.min(3,l.aal/320)),ix);continue}
    if(l.k==='wpt'){const pos=DB.wpt[l.id];if(!pos)continue;const prev=pts[pts.length-1];
      if(l.lbl==='ARC'&&l.ctr&&DB.wpt[l.ctr]&&prev)arcPts(prev.p,pos,DB.wpt[l.ctr]).slice(1,-1).forEach(q=>push(q,null));
      push(pos,ix);continue}
    /* pilot-entered hold (HOLD page): one racetrack circuit after its fix, repeated in flight until the exit */
    if(l.k==='hold'&&l.fix&&pts.length){const F=pts[pts.length-1],crsT=l.crs+(l.seg==='ga'?(DB.apt[p.legs[idxK(p,'dest')].id].var||0):vr),right=l.turn!=='L';
      const R=holdR(l),L=holdLen(l),trkIn=pts.length>1?brg(pts[pts.length-2].p,F.p):null,en=holdEntry(F.p,trkIn,crsT,right,L,R);
      Object.assign(l,{_R:R,_L:L,_entry:en.type});F.he=ix;let H0=F;   /* entry (teardrop, parallel) between the first and second passage of the fix */
      if(en.pts.length){en.pts.forEach(q=>pts.push({p:q,ix:null}));H0={p:F.p.slice(),ix:null};pts.push(H0)}
      const loop=holdLoop(H0.p,crsT,right,L,R);H0.h0=ix;loop.slice(1).forEach((q,k)=>{pts.push({p:q,ix:k===loop.length-2?ix:null})});pts[pts.length-1].h1=ix;holds.push(ix);continue}
    if(l.k==='dest'){const ap=DB.apt[l.id],r=ap.rwy[l.rwy];if(!r){push(ap.pos,ix);break}push(r.pos,ix);push(dst(r.pos,r.crs+(ap.var||0),r.len/1852*0.75),null);break}}
  if(p.ofst)offsetPts(pts,p);
  let s=0;pts.forEach((q,i)=>{if(i)s+=gc(pts[i-1].p,q.p);q.s=s});
  const thr=pts.find(q=>q.ix!=null&&p.legs[q.ix].k==='dest')||pts[pts.length-1];
  const H=holds.map(ix=>{const i0=pts.findIndex(q=>q.h0===ix),i1=pts.findIndex(q=>q.h1===ix),ie=pts.findIndex(q=>q.he===ix);return{ix,i0,s0:pts[i0].s,s1:pts[i1].s,sE:ie>=0?pts[ie].s:pts[i0].s}}).filter(h=>h.i0>=0);
  const oe=pts.find(q=>q.oe),os_=pts.find(q=>q.os);
  return{pts,len:s,sThr:thr.s,holds:H,ofstEnd:oe?oe.s:null,ofstStart:os_?os_.s:null}}
/* DIR TO (FlyByWire DF leg geometry): from the turn point, a turn on the track flown when DIR TO was inserted, at the
   radius the aircraft can fly at that ground speed (2.5 deg/s), until the aircraft points at the waypoint; then a straight
   line, tangent to the turn. No overshoot and no reverse turn. Empty when the turn is not needed or cannot reach it. */
function dirArc(p,ix){const l=p.legs[ix];if(l.trk==null)return[];
  const nx=p.legs.slice(ix+1).find(q=>(q.k==='wpt'&&!q.ab)||q.k==='dest');if(!nx)return[];
  const tgt=nx.k==='wpt'?DB.wpt[nx.id]:(()=>{const a=DB.apt[nx.id],r=nx.rwy&&a.rwy[nx.rwy];return r?r.pos:a.pos})();if(!tgt)return[];
  const rel=((brg(l.pos,tgt)-l.trk+540)%360)-180;if(Math.abs(rel)<3)return[];
  const side=rel>0?1:-1,R=Math.max(0.5,(l.gs||250)/3600/(2.5*D2R)),C=dst(l.pos,l.trk+90*side,R);
  if(gc(C,tgt)<R*1.05)return[];   /* the waypoint is inside the turn circle */
  const pts=[];for(let k=1;k<=72;k++){const h=l.trk+side*5*k,q=dst(C,h-90*side,R);pts.push(q);
    if(Math.abs(((brg(q,tgt)-h+540)%360)-180)<=5)break}
  return pts}
const planSig=()=>{const p=S.active;return p?p.legs.map(l=>l.k+(l.id||'')+(l.rwy||'')+(l.k==='hold'?[l.crs,l.turn,l.time,l.dist].join(','):'')).join('|')+(p.appr||'')+(p.ofst?'|OFST'+p.ofst.side+p.ofst.nm:''):''};
/* the active F-PLN changed in flight (DIR TO, ENABLE ALTN, new approach...): rebuild the path from the present position */
function flightReplan(){/* hold the actual wind across diversions and route changes, including activation of SEC F-PLN */
  if(WX.on&&!WX.frozenWind&&FL.active){const crz=(I().crz||0)*100,w=crz?windAt(FL.pos,crz,crz):FL.wind;if(w)WX.frozenWind={dir:w.dir,spd:w.spd,alt:crz||FL.alt}}   /* the cruise-level wind at this point; below it the profile still tapers to the METAR wind */
  const P=buildPath();FL.path=P;
  /* the FROM floor: after a DIR TO the T-P (or the RADIAL IN point); after a SEC activated in flight, the legs already flown */
  let f0=0;{const ti=S.active.legs.reduce((a,l,i)=>l.k==='tp'?i:a,-1);if(ti>=0)f0=ti;const fl=S.active.flownIx;if(fl!=null&&fl>=0&&fl<S.active.legs.length)f0=Math.max(f0,fl)}
  let i0=1;if(f0>0){let k=-1;P.pts.forEach((q,i)=>{if(q.ix!=null&&q.ix<=f0)k=i});if(k>=0)i0=Math.min(P.pts.length-1,k+1)}
  const pr=project(P,FL.pos,i0,P.pts.length-1);FL.s=pr?pr.s:0;FL.seg=pr?pr.i:1;FL.fromIx=f0;
  /* sequencing area (FBW LnavDriver): the nearest part of the path counts only within 7 NM and 90 deg of it (RADIAL IN: the final course
     near the aircraft is not sequenced); otherwise the distance runs direct to the TO waypoint */
  if(pr&&!['NAV','RWY','RWY TRK','LOC*','LOC','LAND','ROLL OUT'].includes(FL.lat)&&!FL.ground){const a=P.pts,A=a[pr.i-1],B=a[pr.i],tae=Math.abs(((brg(A.p,B.p)-FL.trkT+540)%360)-180);
    if(Math.abs(pr.xtk)>=7||tae>=90){const k=a.findIndex(q=>q.ix!=null&&q.ix>FL.fromIx);if(k>0){FL.s=Math.min(pr.s,a[k].s-gc(FL.pos,a[k].p));FL.seg=k}}}
  for(const pt of P.pts)if(pt.ix!=null&&pt.s<=FL.s+0.05&&pt.ix>FL.fromIx)FL.fromIx=pt.ix;FL.td=P.sThr-tdDist();FL.sig=planSig();FL.tdReached=false}
function posAt(P,s){const a=P.pts;let i=1;while(i<a.length-1&&a[i].s<s)i++;const A=a[i-1],B=a[i],f=Math.max(0,Math.min(1,(s-A.s)/((B.s-A.s)||1)));
  return{pos:[A.p[0]+(B.p[0]-A.p[0])*f,A.p[1]+(B.p[1]-A.p[1])*f],trk:brg(A.p,B.p),i}}
/* track angle error to the path segment of a projection (NAV engages only within 90 deg of the leg, not across it the wrong way) */
const navTae=(P,pr)=>{const A=P.pts[pr.i-1],B=P.pts[pr.i];return A&&B?Math.abs(((brg(A.p,B.p)-FL.trkT+540)%360)-180):0};
/* NAV capture from HDG/TRK (FBW LnavDriver computeNavCaptureCondition): only the active leg (FROM to TO) can be captured. Converging, the
   capture zone grows with the intercept angle from the turn radius at 25 deg of bank (at least 0.3 NM); diverging, within two turn radii. */
function activeLeg(P){const a=P.pts,iT=a.findIndex(q=>q.ix!=null&&q.ix>FL.fromIx);if(iT<1)return null;let iF=0;for(let i=0;i<iT;i++)if(a[i].ix!=null&&a[i].ix<=FL.fromIx)iF=i;
  const q=project(P,FL.pos,Math.max(1,iF+1),iT);if(!q)return null;const A=a[q.i-1],B=a[q.i],c=brg(A.p,B.p),e=enu(A.p,FL.pos);
  return{q,c,xte:e[0]*Math.cos(c*D2R)-e[1]*Math.sin(c*D2R),tae:((FL.trkT-c+540)%360)-180}}
/* NAV armed in HDG/TRK: where the present track meets the F-PLN. The first leg ahead (from the active one) that the track crosses ahead of the
   aircraft, at any angle (only a parallel track has none), within 250 NM: the intercept point, and the turn onto it at the NAV radius (25 deg of bank).
   The ND shows the intercept and the route solid from there; NAV engages at the start of that turn. Null: no intercept. */
function interceptGeo(){const P=FL.path;if(!P||!flying()||FL.ground||FL.latArm!=='NAV'||!['HDG','TRK'].includes(FL.lat))return null;
  const a=P.pts;let iT=a.findIndex(q=>q.ix!=null&&q.ix>FL.fromIx);if(iT<1)return null;let iF=0;for(let i=0;i<iT;i++)if(a[i].ix!=null&&a[i].ix<=FL.fromIx)iF=i;
  const t=FL.trkT,xy=q=>{const d=gc(FL.pos,q),b=brg(FL.pos,q)*D2R;return[d*Math.sin(b),d*Math.cos(b)]},ll=(x,y)=>dst(FL.pos,Math.atan2(x,y)/D2R,Math.hypot(x,y));
  const d1=[Math.sin(t*D2R),Math.cos(t*D2R)],v=Math.max(150,FL.tas||250)/1.94384,R=v*v/(9.81*Math.tan(25*D2R))/1852,sEnd=Math.min(P.sThr??1e9,FL.s+250);
  for(let i=Math.max(1,iF+1);i<a.length&&a[i-1].s<=sEnd;i++){const A=xy(a[i-1].p),B=xy(a[i].p),len=Math.hypot(B[0]-A[0],B[1]-A[1]);if(len<0.05)continue;
    const d2=[(B[0]-A[0])/len,(B[1]-A[1])/len],c=Math.atan2(d2[0],d2[1])/D2R,dl=((c-t+540)%360)-180;   /* any crossing angle: only parallel tracks have no intercept */
    const det=d1[0]*d2[1]-d1[1]*d2[0];if(Math.abs(det)<0.02)continue;
    const sA=(A[0]*d2[1]-A[1]*d2[0])/det,r=(A[0]*d1[1]-A[1]*d1[0])/det;   /* along the track; along the segment from A */
    if(sA<=0||r<0||r>len)continue;
    const I=[sA*d1[0],sA*d1[1]],rest=len-r,L=Math.min(R*Math.min(2.5,Math.tan(Math.abs(dl)/2*D2R)),sA,rest+(a[i].ix!=null?0:5)),side=dl>0?1:-1;   /* very large turns: the lead is capped at 2.5 radii (the turn is tighter on the ND, NAV then settles) */
    const P1=[I[0]-L*d1[0],I[1]-L*d1[1]],rr=L/Math.max(1e-6,Math.tan(Math.abs(dl)/2*D2R)),C=[P1[0]+side*rr*d1[1],P1[1]-side*rr*d1[0]],a0=Math.atan2(P1[0]-C[0],P1[1]-C[1]);
    const pts=[FL.pos,ll(...P1)];for(let k=1;k<=12;k++){const an=a0+side*Math.abs(dl)*D2R*k/12;pts.push(ll(C[0]+rr*Math.sin(an),C[1]+rr*Math.cos(an)))}
    let j=i;while(j<a.length&&a[j].ix==null){pts.push(a[j].p);j++}if(j<a.length)pts.push(a[j].p);
    let f=0;for(let q=0;q<i;q++)if(a[q].ix!=null)f=a[q].ix;
    return{I:ll(...I),L,si:i,legIx:j<a.length?a[j].ix:null,fromIx:f,path:pts,s:a[i-1].s+r}}
  return null}
/* ground radius (NM) of a 25° bank turn: TAS gives the turn rate, the ground speed the radius over the ground (wind included) */
/* NAV: the leg flown is the present one until the turn point of the next fly-by waypoint, R x tan(turn/2) before it (R: the
   25° bank radius at the ground speed), then the next one: the turn onto a leg is one 25° bank arc that rolls out on it, with
   no corner cutting and no creeping in parallel to the course afterwards */
function navTrk(P,L){const a=P.pts,sA=Math.min(P.len,FL.s);if(P.len-sA<0.3)return brg(FL.pos,posAt(P,Math.min(P.len,sA+L)).pos);
  let i=1;while(i<a.length-1&&a[i].s<=sA)i++;
  const R=capR(),c=(m)=>brg(a[m-1].p,a[m].p);
  /* on a curve drawn as short steps (a DIR TO turn, a hold, an arc): the course of the chord 4 s ahead along the path (it turns
     smoothly with the curve, no step at each point) plus the same cross-track correction: one steady bank, no roll at each step */
  const dv=m=>m>1&&m<a.length?Math.abs(((c(m)-c(m-1)+540)%360)-180):0,dP=dv(i-1),dN=dv(i);let curve=a[i].s-a[i-1].s<1.5&&((dP>0.5&&dP<15)||(dN>0.5&&dN<15));
  /* the next real turn: a turn of more than 150° (a course reversal) is flown over the waypoint */
  /* also at the end of a curve (an arc ending at the turn onto the final): the turn there is anticipated like any other */
  /* turning onto a curve (a DME arc entered at its first fix): the leg to roll out on is the chord from the fix to the point of the
     curve one lead further on, where the turn ends, not the line of its first short step (which the arc bends away from: the
     turn then overshot the arc) */
  let Ao=null,Bo=null;
  /* on a curve, the turn at its end is looked for a few steps ahead (the lead is longer than one step of the arc) */
  if(curve){let j=i;while(j+1<a.length-1&&dv(j+1)<15&&a[j].s-sA<4)j++;if(j>i&&dv(j+1)>=15){const d=Math.abs(((c(j+1)-c(j)+540)%360)-180),
      lead=d>150?0:R*1.2*Math.tan(d/2*D2R)+(d>10?(FL.gs||200)*2.5/3600:0);if(a[j].s-sA<=lead)i=j}}
  if((!curve||dv(i+1)>=15)&&i+1<a.length){const leadOf=d=>d>150?0:R*1.2*Math.tan(d/2*D2R)+(d>10?(FL.gs||200)*2.5/3600:0),cv=a[i].s;
    let d=Math.abs(((c(i+1)-c(i)+540)%360)-180),lead=leadOf(d);
    if(i+2<a.length&&a[i+1].s-a[i].s<1.5&&dv(i+2)>0.5&&dv(i+2)<15&&d<=150){for(let k=0;k<2;k++){const Bp=posAt(P,Math.min(P.len,cv+Math.max(0.3,lead))).pos;
        d=Math.abs(((brg(a[i].p,Bp)-c(i)+540)%360)-180);lead=leadOf(d);Ao=a[i].p;Bo=Bp}}
    if(cv-sA<=Math.max(lead,0.02)){i++;curve=false}else{Ao=Bo=null}}   /* + 2.5 s of roll-in */
  const A=Ao||a[i-1].p,B=Bo||a[i].p,q=enu(A,FL.pos),e=enu(A,B),Ln=Math.hypot(e[0],e[1])||1,u=[e[0]/Ln,e[1]/Ln],x=u[0]*q[1]-u[1]*q[0],cB=curve?brg(posAt(P,sA).pos,posAt(P,Math.min(P.len,sA+Math.max(0.15,(FL.gs||200)*4/3600))).pos):brg(A,B),
    ax=Math.abs(x),now=Math.abs(((FL.trkT-cB+540)%360)-180);
  /* the angle of the 25° bank circle tangent to the leg at this distance (the turn itself), 150° per NM close in (no hunting), and
     no more than 45° or the angle already flown, whichever is more (a turn in progress is not flattened) */
  const th=Math.min(Math.acos(Math.max(-1,1-ax/(R*1.2)))/D2R,ax*150,curve?120:Math.min(120,Math.max(45,now)));   /* on a curve (joining an arc) the turn is not flattened at 45° */
  return(cB+Math.sign(x)*th+360)%360}
function capR(){const tas=Math.max(100,FL.tas||200)*0.5144,gs=Math.max(80,FL.gs||FL.tas||200)*0.5144;return tas*gs/(9.81*Math.tan(25*D2R))/1852}
function navCapture(P){const al=activeLeg(P);if(!al)return false;const{q,xte,tae}=al,v=Math.max(150,FL.tas)/1.94384,R=v*v/(9.81*Math.tan(25*D2R))/1852;
  /* DIR TO RADIAL IN: HDG/TRK stays active (NAV armed) until the aircraft reaches the start of the intercept turn drawn on the ND; with no
     intercept, NAV captures only with the radial under the aircraft */
  /* in HDG/TRK the heading stays the pilot's until then: with no intercept NAV captures only with the route under the aircraft (no early turn) */
  {const ig=interceptGeo();if(ig){FL.icpt=ig;return gc(FL.pos,ig.I)<=ig.L+0.05}FL.icpt=null;
    if(['HDG','TRK'].includes(FL.lat))return q.d<0.3&&Math.abs(tae)<90}
  /* moving away from the route: NAV captures only when the route is under the aircraft, never turning back to reach it (FBW captures within 2 x turn radius) */
  if(xte*tae>0)return q.d<0.3&&Math.abs(tae)<90;
  /* our lateral law rolls in more gently than FBW's path law, so the lead is the full turn: radius x (1 - cos intercept angle) */
  return q.d<Math.max(0.3,R*(1-Math.cos(Math.min(180,Math.abs(tae))*D2R))+0.2)}
/* a new active F-PLN in flight (SEC activated or swapped, NEW DEST, ENABLE ALTN, FROM/TO, AOC uplink): the aircraft never turns by itself.
   HDG/TRK: the selected heading is kept and NAV is armed. NAV: kept only if the aircraft is on the new active leg (within 0.5 NM, tracking
   along it); otherwise HDG (TRK) at the present heading with NAV armed. NAV then captures as usual when the route is reached. */
function planNewLat(){const d=S.active&&S.active.legs[idxK(S.active,'dest')],did=d?d.id:null;if(FL.destSeen!==undefined&&did!==FL.destSeen)FL.planNew=true;FL.destSeen=did;
  if(!FL.planNew)return;const sec=FL.planNew==='sec';FL.planNew=false;if(!FL.path)return;
  /* ACTIVATE SEC / SWAP ACTIVE never arms NAV: in HDG/TRK it stays as it is, and NAV off the new path reverts to HDG/TRK; NAV is the pilot's choice */
  if(FL.lat==='HDG'||FL.lat==='TRK'){if(!sec)FL.latArm='NAV';else if(FL.latArm==='NAV')FL.latArm=null;return}
  if(FL.lat!=='NAV')return;const al=activeLeg(FL.path);if(al&&al.q.d<0.5&&Math.abs(al.tae)<45)return;
  const vr=DB.apt[orig()].var||3;FL.lat=FCU.trkFpa?'TRK':'HDG';FCU.hdgMgd=false;FCU.hdgPre=null;FCU.hdg=Math.round(((FCU.trkFpa?FL.trkT:FL.hdgT)-vr+360)%360)||360;FL.latArm=sec?null:'NAV'}
/* local flat projection around a point (NM) */
function enu(o,p){return[(p[1]-o[1])*60*Math.cos(o[0]*D2R),(p[0]-o[0])*60]}
/* closest point on the path: along-track distance and cross-track (+ right of track) */
/* nearest point of the path: d = distance to the segment itself (NAV capture), xtk = signed distance to its line (guidance) */
function project(P,pos,from,to){let best=null;const a=P.pts;
  for(let i=Math.max(1,from);i<=Math.min(a.length-1,to);i++){const A=a[i-1],B=a[i],b=enu(A.p,B.p),q=enu(A.p,pos),L2=b[0]*b[0]+b[1]*b[1]||1e-9;
    let f=(q[0]*b[0]+q[1]*b[1])/L2;f=Math.max(0,Math.min(1,f));const dx=q[0]-b[0]*f,dy=q[1]-b[1]*f,d=Math.hypot(dx,dy);
    if(!best||d<best.d){const L=Math.sqrt(L2);best={d,s:A.s+f*L,i,xtk:(b[0]*q[1]-b[1]*q[0])/L*-1}}}
  return best}

/* ---------- final approach course (LOC) ---------- */
function destRwy(){const p=S.active,d=p.legs[idxK(p,'dest')],a=DB.apt[d.id],r=a.rwy[d.rwy]||Object.values(a.rwy)[0]||{pos:a.pos,crs:0,len:2000};return{a,r,tdze:r.tdze??a.elev}}   /* NEW DEST without a runway yet: the first runway */
function locGeo(pos){const d=destRwy(),g=c=>{const q=enu(d.r.pos,pos),u=[Math.sin(c*D2R),Math.cos(c*D2R)];return{crs:c,along:-(q[0]*u[0]+q[1]*u[1]),xtk:(u[0]*q[1]-u[1]*q[0])*-1}};   /* along: NM before the threshold */
  const v=d.a.var||0,r=g(d.r.crs+v),p=S.active,ap=p&&p.appr&&!/^(ILS|LOC)/.test(p.appr)&&(APPRS[destId()]||{})[p.appr];
  /* VOR/RNP final on its own course (an offset final, e.g. VOR 31 on 311 to runway 306) down to 1 NM, then the runway centreline */
  return ap&&ap.crs!=null&&ap.crs!==d.r.crs&&r.along>1?g(ap.crs+v):r}
function faf(){const p=S.active,di=idxK(p,'dest');for(let i=di-1;i>0;i--){const l=p.legs[i];if(l.k==='wpt'&&l.alt&&l.seg==='arr')return l.alt.v}return destRwy().tdze+1500}
function gsAlt(dtg){if(typeof profGeo==='function'){const G=profGeo();return G.B[0][1]+G.fs*Math.max(0,dtg)}return destRwy().tdze+50+318*Math.max(0,dtg)}   /* glide path: the approach's angle and TCH (vnav.js profGeo) */
/* profileAlt() and tdDist() (constrained descent path, T/D) are in vnav.js */
const hasLs=()=>{const p=S.active;return!!(p&&p.appr&&(APPRS[destId()]||{})[p.appr])};   /* a published approach: ILS/LOC, or VOR/RNP flown as APP NAV and FINAL */
const npaAppr=()=>{const p=S.active;return!!(hasLs()&&!/^(ILS|LOC)/.test(p.appr))};

/* ---------- atmosphere and speeds ---------- */
const tasOf=(ias,alt)=>ias*(1+alt/1000*0.02);
const iasOf=(tas,alt)=>tas/(1+alt/1000*0.02);
const sos=alt=>661.47*Math.sqrt(Math.max(216.65,288.15-1.98*alt/1000)/288.15);
function gwNowF(){return S.fuel.zfw+FL.fob}
/* managed speed of the configuration set (approach phase, hold with flaps): green dot clean, S with flaps 1, F with flaps 2,
   the higher of Vapp and F - 10 with flaps 3, Vapp with flaps FULL */
/* VAPP as on PERF APPR: the pilot's entry, else VLS + 1/3 of the headwind on the landing runway (5 to 15 kt) */
function vappNow(sp,p2){if(p2.vapp!=null)return p2.vapp;sp=Object.assign({},sp,{VLS:sp.VLSAPP??sp.VLS});const a=S.active,dl=a&&a.legs[idxK(a,'dest')],ap=dl&&DB.apt[dl.id],r=ap&&ap.rwy[dl.rwy];
  const hw=p2.wdir!=null&&r?Math.max(0,p2.wspd*Math.cos((p2.wdir-r.crs)*D2R)):0;return Math.round(sp.VLS)+Math.round(Math.min(15,Math.max(5,hw/3)))}
/* approach phase, managed speed: the manoeuvring speed of the configuration set: clean green dot, CONF 1 S, CONF 2 F, CONF 3 F (VAPP when
   CONF 3 is the landing configuration), CONF FULL VAPP */
function apprCfgSpd(sp,p2){const vapp=vappNow(sp,p2);return{'0':sp.GD,'1':sp.S,'1+F':sp.S,'2':sp.F,'3':p2&&p2.conf3?vapp:Math.max(vapp,sp.F),FULL:vapp}[FL.conf]??sp.GD}
/* VLS of the present configuration, alpha prot and alpha max (FlyByWire NXSpeeds tables). The slats and flaps travel (FL.cfgP, lvStep), so
   the speeds move with them from one configuration to the next instead of jumping with the lever; take-off VLS until the flap lever is
   first moved in flight. Alpha prot 1.10 VS1g, alpha max 1.04 VS1g (normal law). VLSAPP: the landing VLS for VAPP. */
function cfgSpeeds(){const w=gwNowF(),cs=charSpeeds(w),p=FL.cfgP??0,i=Math.floor(Math.min(3.999,p)),f=p-i,alt=FL.alt||0,ldg=!!FL.gear;
  const idx=k=>k===1?(FL.conf==='1'?5:1):k,T=FL.toCfg?FBW_VLSTO:FBW_VLS,at=(Tb,k)=>fbwSpd(Tb,idx(k),w,ldg,alt),mix=Tb=>at(Tb,i)+(at(Tb,i+1)-at(Tb,i))*f;
  const vl=FL.vlsD??mix(T),vs=mix(FBW_VS);
  return{GD:cs.O,S:cs.S,F:cs.F,VLS:vl,AP:Math.min(vl-2,vs*1.10),AMAX:vs*1.04,VLSAPP:vls(w,S.p2.conf3)}}
/* ground elevation: the airport nearer the aircraft (origin runway or destination runway) */
function groundElev(){if(!FL.path)return elevO();const o=DB.apt[orig()],d=destRwy(),pos=FL.pos||o.pos;return gc(pos,o.pos)<gc(pos,d.r.pos)?(o.rwy[S.active.rwy].tdze??o.elev):d.tdze}

/* ---------- readiness ---------- */
/* minimum to start: an active F-PLN with a departure runway, INIT A, INIT B and PERF TAKE OFF (and the FCU initial clearance) */
function flightReady(){const a=S.active,i=I(),q=S.perf,f=S.fuel,miss=[];
  if(!a)miss.push('INIT A: FROM/TO');else if(!a.rwy)miss.push('F-PLN: departure runway');
  if(!i.flt)miss.push('INIT A: FLT NBR');if(i.ci==null)miss.push('INIT A: COST INDEX');
  if(!i.crz)miss.push('INIT A: CRZ FL');if(f.zfw==null||f.block==null)miss.push('INIT B: ZFW/ZFWCG and BLOCK');
  if(!q.flaps)miss.push('PERF TAKE OFF: FLAPS/THS');
  if(FCU.alt<=elevO()+400)miss.push('FCU: altitude above the airfield (initial clearance)');
  return miss}

/* ---------- start, reset ---------- */
/* V speeds: the pilot's entries are used as entered (any order); a blank one is computed from the take-off weight */
function vFill(){const q=S.perf,f=S.fuel,tow=(f.zfw||58)+(f.block||8)-(f.taxi??0.2),v2=q.v2||Math.round(150*Math.sqrt(tow/66.8));
  if(!q.v2)q.v2=v2;if(!q.vr)q.vr=Math.min(q.v2,v2-4);if(!q.v1)q.v1=Math.min(q.vr,v2-9)}
function flightStart(){const miss=flightReady();if(miss.length)return miss;vFill();WX.surface={};WX.frozenWind=null;FL.tdSpd=null;FL.decelFix=null;FL.decelLast=null;FL.spdCstOn={};FL.spdU=0;FL.desS=null;FL.cfgP=null;FL.vlsT=null;FL.vlsD=null;FL.toCfg=true;FL.toFlaps=S.perf.flaps||1;
  cockpitAudio.reset();FL.spdCstOn={};
  const P=buildPath(),o=DB.apt[orig()],r=o.rwy[S.active.rwy],tr=r.crs+(o.var||0);
  Object.assign(FL,{active:true,running:true,destSeen:undefined,planNew:false,t:0,utc0:Date.now(),path:P,s:0,seg:1,xtk:0,pos:r.pos,hdgT:tr,trkT:tr,roll:0,pitch:0,alt:r.tdze??o.elev,vs:0,ias:0,tas:0,gs:0,mach:0,
    ground:true,lat:'RWY',latArm:FCU.hdgMgd&&!S.active.noSid&&!(S.active.legs[1]&&S.active.legs[1].k==='disc')?'NAV':null,ver:'SRS',verArm:[FCU.lvlch?'CLB':'OP CLB'],thr:'IDLE',conf:['0','1+F','2','3','FULL'][LV.flaps],gear:true,gearPos:1,gaFlap:false,pmGearT:null,pmF3T:null,revDone:false,
    fob:S.fuel.block-(S.fuel.taxi??0.2),fromIx:0,vsR:0,iasR:0,capV:null,loT:null,spdLimOn:false,thrIdle:false,toAcc:0,p10:null,tdPitch:null,tdT:null,eoEng:null,crzDes:false,ldgSeq:0,gearT:null,f3T:null,inHold:null,holdExit:null,hsActive:null,cst:null,acc:0,accT:0,soe:false,opSmall:false,spdIsMach:false,capAlt:null,altHold:null,fmaT:{},loc:false,gsCap:false,tdReached:false,stage:'LINEUP',lvrT:null});LV.thr='IDLE';LV.gear='DOWN';LV.decel=false;LV.m1=LV.m2=true;
  FCU.athr=false;FL.td=P.sThr-tdDist();   /* A/THR armed only when the thrust levers are set to FLX/MCT or TOGA */
  FL.sig=planSig();S.phase='TAKEOFF';setFma();flightTick(0);return[]}
function q2conf(){const f=S.perf.flaps;return f===1?'1+F':String(f||1)}

/* ---------- LEVERS: thrust levers, flaps lever, landing gear lever, autobrake (the pilot's commands) ---------- */
const LV={thr:'IDLE',flaps:0,spb:0,gsArm:false,gear:'DOWN',abrk:null,fan:false,askid:true,decel:false,m1:false,m2:false};
const VFE={'0':999,'1':230,'1+F':215,'2':200,'3':185,'FULL':177},VLE=280;
let PM_AUTO=false;   /* test hook: a pilot monitoring that moves the levers (off in the app) */
function lever(k,v){
  if(k==='thr'){if(!['IDLE','REVIDLE','REVMAX','N50','CL','FLX','TOGA'].includes(v))return;
    if(v.startsWith('REV')&&FL.active&&!FL.ground)return;   /* no reverse in flight; on the ground the levers go into the REV zone (reverse thrust acts on the landing roll) */
    const prev=LV.thr;
    LV.thr=v;if(!FL.active)return;
    if(FL.stage==='LINEUP'&&(v==='FLX'||v==='TOGA')){FL.stage='ROLL';FL.thr='TO';FCU.athr=true}   /* take-off thrust arms the A/THR (blue on the FMA, FCU light on) */   /* the take-off roll starts at FLX/MCT or TOGA */
    else if(FL.stage==='AIR'){
      if(v==='TOGA'&&FL.thr==='GA SOFT'){FL.thr='TO';setFma()}
      else if(v==='TOGA'&&!['TO','LVR'].includes(FL.thr))goAround();
      else if(v==='FLX'&&prev==='TOGA'&&FL.thr==='TO'&&S.phase==='GA'&&FL.ver==='SRS'&&!FL.eoEng){
        FL.thr='GA SOFT';
        setFma();
      }
      else if(v==='CL'&&['TO','GA SOFT','LVR','MCT'].includes(FL.thr)){
        const wasSoft=FL.thr==='GA SOFT';
        FL.thr='CL';
        if(wasSoft)setFma();
      }
      else if(v==='FLX'&&!['TO','GA SOFT'].includes(FL.thr))FL.thr='MCT';
    }}
  else if(k==='flaps'){const n=+v;if(n>=0&&n<=4)LV.flaps=n}
  else if(k==='spb'){const n=+v;if(n>=0&&n<=1){LV.spb=n<0.03?0:n>0.97?1:n;if(LV.spb>0)LV.gsArm=false}}   /* speed brake lever: any position from RET (0) to FULL (1); out of RET the ground spoilers are not armed */
  else if(k==='gsarm'){if(LV.spb===0)LV.gsArm=v==='toggle'?!LV.gsArm:v===true||v==='1'||v==='on'}   /* ground spoilers armed (lever pulled up), at RET only */
  else if(k==='gear'){if(v==='UP'&&FL.active&&FL.ground)return;LV.gear=v;if(v==='UP'){LV.abrk=null;LV.decel=false}}   /* weight on wheels: no gear up on the ground; gear up: the take-off AUTO BRK (MAX) is disarmed */
  else if(k==='abrk')LV.abrk=LV.abrk===v?null:v;
  else if(k==='master'){if(FL.active)return;LV['m'+v]=!LV['m'+v]}
  else if(k==='mode'){if(typeof engMode==='function')engMode(v);return}   /* engines running in flight: masters stay ON */
  else if(k==='fan')LV.fan=!LV.fan;
  else if(k==='askid')LV.askid=!LV.askid;
  if(typeof refreshAll==='function')refreshAll()}
/* flaps lever position to configuration: lever 1 is 1+F on the ground and when retracting below 210 kt; 1+F becomes 1 above 210 kt */
function lvConf(){const n=LV.flaps;if(n!==1)return['0','1+F','2','3','FULL'][n];
  if(FL.conf==='1+F')return FL.ias>210&&!FL.ground?'1':'1+F';if(FL.conf==='1')return'1';
  return FL.ground||(FL.conf!=='0'&&FL.ias<210)?'1+F':'1'}
function lvStep(dt){FL.conf=lvConf();
  /* slats and flaps in transit: about 8 s from one configuration to the next (FL.cfgP 0 clean to 4 FULL); VLS follows at most 5 kt/s */
  {const tg={'0':0,'1':1,'1+F':1,'2':2,'3':3,FULL:4}[FL.conf]??0;FL.cfgP=FL.cfgP==null?tg:FL.cfgP+Math.max(-dt/8,Math.min(dt/8,tg-FL.cfgP));
    if(FL.toCfg&&!FL.ground&&LV.flaps!==FL.toFlaps)FL.toCfg=false;
    if(typeof cfgSpeeds==='function'){const v=(FL.vlsD=null,cfgSpeeds().VLS);FL.vlsD=FL.vlsT==null?v:FL.vlsT+Math.max(-5*dt,Math.min(5*dt,v-FL.vlsT));FL.vlsT=FL.vlsD}}
  const tg=FL.ground?1:(LV.gear==='DOWN'?1:0);FL.gearPos=Math.max(0,Math.min(1,(FL.gearPos??1)+Math.sign(tg-(FL.gearPos??1))*dt/10));FL.gear=FL.gearPos>0}
/* test-only pilot monitoring: the lever actions of the earlier automatic profile */
function autoPM(dtg,sp){const st=FL.stage,h=FL.alt-groundElev();
  if(st==='LINEUP'){if(LV.flaps!==(S.perf.flaps||1)){lever('flaps',S.perf.flaps||1);return}lever('thr',LV.thr==='IDLE'?'N50':(S.perf.flex!=null?'FLX':'TOGA'));return}
  if(st==='ROLLOUT'){if(LV.thr==='IDLE'&&FL.ias>70&&!FL.revDone)lever('thr','REVMAX');else if(LV.thr==='REVMAX'&&FL.ias<=70){lever('thr','IDLE');FL.revDone=true}return}
  if(st!=='AIR')return;
  if(FL.thr==='LVR'&&LV.thr!=='CL')lever('thr','CL');
  if(FL.ver==='FLARE'&&h<25&&LV.thr!=='IDLE')lever('thr','IDLE');
  if(S.phase==='GA'&&!FL.gaFlap){FL.gaFlap=true;if(LV.flaps>0)lever('flaps',LV.flaps-1)}
  if(LV.gear==='DOWN'&&FL.vs>300&&h>50&&S.phase!=='APPR')lever('gear','UP');
  if(S.phase==='APPR'){if(!LV.abrk)lever('abrk','MED');let n=LV.flaps;if(dtg<=12)n=Math.max(n,1);if(dtg<=8)n=Math.max(n,2);
    if(dtg<=6&&LV.gear!=='DOWN'){lever('gear','DOWN');FL.pmGearT=FL.t}
    if(FL.pmGearT!=null&&FL.t-FL.pmGearT>=5&&n<3){n=3;FL.pmF3T=FL.t}if(FL.pmF3T!=null&&!S.p2.conf3&&FL.t-FL.pmF3T>=3)n=4;
    if(n!==LV.flaps)lever('flaps',n)}
  else if(h>400){let n=LV.flaps;if(FL.ias>=sp.S-2)n=0;else if(FL.ias>=sp.F-2)n=Math.min(n,1);if(n!==LV.flaps)lever('flaps',n)}}
function flightReset(){S.eo=false;Object.assign(FL,{active:false,running:false,destSeen:undefined,planNew:false,eoEng:null,path:null,stage:'IDLE',fma:{c1:[],c2:[],c3:[],c4:[],c5:[]},ias:0,gs:0,tas:0,vs:0});
  cockpitAudio.reset();
  FCU.ap1=FCU.ap2=FCU.athr=FCU.loc=FCU.appr=FCU.exped=false;if(FCU.spdMgd)FCU.mach=false;S.phase='PREFLIGHT';S.apprArm=false;refreshAll()}

/* ---------- go-around (thrust levers to TOGA) ----------
   MAN TOGA, SRS, GA TRK with NAV armed; GA phase. The missed approach becomes the active route (green) from the go-around point,
   and the approach is strung again after it (behind a discontinuity), to be flown once the approach phase is activated again. */
const DECEL_NM=13;
/* DECEL pseudo waypoint (magenta D in a circle on the ND, (DECEL) on the F-PLN): where the approach phase activates automatically and the
   deceleration begins. 13 NM from the threshold for the usual 120 kt to lose (250 kt to a VAPP of about 130 kt), 1 NM more or less for
   each 20 kt more or less, 11 to 15 NM: 290 kt or more 15 NM, 230 kt 12 NM, 210 kt or less 11 NM. The speed is the one flown before the
   DECEL point (managed: 250 kt, a speed constraint; or selected). Once the approach phase is on, the point stays where it was. */
function decelNm(){if(typeof flying==='function'&&flying()&&['APPR','GA','DONE'].includes(S.phase)){if(FL.decelFix==null)FL.decelFix=FL.decelLast??DECEL_NM;return FL.decelFix}
  let va=130,v0=250;try{if(typeof flying==='function'&&flying()){va=vappNow(cfgSpeeds(),S.p2)||130;
    v0=!FCU.spdMgd&&FCU.spd!=null&&!FCU.mach?FCU.spd:Math.min(250,FL.spdU||250,FL.cst&&FL.cst.spd?Math.max(FL.cst.spd,cfgSpeeds().GD):999)}
    else va=S.p2&&S.p2.vapp?S.p2.vapp:130}catch(e){}
  const d=Math.max(11,Math.min(15,DECEL_NM+(v0-va-120)/20));if(typeof FL!=='undefined'&&flying())FL.decelLast=d;return d}
/* ---- deceleration at idle (kt lost per NM flown), from the configuration and the rate of descent ----
   gear up (clean, CONF 1, CONF 2): level 10, 1000 ft/min down 5, 2000 ft/min down 0;
   gear down: 5 more (15, 10, 5); landing configuration (CONF 3 or FULL with the gear down): 10 more (20, 15, 10);
   steeper, the speed increases even at idle, in proportion to the rate of descent: 5 kt per NM for each 1000 ft/min more
   (gear up: 5 at 3000 ft/min, 10 at 4000 ft/min).
   The rates of descent are those of a ground speed of 250 kt or less; faster, the same descent gradient counts
   (a 3 degree path gives the same deceleration at 250 kt and at cruise speed). In a climb the speed is lost faster.
   CONF 2 has 20 % more drag, and the landing gear down 30 % more again (the effect of the rate of descent is unchanged):
   level, gear down, clean or CONF 1 19.5, CONF 2 23.4, CONF 3 or FULL 26. */
/* climb capability (ft/min): the rate of climb that CLB thrust gives at constant speed, for the weight, the altitude, the configuration,
   the landing gear (FL.gp) and one engine out. V/S and FPA use it for the thrust and the speed (see the dynamics and ecam.js engTarget). */
function cfgDrag(){return({'0':0,'1':1,'1+F':1.3,'2':2,'3':3,'FULL':4}[FL.conf]||0)*220+(FL.gear?500:0)}
function clbCapVs(){const gw=gwNowF();return(Math.max(400,(3300-FL.alt*0.06)*(64/gw))*(FL.eoEng?0.42:1)-cfgDrag())*(FL.gp||1)}
function idleBase(){return(10+(FL.gear?(FL.conf==='3'||FL.conf==='FULL'?10:5):0))*(FL.conf==='2'?1.2:1)*(FL.gear?1.3:1)}
/* speed brakes actually extended (0 to 1) for the lever position: not in CONF FULL (inhibited), half at the most with the autopilot engaged */
function spbEff(){if(!FL.active||FL.ground||FL.conf==='FULL')return 0;return Math.min(LV.spb||0,FCU.ap1||FCU.ap2?0.5:1)}
/* speed brakes add drag: half 50 % more, full 100 % more than the drag of the configuration (the level deceleration), so with full speed brakes
   clean: level 20, 1000 ft/min down 15, 2000 ft/min down 10, no deceleration at 4000 ft/min; the speed increases past that rate */
/* idle descent rate on speed (no deceleration), ft/min: clean 1300 at green dot rising to 2200 at 250 kt (and on, faster); CONF 1 and 2
   (S speed) 1300; CONF 3 (F speed) 1500; gear down 2300. Less when lighter (64 t reference), a little more high up (true airspeed),
   more with the speed brakes (half 50 %, full 100 %). */
function idleR0(){const gw=gwNowF(),kw=0.6+0.4*gw/64,ias=Math.max(100,FL.ias||200),c=FL.conf;let R;
  if(FL.gear)R=2300;else if(c==='3'||c==='FULL')R=1500;else if(c&&c!=='0')R=1300;
  else{const gd=2*gw+85;R=ias>gd?1300+(ias-gd)/Math.max(10,250-gd)*900:1300}
  const fa=Math.max(0.9,Math.min(1.25,((FL.tas||ias)/ias)/1.16));return R*kw*fa*(1+spbEff())}
/* deceleration at idle (kt per NM) at a vertical speed: the level deceleration of the configuration, falling to none at the idle descent
   rate on speed, and the speed increasing beyond it at the same slope; in a climb 5 kt per NM more for each 1000 ft/min */
function idleDecelOpen(vs,gs){const base=idleBase()*(1+spbEff()),v=-vs;
  if(v<=0)return Math.min(60,base-v/200);return Math.max(-30,base*(1-v/idleR0()))}
/* the rate of descent (ft/min, positive down) that gives a deceleration of r kt per NM at idle (r negative: an acceleration) */
function idleVsOpen(r,gs){const base=idleBase()*(1+spbEff());r=Math.max(-30,Math.min(base,r));
  return idleR0()*(1-r/base)}
/* fixed paths (G/S, FPA, V/S, managed DES) and the thrust: idle deceleration of the configuration, 5 kt per NM less for each 1000 ft/min
   of descent (clean: level 10, 1000 ft/min down 5, 2000 ft/min down 0, steeper the speed increases); speed brakes half 50 %, full 100 % more */
function idleDecel(vs,gs){const base=idleBase()*(1+spbEff()),v=-vs*Math.min(1,250/Math.max(1,gs));
  return Math.max(-30,Math.min(60,base-v/200))}
/* the rate of descent (ft/min, positive down) that gives a deceleration of r kt per NM at idle on a fixed path (r negative: an acceleration) */
function idleVs(r,gs){const base=idleBase()*(1+spbEff()),k=Math.max(1,gs/250);r=Math.max(-30,Math.min(base,r));
  return(base-r)*200*k}
/* height (ft) above the DES SPD LIM altitude at which the deceleration starts, so the limit speed is met at that altitude. It is worked out
   with the deceleration the mode will fly, not the present rate: DES shallows the path to about 6.5 kt per NM (idle, idleVs), OP DES goes
   to about 250 ft/min while it slows, V/S and FPA keep their rate at idle. The DES SPD LIM deceleration is flown at about 8 kt per NM
   (about 600 ft/min): from 290 kt it starts some 700 ft above the limit. 200 ft margin, at least 500 ft. */
/* idle descent physics (managed DES): through the air, each 100 ft per NM shallower than the idle gradient slows the aircraft about 0.31 kt/s
   (g x sin of the difference); the gradient that gives a deceleration of r kt per NM at the ground speed gs */
function idleGradW(){const gw=gwNowF()>30?gwNowF():64;return idleGrad()*Math.pow(64/Math.max(40,gw),0.1)}
function decelGrad(r,gs){return Math.max(0,idleGradW()-r*Math.max(100,gs)/(3600*0.00314))}
function spdLimDecel(){if(!FL.spdLimOn)return false;const d=spdLim('des');return Math.abs((FL.spdT??0)-d.spd)<1}
function spdLimLead(dv){if(dv<=0)return 500;const gs=Math.max(100,FL.gs);let r,vs;
  if(FL.ver==='DES'){r=8;vs=decelGrad(8,gs)*gs/60}   /* the deceleration segment of the path: about 1° (8 kt per NM at idle) */
  else if(FL.soe&&DESCENDING.includes(FL.ver)){vs=250;r=Math.max(2.5,idleDecelOpen(-250,gs))}
  else{vs=Math.max(0,-FL.vs);r=Math.max(2.5,idleDecel(Math.min(0,FL.vs),gs))}
  return Math.max(500,dv/r*vs*60/gs+200)}
/* distance (NM) needed to lose dv kt at idle on the present path */
function decelLead(dv){return Math.max(0,dv)/Math.max(2.5,idleDecel(Math.min(0,FL.vs),FL.gs))}
function gaLeg(l){l.seg='ga';if(l.k==='hold'&&!l.fix)return null;return l}
function goAround(){if(!FL.active||FL.ground||FL.stage!=='AIR'||!['APPR','DES'].includes(S.phase))return false;
  cockpitAudio.reset();
  const p=S.active,di=idxK(p,'dest'),map=p.legs.slice(di+1).filter(l=>l.seg==='map');
  if(map.length){const arr=p.legs.filter((l,i)=>i<di&&l.seg==='arr'),ga=[];
    map.forEach((l,i)=>{const c=clone(l);c.seg='ga';if(c.k==='hold'){const fx=map[i-1];const m=String(c.lbl||'').match(/(\d{3})/);
      Object.assign(c,{fix:fx&&fx.id,crs:m?+m[1]:360,turn:/L$/.test(c.id)?'L':'R',time:1,dist:null,type:'DATABASE'});c.def={crs:c.crs,turn:c.turn,time:1,dist:null,type:'DATABASE'};holdName(c)}ga.push(c)});
    const tp={k:'tp',id:'T-P',pos:FL.pos.slice(),seg:'ga'};
    p.legs=[...p.legs.slice(0,di),tp,...ga,{k:'disc'},...clone(arr),clone(p.legs[di]),...clone(map)]}
  S.phase='GA';S.apprArm=false;FL.thr='TO';FL.lvrT=null;FL.ver='SRS';FL.verArm=FCU.alt>FL.alt+250?['CLB']:[];FL.lat='GA TRK';FL.latArm=map.length?'NAV':null;FL.gaTrk=FL.trkT;
  FL.gaSpd=Math.max(FL.ias,vappNow(cfgSpeeds(),S.p2));FL.spdCstOn={};FL.decelFix=null;FL.loc=false;   /* the second approach plans its speed constraints and DECEL again */FL.gsCap=false;FCU.appr=false;FCU.loc=false;FL.ldgSeq=0;FL.tdReached=false;FL.gaT=FL.t;
  FL.conf=FL.conf==='FULL'?'3':FL.conf==='3'?'1+F':FL.conf;if(FL.alt-groundElev()<5)FL.alt=groundElev()+5;
  flightReplan();setFma();refreshAll();return true}

/* ---------- FCU actions arriving in flight ---------- */
const CLIMBING=['CLB','OP CLB','EXP CLB'],DESCENDING=['DES','OP DES','EXP DES'];
function fcuEvent(ev){if(!FL.active)return;const A=FCU.alt;
  if(ev!=='spd-pull')FL.opSmall=Math.abs(A-FL.alt)<1200;   /* level change under 1200 ft: OP DES at 1000 ft/min with A/THR on speed; OP CLB is never limited (always climb thrust) */
  if(ev==='alt-pull'){if(FL.ground)return;if(Math.abs(A-FL.alt)<250)return;FL.ver=A>FL.alt?'OP CLB':'OP DES';FL.verArm=['ALT']}
  if(ev==='alt-push'){if(FL.ground){FL.verArm=['CLB'];return}if(Math.abs(A-FL.alt)<250)return;
    if(A>FL.alt){FL.ver='CLB';FL.verArm=['ALT']}else{FL.ver='DES';FL.verArm=['ALT']}}   /* before T/D: early descent at 1000 ft/min until the path */
  if(ev==='vs-pull'){if(FL.ground)return;FL.ver=FCU.trkFpa?'FPA':'V/S';FL.verArm=['ALT']}
  if(ev==='vs-push'){if(FL.ground)return;FL.ver=FCU.trkFpa?'FPA':'V/S';FCU.vsVal=0;FCU.fpa=0;FL.verArm=[]}
  if(ev==='hdg-pull'){if(FL.ground){FL.latArm=null;return}FL.lat=FCU.trkFpa?'TRK':'HDG';FL.latArm=null}
  if(ev==='hdg-push'){if(FL.ground){FL.latArm='NAV';return}const al=activeLeg(FL.path);   /* on the active leg (not a leg already flown): NAV at once; otherwise armed */
    if(al&&al.q.d<0.3&&Math.abs(al.tae)<90){FL.lat='NAV';FL.latArm=null;FL.seg=al.q.i;FL.s=al.q.s}else FL.latArm='NAV'}
  /* EXPED: engages EXP CLB or EXP DES toward the FCU altitude; pressed again, back to OP CLB or OP DES */
  if(ev==='exped'){if(FL.ground)return;if(FL.ver==='EXP CLB')FL.ver='OP CLB';else if(FL.ver==='EXP DES')FL.ver='OP DES';
    else if(Math.abs(A-FL.alt)>=250){FL.ver=A>FL.alt?'EXP CLB':'EXP DES';FL.verArm=['ALT'];FL.opSmall=false}}
  /* selecting a speed leaves the expedite mode (its speed target is fixed): OP CLB or OP DES */
  if(ev==='spd-pull'){if(FL.ver==='EXP CLB')FL.ver='OP CLB';else if(FL.ver==='EXP DES')FL.ver='OP DES'}
  expedSync();setFma();refreshAll()}
/* the EXPED light is on only while EXP CLB or EXP DES is the active vertical mode (FlyByWire FcuComputer: exped_light_on = expedite mode
   reported active by the FMGC), so it goes off as soon as any other vertical mode takes over */
function expedSync(){FCU.exped=FL.active&&!FL.ground&&(FL.ver==='EXP CLB'||FL.ver==='EXP DES')}

/* ---------- FMA (mode strings from the FlyByWire A32NX FMA) ---------- */
function setFma(){const st=FL.stage,a=S.perf,fx=a.flex!=null&&S.phase!=='GA'?'FLX '+a.flex:'TOGA',f={c1:[],c2:[],c3:[],c4:[],c5:[]};
  const guide=EFIS.fd||FCU.ap1||FCU.ap2;
  const fx2=LV.thr==='TOGA'||S.phase==='GA'?'TOGA':(a.flex!=null?'FLX '+a.flex:'MCT');
  if(st==='LINEUP'){f.c1=[]}
  else if(FL.thr==='TO'&&st!=='IDLE'){f.c1=[['MAN','w'],[fx2,'w']]}
  else if(FL.thr==='GA SOFT'){f.c1=[['MAN','w'],['GA SOFT','w']]}
  else if(FL.thr==='MCT'){f.c1=[['MAN','w'],['MCT','w']]}
  else if(FL.thr==='LVR'){f.c1=[['LVR CLB','w',true]]}
  else if(FCU.athr&&!['ROLLOUT','STOP','IDLE'].includes(st)){
    if(FL.ver==='FLARE'&&FL.alt-groundElev()<25)f.c1=[['RETARD','w']];
    else if(CLIMBING.includes(FL.ver)||FL.ver==='SRS')f.c1=[['THR CLB','g']];
    else if(FL.ver==='DES'&&(FL.marThr||FL.desBelow))f.c1=[[FL.spdIsMach?'MACH':'SPEED','g']];   /* DES below the path, or at the lower margin of the speed range: the A/THR on the speed */   /* managed DES at the lower margin of the speed range: the A/THR holds it */
    else if(DESCENDING.includes(FL.ver))f.c1=[['THR IDLE','g']];
    else f.c1=[[FL.spdIsMach?'MACH':'SPEED','g']]}
  if(guide&&st!=='IDLE'){
    if(['LAND','FLARE','ROLL OUT'].includes(FL.ver))f.land=FL.ver;
    /* lined up: SRS and RWY engage only when the thrust levers are set to FLX/MCT or TOGA; until then the armed modes only */
    else if(st==='LINEUP'){f.c2=[null,FL.verArm.length?[FL.verArm.join(' '),'b']:null];f.c3=[null,FL.latArm?[FL.latArm,'b']:null]}
    else{const crzAlt=FCU.alt===I().crz*100&&FL.alt>20000;
      const sg=v=>v>0?'+'+v:v<0?'-'+Math.abs(v):'0';   /* V/S +1500, V/S -500, V/S 0; FPA +3.0° */
      const vtxt=FL.ver==='V/S'?'V/S '+sg(Math.round(FCU.vsVal||0)):FL.ver==='FPA'?'FPA '+(FCU.fpa>0?'+':FCU.fpa<0?'-':'')+Math.abs(FCU.fpa||0).toFixed(1)+'°':FL.ver;
      f.c2=[[FL.ver==='ALT'&&crzAlt?'ALT CRZ':FL.ver==='ALT*'&&crzAlt?'ALT CRZ*':vtxt,'g'],FL.verArm.length?[FL.verArm.join(' '),cstArmed()?'m':'b']:null];
      f.c3=[[FL.lat==='LOC*'?'LOC *':FL.lat,'g'],FL.latArm?[FL.latArm,'b']:null]}}
  if(npaAppr()){const M={'LOC *':'APP NAV','LOC':'APP NAV','G/S*':'FINAL','G/S':'FINAL'},ren=c=>c&&c.map(x=>x&&[M[x[0]]||x[0].replace('G/S','FINAL').replace(/^LOC\b/,'APP NAV'),x[1]]);
    f.c2=ren(f.c2);f.c3=ren(f.c3);
    if(f.land==='LAND'||(!f.land&&f.c2[0]&&f.c2[0][0]==='FINAL'&&f.c3[0]&&f.c3[0][0]==='APP NAV')){
      f.land='FINAL APP';f.c2=[];f.c3=[];
    }}
  if(FL.tdReached&&!DESCENDING.includes(FL.ver))f.msg='T/D REACHED';
  /* minimums (FBW A32NX_FMCMainDisplay.shouldTransmitMinimums, FMA.tsx): BARO / RADIO / NO DH entered on PERF APPR show on the FMA in descent,
     approach and go-around, and in cruise within 250 NM of the destination; the landing capability joins them once APPR is armed */
  {const q=S.p2,ph=S.phase,toGo=FL.path?FL.path.sThr-FL.s:1e9,inR=!FL.ground&&(['DES','APPR','GA'].includes(ph)||ph==='CRZ'&&toGo<250);
    const mn=!inR?'':q.baro!=null?'BARO '+q.baro:q.radio!=null?(q.radio==='NO'?'NO DH':'RADIO '+q.radio):'';
    if(FCU.appr&&!['ROLLOUT','STOP','IDLE'].includes(st)){const aps=(FCU.ap1?1:0)+(FCU.ap2?1:0);f.c4=aps?[['CAT 3','w'],[aps===2?'DUAL':'SINGLE','w'],[mn,'b']]:[['CAT 1','w'],null,[mn,'b']]}
    else if(mn&&!['ROLLOUT','STOP','IDLE'].includes(st))f.c4=[null,null,[mn,'b']]}
  if(st!=='STOP'){f.c5=[[FCU.ap1&&FCU.ap2?'AP1+2':FCU.ap1?'AP1':FCU.ap2?'AP2':'','w'],[(EFIS.fd?'1':'-')+' FD 2','w'],FCU.athr?['A/THR',FL.thr==='CL'&&st!=='IDLE'?'w':'b']:null]}
  for(const c of['c1','c2','c3'])if(JSON.stringify((f[c]||[])[0])!==JSON.stringify((FL.fma[c]||[])[0]))FL.fmaT[c]=FL.t;
  if(f.land!==FL.fma.land)FL.fmaT.land=FL.t;
  /* automation column: AP, FD and A/THR lines each boxed for 10 s when they change (FlyByWire E1-E3 cells) */
  [0,1,2].forEach(j=>{const a=(f.c5||[])[j],b=(FL.fma.c5||[])[j];if(JSON.stringify(a&&a[0]?a:null)!==JSON.stringify(b&&b[0]?b:null)&&a&&a[0])FL.fmaT['c5_'+j]=FL.t});
  FL.fma=f}

/* ALT armed in magenta, and the PFD target altitude in magenta, when the next level-off is a constraint */
function cstTarget(){if(!flying()||FL.ground||!FL.cst)return null;if(FL.ver==='ALT CST*')return FL.capAlt;if(FL.ver==='ALT CST')return FL.altHold;
  if(FL.ver==='CLB'&&FL.cst.clb!=null&&FL.cst.clb>=FL.alt-200)return FL.cst.clb;if(FL.ver==='DES'&&FL.cst.des!=null&&FL.cst.des<=FL.alt+200)return FL.cst.des;return null}
const cstArmed=()=>FL.verArm.length===1&&FL.verArm[0]==='ALT'&&['CLB','DES'].includes(FL.ver)&&cstTarget()!=null;

/* ---------- one simulation step ---------- */
function step(dt){if(S.tmpy&&typeof ppHoldSync==='function')ppHoldSync(S.tmpy);const ias0=FL.ias;if(FL.sig!==planSig()&&!FL.ground)flightReplan();if(!FL.ground)planNewLat();
  /* managed CLB needs NAV: in HDG / TRK (RWY TRK, GA TRK) it reverts to OP CLB (pulling HDG in a managed climb, SRS to climb without NAV, ALT pushed in HDG) */
  if(!FL.ground&&FL.ver==='CLB'&&['HDG','TRK','RWY TRK','GA TRK'].includes(FL.lat)){FL.ver='OP CLB';FL.verArm=FL.verArm.filter(x=>x!=='CLB');if(!FL.verArm.includes('ALT'))FL.verArm.unshift('ALT')}const P=FL.path,q=S.perf,p2=S.p2,crz=I().crz*100,sp=cfgSpeeds(),gnd=groundElev(),A=FCU.alt;
  const agl=()=>FL.alt-gnd;
  if(PM_AUTO)autoPM(P.sThr-FL.s,sp);lvStep(dt);
  /* LOC, LAND and ROLL OUT never search back along the path (after a go-around the path starts on the final approach) */
  let pr=['NAV','RWY','RWY TRK'].includes(FL.lat)?project(P,FL.pos,FL.seg-2,FL.seg+6):['LOC*','LOC','LAND','ROLL OUT'].includes(FL.lat)?project(P,FL.pos,FL.seg-1,P.pts.length-1):project(P,FL.pos,1,P.pts.length-1);
  /* NAV never jumps ahead along the path: where the path comes back close to itself (an approach that overflies the airport VOR and turns back
     onto the final), the nearest point can lie far ahead; progress then stays on the present segment and the next one */
  if(pr&&FL.lat==='NAV'&&pr.s>FL.s+5){const p1=project(P,FL.pos,FL.seg,FL.seg+1);if(p1&&p1.s>=FL.s-0.5&&p1.d<pr.d+3)pr=p1}
  if(pr){FL.s=FL.lat==='NAV'?Math.max(FL.s,pr.s):pr.s;FL.seg=pr.i;FL.xtk=pr.xtk;
    /* HDG/TRK: a leg is sequenced only inside the sequencing area, within 7 NM of it and tracking within 90 deg of it (FBW LnavDriver).
       Outside it, e.g. on a downwind beside the final, nothing is sequenced: the distance runs direct to the TO waypoint, then along the path. */
    if(!['NAV','RWY','RWY TRK','LOC*','LOC','LAND','ROLL OUT'].includes(FL.lat)&&!FL.ground&&FL.stage==='AIR'){const a=P.pts,A=a[pr.i-1],B=a[pr.i];
      const tae=Math.abs(((brg(A.p,B.p)-FL.trkT+540)%360)-180);
      if(Math.abs(pr.xtk)>=7||tae>=90){const ti=a.findIndex(q=>q.ix!=null&&q.ix>FL.fromIx);
        if(ti>0){FL.s=Math.min(pr.s,a[ti].s-gc(FL.pos,a[ti].p));FL.seg=ti}}}}
  /* hold: at the end of each circuit, back to the fix for another one until IMM EXIT */
  if(P.holds)for(const h of P.holds){if(FL.holdExit===h.ix)continue;if(['NAV'].includes(FL.lat)&&FL.s>=h.s1-0.05&&FL.s<h.s1+2){FL.s=h.s0+Math.max(0,FL.s-h.s1);FL.seg=h.i0+1}}
  {const h=(P.holds||[]).find(h=>FL.s>=h.s0-0.05&&FL.s<h.s1-0.05&&FL.lat==='NAV');FL.inHold=h?h.ix:null;if(!h&&FL.holdExit!=null&&!(P.holds||[]).some(x=>x.ix===FL.holdExit))FL.holdExit=null}
  /* the offset ends once its rejoin point is passed */
  if(S.active.ofst&&P.ofstEnd!=null&&FL.s>P.ofstEnd+0.5)delete S.active.ofst;
  const dtg=P.sThr-FL.s;
  const fi=FL.fromIx;
  {const ti=P.pts.findIndex(q=>q.ix!=null&&q.ix>FL.fromIx),tl=ti>0&&S.active.legs[P.pts[ti].ix];   /* a climb leg (1548) is sequenced at its altitude */
    if(tl&&tl.k==='ca'&&tl.ca!=null&&FL.alt>=tl.ca&&!FL.ground){FL.fromIx=P.pts[ti].ix}}
  for(const pt of P.pts)if(pt.ix!=null&&pt.s<=FL.s+0.05&&pt.ix>FL.fromIx)FL.fromIx=pt.ix;
  if(FL.fromIx!==fi&&S.page==='FPLN'&&!S.secMode)S.fpOff=0;   /* waypoint sequenced: the F-PLN starts again at the FROM line */

  /* take-off roll (measured on the aircraft): 0 to V1 in 40 s at 69 t with FLX thrust, 1 s less per tonne lighter (39 s at 68 t, 30 s at 59 t),
     at a constant acceleration V1 / time; TOGA 13 % more. The same acceleration continues to VR. */
  if(FL.stage==='ROLL'){const toT=Math.max(25,Math.min(45,40-(69-gwNowF()))),acc=(q.v1||130)/toT*(LV.thr==='TOGA'?1.13:1);FL.toAcc=acc;FL.ias+=acc*dt;if(FL.ias>=q.vr){FL.pitch=Math.min(15,FL.pitch+3*dt);if(FL.ias>=q.vr+4){FL.ground=false;FL.stage='AIR';FL.iasR=FL.toAcc||0;FL.loT=FL.t}}}
  const ga=S.phase==='GA',thrRed=ga?(p2.gaThr??defGa()):(q.thr??defRed()),acc=ga?(p2.gaAcc??defGa()):(q.acc??defRed());
  if(FL.thr==='GA SOFT'&&FL.eoEng)FL.thr='TO';
  if((FL.thr==='TO'||FL.thr==='GA SOFT')&&!FL.ground&&FL.alt>=thrRed){FL.thr='LVR';FL.lvrT=FL.t}
  if(FL.thr==='LVR'&&LV.thr==='CL')FL.thr='CL';   /* LVR CLB until the pilot sets the thrust levers to CL */

  let vsT=0,spdT=FL.ias,trkT=FL.trkT;
  if(FL.stage==='AIR'){
    /* ---- lateral ---- */
    /* takeoff: RWY on the ground, RWY TRK once airborne (NAV stays armed), NAV from 400 ft AAL */
    if(FL.lat==='RWY'&&agl()>30)FL.lat=FCU.hdgMgd||FL.latArm==='NAV'?'RWY TRK':(FCU.trkFpa?'TRK':'HDG');
    {const tko=FL.lat==='RWY TRK'||FL.lat==='GA TRK';
      if(FL.latArm==='NAV'&&!((FCU.loc||FCU.appr)&&hasLs())&&!(FL.lat==='GA TRK'&&agl()<100)&&FL.lat!=='RWY'&&!(FL.lat==='RWY TRK'&&agl()<400)&&(tko?pr&&pr.d<0.6&&navTae(P,pr)<90:navCapture(P))){FL.lat='NAV';FL.latArm=null;FCU.hdgMgd=true;FCU.hdgPre=null;
      /* captured on a later leg than the active one: the legs before it are sequenced */
      const ig=FL.icpt;if(ig&&ig.fromIx>FL.fromIx){FL.fromIx=ig.fromIx;const pr=project(P,FL.pos,ig.si,ig.si);if(pr){FL.s=pr.s;FL.seg=pr.i}}FL.icpt=null}}   /* NAV engaged: the HDG/TRK window dashes, managed dot */
    const lg=hasLs()?locGeo(FL.pos):null,lsArmed=(FCU.loc||FCU.appr)&&lg;
    /* LOC (LOC or APPR pushbutton) has priority over NAV: an armed NAV gives way to LOC armed (blue), then LOC*, LOC */
    if(lsArmed&&!['LOC*','LOC','LAND'].includes(FL.lat)){FL.latArm='LOC';
      const hdif=Math.abs(((lg.crs-FL.trkT+540)%360)-180),R=capR();
      /* LOC capture as the turn onto the course must begin: the turn radius x (1 - cos intercept angle), from 0.25 NM to 1.5 NM off the course */
      const dR=destRwy(),foot=dst(dR.r.pos,lg.crs+180,lg.along),side=Math.sign(((brg(FL.pos,foot)-lg.crs+540)%360)-180)||1,
        closing=hdif<3||Math.sign(((FL.trkT-lg.crs+540)%360)-180)===side,ang=Math.atan2(Math.abs(lg.xtk),lg.along+(dR.r.len||3000)/1852)/D2R;
      /* or, closing at up to 60°, inside the beam (2° from the course, about 1.6 dots): no creeping in parallel just outside the arc window */
      const arc=Math.abs(lg.xtk)<Math.min(2.4,Math.max(0.1,R*1.2*(1-Math.cos(Math.min(100,hdif)*D2R))+0.03))&&hdif<100,beam=ang<2&&hdif<=60&&closing;
      if(lg.along>0.5&&lg.along<30&&(arc||beam)){FL.lat='LOC*';FL.latArm=null;FL.loc=true;FL.locAng=arc?100:Math.max(15,hdif)}}
    if(!lsArmed&&FL.latArm==='LOC')FL.latArm=null;
    if(FL.lat==='LOC*'&&lg&&Math.abs(lg.xtk)<0.08&&Math.abs(((lg.crs-FL.trkT+540)%360)-180)<4)FL.lat='LOC';
    const vr=DB.apt[orig()].var||3,L=Math.max(0.8,Math.min(4,FL.gs*30/3600));
    if(FL.lat==='RWY'||FL.lat==='RWY TRK'){const o=DB.apt[orig()],r=o.rwy[S.active.rwy];trkT=r.crs+(o.var||0)}
    else if(FL.lat==='NAV'){if(FL.s>=P.len-0.05){FL.lat='HDG';FCU.hdgMgd=false;FCU.hdg=Math.round((FL.hdgT-vr+360)%360)||360}else trkT=navTrk(P,L)}
    else if(FL.lat==='TRK')trkT=(FCU.hdg??Math.round(FL.trkT-vr))+vr;
    else if(FL.lat==='HDG')trkT=trkOfHdg((FCU.hdg??Math.round(FL.hdgT-vr))+vr,FL.tas,FL.wind);   /* HDG: the selected heading drifts with the wind */
    else if(FL.lat==='GA TRK')trkT=FL.gaTrk;
    else if(['LOC*','LOC','LAND'].includes(FL.lat)&&lg){const d=destRwy(),Ll=Math.max(0.5,Math.min(2,FL.gs*12/3600)),tgt=dst(d.r.pos,lg.crs+180,Math.max(-2,lg.along-Ll));trkT=brg(FL.pos,tgt);
      /* LOC*: the capture is flown as the 25° bank arc that rolls out on the course: the track asked for is the course plus the angle at
         which a circle of the ground radius R tangent to the course passes at the present distance from it (xtk = R(1-cos angle)); close
         in, the 12 s lookahead keeps the course */
      if(FL.lat==='LOC*'&&Math.abs(lg.xtk)>0.04){const R=capR(),foot=dst(d.r.pos,lg.crs+180,lg.along),side=Math.sign(((brg(FL.pos,foot)-lg.crs+540)%360)-180)||1,
          th=Math.acos(Math.max(-1,Math.min(1,1-Math.abs(lg.xtk)/(R*1.2))))/D2R;trkT=(lg.crs+side*Math.min(th,FL.locAng??100,100)+360)%360}}   /* captured inside the beam: hold the intercept angle (at least 15°) and roll out on the arc */   /* tighter than NAV: 12 s ahead on the course */
    /* ---- vertical ---- */
    const capBand=Math.max(50,Math.abs(FL.vs)*0.10),   /* ALT*: thrust change and capture start at 10 % of the vertical speed before the altitude (3000 ft/min: 300 ft) */
      CK=cstrNow();FL.cst=CK;
    const gp=!FL.ground&&(['TAKEOFF','CLB','GA'].includes(S.phase)||CLIMBING.includes(FL.ver)||FL.ver==='SRS')?1-0.35*(FL.gearPos??1):1;FL.gp=gp;   /* gear drag follows the gear position: 35 % less climb rate and acceleration with the gear down (SRS about 1560 ft/min), full once up and locked, gradual in transit */
    if(FL.ver==='SRS'){const rate=FL.thr==='GA SOFT'?2000:2400;
      spdT=ga?FL.gaSpd:q.v2+10;if(!FCU.spdMgd&&FCU.spd!=null)spdT=FCU.mach?iasOf(FCU.spd*sos(FL.alt),FL.alt):FCU.spd;if(ga&&FL.vlsT!=null&&FCU.spdMgd!==false){spdT=Math.min(spdT,FL.vlsT+(FL.eoEng?15:25));spdT=Math.max(spdT,Math.ceil(FL.vlsT))}   /* go-around SRS (FCOM DSC 22-30): VAPP or the speed at TOGA, the higher, at most VLS+25 (VLS+15 one engine out), never below VLS, which rises as the flaps retract (FULL to 3) */   /* a selected speed is followed in SRS too, below the acceleration altitude */
      vsT=(ga?Math.min(rate,FL.vs+600):rate)*gp;
      if(FL.alt>=acc){FL.opSmall=false;if(A>FL.alt+capBand){FL.ver=FL.verArm.includes('OP CLB')?'OP CLB':'CLB';FL.verArm=['ALT']}else{FL.ver='ALT*';FL.verArm=[]}if(!ga)S.phase='CLB'}}
    FL.soe=false;
    if(CLIMBING.includes(FL.ver)){FL.soe=true;   /* THR CLB, speed on elevator: V/S computed after the speed target; an open climb is never limited (no 1000 ft/min for a small level change) */
      const lc=FL.ver==='CLB'&&CK.clb!=null&&CK.clb>=FL.alt-200?CK.clb:null;   /* managed climb: level off at the constraint first */
      if(lc!=null&&lc-FL.alt<capBand){FL.ver='ALT CST*';FL.capAlt=lc;FL.verArm=['CLB']}else if(lc==null&&A-FL.alt<capBand)FL.ver='ALT*'}
    if(DESCENDING.includes(FL.ver)){const fl=FL.ver==='DES'&&CK.des!=null&&CK.des<=FL.alt+200?CK.des:null,pa=Math.max(profileAlt(dtg),A,fl??-1e9);
      const slope=profileAlt(dtg)-profileAlt(Math.max(0,dtg-1));   /* ft per NM: 318 on a 3° segment, 0 where the path is level at a constraint */
      /* below the path (early descent): 1000 ft/min with the A/THR on the speed target (SPEED) until the path is met (within 50 ft) */
      if(FL.ver==='DES'){if(slope>50&&pa-FL.alt>300)FL.desBelow=true;else if(pa-FL.alt<50||slope<=50)FL.desBelow=false}else FL.desBelow=false;
      if(FL.ver==='DES')vsT=FL.desBelow?-1000
        :Math.max(-3500,Math.min(slope>50?-300:0,(pa-FL.alt)*3-Math.max(0,slope)*FL.gs/60));
      /* deceleration on the descent path (FMGS deceleration segment): more than 3 kt above the target (a speed constraint, the speed limit,
         a lower selected speed), the rate of descent is reduced to the idle rate giving about 6.5 kt per NM; with a speed constraint flown,
         the path is then rejoined no faster than the idle rate that holds the speed, so the constraint is kept */
      /* in the managed speed range the path is flown at idle and the speed floats; at the upper margin the pitch holds the speed and the
         path is left (the aircraft gets high, VDEV down); below the lower margin the A/THR adds thrust (SPEED) and the pitch keeps the path */
      if(FL.ver==='DES'&&FL.spdMar){const over=FL.ias-FL.spdMar[1];if(over>-3)vsT=Math.max(vsT,-Math.max(0,idleGrad()-Math.min(300,(over+3)*40))*FL.gs/60)}   /* the idle gradient holds the speed; above it, shallower to slow down */
      else if(FL.ver==='DES'){const over=FL.ias-(FL.spdT??FL.ias),lim=spdLimDecel(),r=lim?8:6.5;
          /* about 6.5 kt per NM (8 kt per NM, about 600 ft/min, for the DES SPD LIM), eased over the last knots, held until 1 kt above */
          /* the speed comes first: the deceleration shallows the descent even above the path (the aircraft ends high, VDEV down, and
             rejoins the path at idle once the speed is reached) */
          if(over>1)vsT=Math.max(vsT,-decelGrad(over>3?r:Math.max(4,over+3.5),FL.gs)*FL.gs/60);
        else if((lim||(FL.cst&&FL.cst.spd!=null))&&FL.ias>=(FL.spdT??FL.ias)-2)vsT=Math.max(vsT,-idleGradW()*FL.gs/60)}   /* at the limit or constraint speed: no steeper than idle allows without gaining speed (no dive and brake, no fight) */
      else if(FL.opSmall&&FL.ver==='OP DES')vsT=-1000;else FL.soe=true;   /* THR IDLE, speed on elevator */
      if(fl!=null&&FL.alt-fl<capBand){FL.ver='ALT CST*';FL.capAlt=fl;FL.verArm=['DES']}else if(fl==null&&FL.alt-A<capBand)FL.ver='ALT*'}
    if(FL.ver==='V/S'||FL.ver==='FPA'){vsT=FL.ver==='FPA'?Math.tan((FCU.fpa||0)*D2R)*FL.gs*101.27:(FCU.vsVal||0);
      /* climb steeper than CLB thrust can hold at the speed: the speed decays (dynamics), never below VLS: the rate allowed comes down
         smoothly to the climb capability as the speed nears VLS + 1 kt (300 ft/min per kt), so the aircraft settles at VLS with the rate
         of climb CLB thrust holds there, without hunting */
      if(vsT>0&&FL.vlsT!=null){const cap=clbCapVs();if(vsT>cap)vsT=Math.min(vsT,Math.max(0,cap+(FL.ias-FL.vlsT-1)*300))}
      if((vsT>0&&A>FL.alt&&A-FL.alt<capBand)||(vsT<0&&A<FL.alt&&FL.alt-A<capBand))FL.ver='ALT*'}
    if(FL.ver==='ALT*'){if(FL.capAlt==null)FL.capAlt=A;const ca=FL.capAlt;vsT=Math.max(-Math.abs(FL.vs)-200,Math.min(Math.abs(FL.vs)+200,(ca-FL.alt)*10));   /* capture law matched to the 10 % band: no step in the vertical speed */
      if(Math.abs(ca-FL.alt)<25){FL.alt=ca;FL.altHold=ca;FL.ver='ALT';FL.capAlt=null;FL.verArm=FL.verArm.filter(x=>x==='DES'||x==='G/S')}}else if(FL.ver!=='ALT CST*')FL.capAlt=null;
    /* ALT CST*, ALT CST: level at the constraint; the climb or descent resumes once its waypoint is sequenced */
    if(FL.ver==='ALT CST*'){const ca=FL.capAlt??FL.alt;vsT=Math.max(-Math.abs(FL.vs)-200,Math.min(Math.abs(FL.vs)+200,(ca-FL.alt)*5));
      if(Math.abs(ca-FL.alt)<25){FL.alt=ca;FL.altHold=ca;FL.ver='ALT CST';FL.capAlt=null}}
    if(FL.ver==='ALT CST'){const h=FL.altHold??FL.alt;vsT=(h-FL.alt)*4;
      if(FL.verArm.includes('CLB')){if(CK.clb==null||CK.clb>h+50){if(A>FL.alt+capBand){FL.ver='CLB';FL.verArm=['ALT']}else{FL.ver='ALT';FL.verArm=[]}}}
      else if(CK.des==null||CK.des<h-50){if(A<FL.alt-capBand){FL.ver='DES';FL.verArm=['ALT']}else{FL.ver='ALT';FL.verArm=[]}}}
    /* ALT holds the altitude it captured; a new FCU altitude needs a pull or push */
    if(FL.ver==='ALT'){vsT=((FL.altHold??FL.alt)-FL.alt)*4}
    if(FL.verArm.includes('DES')&&!FL.ver.startsWith('ALT CST')&&profileAlt(dtg)<=FL.alt+30&&A<FL.alt-250){FL.ver='DES';FL.verArm=['ALT']}
    if(S.phase==='CRZ'&&FL.s>=FL.td&&!DESCENDING.includes(FL.ver)&&!FL.verArm.includes('DES')&&!FL.tdReached){FL.tdReached=true;msg2('T/D REACHED',false,()=>!flying()||!FL.tdReached)}
    if(DESCENDING.includes(FL.ver))FL.tdReached=false;
    /* STEP ALTS: at the step waypoint (and after it) the step starts once the FCU altitude is set to the step altitude;
       a step climb in CLB, a step descent as a cruise descent in DES at 1000 ft/min; the new level becomes the CRZ FL */
    if(S.phase==='CRZ'&&FL.ver==='ALT'&&typeof nextStep==='function'){const st=nextStep();if(st&&st.passed&&Math.abs(A-st.alt)<50&&Math.abs(FL.alt-st.alt)>250){
      I().crz=Math.round(st.alt/100);delete S.active.legs[st.ix].step;FL.td=P.sThr-tdDist();FL.tdReached=false;
      if(st.alt>FL.alt){FL.ver='CLB';FL.verArm=['ALT']}else{FL.ver='DES';FL.crzDes=true;FL.verArm=['ALT']}}}
    if(FL.ver!=='DES')FL.crzDes=false;
    if(FL.ver==='DES'&&FL.crzDes)vsT=Math.max(-1000,Math.min(0,(A-FL.alt)*3));
    /* glideslope */
    const gsArmed=FCU.appr&&lg;
    if(gsArmed&&!FL.gsCap&&!FL.verArm.includes('G/S')&&!['G/S*','G/S','LAND','FLARE'].includes(FL.ver))FL.verArm=[...FL.verArm.filter(x=>x!=='DES'),'G/S'];
    if(!gsArmed&&FL.verArm.includes('G/S'))FL.verArm=FL.verArm.filter(x=>x!=='G/S');
    /* G/S*: from below 40 ft under the beam; from above only when the tip of the glide slope diamond touches the centre of the scale (diamond half
       height 12 px, dots 36 px apart, 0.4 degree per dot: one third of a dot, 0.13 degree above the path); until then the descent mode in use goes on */
    const gsDev=lg?FL.alt-gsAlt(lg.along):0,gsTop=lg?Math.max(40,lg.along*6076*Math.tan(0.4/3*D2R)):40;
    /* a LOC approach (LOC 24, LOC 31): no glide slope signal, so G/S never captures (it stays armed if APPR is pushed); the descent is flown in V/S or FPA */
    const gsSig=!/^LOC/.test((S.active&&S.active.appr)||'');
    if(gsSig&&gsArmed&&FL.verArm.includes('G/S')&&FL.loc&&lg.along>0.5&&lg.along<25&&gsDev>=-40&&gsDev<=gsTop){FL.ver='G/S*';FL.verArm=[];FL.gsCap=true;FL.gssT=FL.t}   /* G/S usable out to 25 NM (it captured only inside 12 NM: on the beam at 20 NM out of Madinah it waited until 11 NM) */
    if(['G/S*','G/S','LAND','FLARE'].includes(FL.ver)){const ga=gsAlt(lg?lg.along:dtg);vsT=Math.max(-1500,(ga-FL.alt)*4-(typeof profGeo==='function'?profGeo().fs:318)*FL.gs/60);
      if(FL.ver==='G/S*'&&Math.abs(ga-FL.alt)<30&&FL.t-FL.gssT>8)FL.ver='G/S';
      if(FL.ver==='G/S'&&agl()<400&&FL.lat==='LOC'){FL.ver='LAND';FL.lat='LAND'}
      if(FL.ver==='LAND'&&agl()<40)FL.ver='FLARE';
      if(FL.ver==='FLARE')vsT=-Math.max(240,agl()*12)}   /* flare: about 7 s from 40 ft to touchdown */
    /* ---- speed ---- */
    if(FL.ver!=='SRS'){
      /* selected speed: SPD to MACH in the climb when the selected speed reaches the programmed Mach, MACH to SPD in the descent at the programmed descent speed */
      if(!FCU.spdMgd&&FCU.spd!=null){const mI=iasOf(mgd.crzM()*sos(FL.alt),FL.alt);
        if(!FCU.mach&&FL.vs>300&&FCU.spd>=mI){FCU.mach=true;FCU.spd=Math.round(mgd.crzM()*100)/100}
        else if(FCU.mach&&FL.vs<-300&&iasOf(FCU.spd*sos(FL.alt),FL.alt)>=mgd.des()){FCU.mach=false;FCU.spd=mgd.des()}}
      let mm=false;
      if(!FCU.spdMgd&&FCU.spd!=null)spdT=FCU.mach?iasOf(FCU.spd*sos(FL.alt),FL.alt):FCU.spd;
      else{const lim=spdLim('clb'),dl=spdLim('des'),mmo=iasOf((S.phase==='DES'?mgd.desM():mgd.crzM())*sos(FL.alt),FL.alt);
        /* managed: the target is the programmed speed until it equals the programmed Mach, then the Mach (and the reverse in the descent) */
        if(S.phase==='CLB'||S.phase==='TAKEOFF'){const v=FL.alt<lim.alt?lim.spd:mgd.clb();mm=FL.ver!=='EXP CLB'&&mmo<v;spdT=FL.ver==='EXP CLB'?sp.GD:Math.min(v,mmo)}
        else if(S.phase==='CRZ'){spdT=mmo;mm=true;if(mgd.clb()<mmo){spdT=mgd.clb();mm=false}   /* low cruise level (FL170, FL240): the ECON speed, not the Mach (0.77 at FL170 would be 360 kt, above VMO) */
          const rm=typeof rtaMach==='function'?rtaMach(FL.alt):null;if(rm){spdT=iasOf(rm*sos(FL.alt),FL.alt);mm=true}}
        else if(S.phase==='DES'){const em=iasOf(0.80*sos(FL.alt),FL.alt);/* the speed limit is started early enough to be met at the limit altitude, and kept once started (a level-off on the way does not cancel it) */
          /* in DES on the path: where the path's deceleration segment begins (so the slowdown is flown on it, not after it with the path
             running away below); otherwise from the altitude */
          const pg=FL.ver==='DES'&&FL.path?profGeo():null,dDec=pg&&pg.dDec!=null&&dl.alt===spdLim('des').alt?pg.dDec:null;
          if(FL.alt<dl.alt+spdLimLead(FL.ias-dl.spd)||(dDec!=null&&dtg<=dDec+0.2&&FL.alt>dl.alt-500))FL.spdLimOn=true;else if(FL.alt>dl.alt+6000)FL.spdLimOn=false;
          const v=FL.ver==='EXP DES'?340:FL.spdLimOn?dl.spd:mgd.des();
          mm=FL.ver==='EXP DES'?em<340:mmo<v;spdT=FL.ver==='EXP DES'?Math.min(340,em):Math.min(v,mmo)}
        else if(S.phase==='GA')spdT=sp.GD;
        else if(S.phase==='APPR')spdT=apprCfgSpd(sp,p2)}   /* the speed of the configuration actually set */
      /* managed speed in a hold: the hold speed, from the deceleration point before its fix */
      /* clean: green dot (hold speed); flaps extended: the speed of the configuration. After the exit the speed of the phase comes back
         (in the approach phase, green dot clean) */
      {const hs=FL.conf==='0'?holdSpd():apprCfgSpd(sp,p2);
        const nh=(P.holds||[]).find(h=>FL.holdExit!==h.ix&&h.s1>FL.s);if(nh&&(FL.inHold===nh.ix||FL.s>=nh.sE-0.05||nh.sE-FL.s<=decelLead(FL.ias-hs)+2)){FL.hsActive=nh.ix;if(FCU.spdMgd||FCU.spd==null){spdT=Math.min(spdT,hs);mm=false}}else FL.hsActive=null}
      /* engine out (FMGC EO condition): managed speed green dot in climb and cruise */
      if(FL.eoEng&&S.eo&&(FCU.spdMgd||FCU.spd==null)&&['CLB','CRZ'].includes(S.phase)){spdT=sp.GD;mm=false}
      FL.spdIsMach=!FCU.spdMgd&&FCU.spd!=null?FCU.mach:mm;if(FCU.spdMgd)FCU.mach=mm;
      /* speed constraint (managed speed only); the unconstrained managed speed is kept for the deceleration point of the next one */
      FL.spdU=spdT;
      if((FCU.spdMgd||FCU.spd==null)&&CK.spd!=null&&!['EXP CLB','EXP DES'].includes(FL.ver))spdT=Math.min(spdT,Math.max(CK.spd,['DES','APPR'].includes(S.phase)?apprCfgSpd(sp,p2):sp.VLS));   /* never below the manoeuvring speed of the configuration (green dot, S, F, VAPP) in the descent and approach */   /* approach phase: the configuration speed directly (not held up by the VLS moving while the flaps travel) */
      /* A/THR speed protection (as on the aircraft): the speed target, managed or selected, is never below VLS of the present configuration
         (VLS moves with the slats and flaps, FL.vlsT); not in SRS, the flare or on the ground */
      if(FL.stage==='AIR'&&FL.vlsT!=null&&FL.ver!=='FLARE'&&!(FL.ver==='SRS'&&S.phase!=='GA'))spdT=Math.max(spdT,Math.ceil(FL.vlsT));   /* also in the go-around SRS: VLS rises as the flaps retract (FULL to 3) */
      if(FL.ver==='FLARE')spdT=Math.min(spdT,FL.ias-dt)}   /* about 1 kt/s lost in the flare */
    /* ---- phases ---- */
    /* diversion: a new CRZ FL entered on the PROG page in the go-around or approach phase, and the aircraft climbing toward it: climb phase */
    if(S.newCrzClb){if(!['GA','APPR'].includes(S.phase)||FL.alt>=crz-50)S.newCrzClb=false;
      else if(FL.vs>300&&['CLB','OP CLB','V/S','FPA','ALT CST*','ALT*','EXP CLB'].includes(FL.ver)&&(FL.ver!=='SRS')){S.phase='CLB';S.newCrzClb=false;S.apprArm=false;FL.desS=null;FL.spdLimOn=false;FL.spdKeep=null;FL.spdKeepIx=null;FL.spdCstOn={};FL.decVd=null;FL.gaFlap=false}}
    /* a climb above the CRZ FL (ATC gives FL210 cruising at FL170): the CRZ FL follows the FCU altitude up, never down (FBW: a higher
       FCU altitude with a climb mode engaged in CLB or CRZ updates the cruise level) */
    if(['CLB','CRZ'].includes(S.phase)&&I().crz&&FCU.alt>I().crz*100+50&&FL.vs>100&&['CLB','OP CLB','V/S','FPA','EXP CLB','ALT*','ALT CST*'].includes(FL.ver)){
      I().crz=Math.round(FCU.alt/100);if(S.phase==='CRZ')S.phase='CLB';if(FL.path&&typeof tdDist==='function'){FL.td=FL.path.sThr-tdDist();FL.tdReached=false}}
    if(S.phase==='CLB'&&FL.ver==='ALT'&&Math.abs(FL.alt-I().crz*100)<50)S.phase='CRZ';
    if((S.phase==='CRZ'||S.phase==='CLB')&&FL.s>FL.path.len*0.4&&(vsT<0||FL.vs<-300)&&(DESCENDING.includes(FL.ver)||FL.ver==='V/S'||FL.ver==='FPA')&&FL.alt<crz-200){S.phase='DES';FL.desS=FL.s}   /* where the descent began: speed constraints passed before it (in cruise) no longer apply */
    if(S.phase==='DES'&&dtg<decelNm()&&['NAV','LOC*','LOC'].includes(FL.lat))S.phase='APPR';   /* DECEL: approach phase in NAV or LOC, else ACTIVATE APPR PHASE */
    /* ---- configuration (PM) ---- */
    /* configuration: flaps and landing gear on the pilot's commands (LEVERS panel), no automatic sequence */
    /* any other vertical mode (FPA, V/S, DES, FINAL) near the runway: flare at 40 ft, then touchdown and rollout */
    if(!['FLARE','G/S*','G/S','LAND'].includes(FL.ver)&&FL.vs<0&&agl()<40&&dtg<1.5&&dtg>-1.5&&FL.gear){FL.ver='FLARE';FL.verArm=[]}
    /* the ground: below the runway elevation away from the runway (or gear up there) the flight ends */
    if(FL.alt<gnd-1&&FL.vs<0&&FL.ver!=='FLARE'){const rw=dtg<1.5&&dtg>-1.5&&FL.gearPos>=1;if(rw){FL.ver='FLARE'}else{FL.alt=gnd;FL.vs=0;FL.ias=0;FL.ground=true;FL.stage='STOP';S.phase='GROUND CONTACT';FL.running=false;S.msg='GROUND CONTACT'}}
    if(FL.ver==='FLARE'&&agl()<=1&&FL.vs<=0&&FL.gearPos<1){FL.ground=true;FL.alt=gnd;FL.vs=0;FL.ias=0;FL.stage='STOP';S.phase='GEAR UP LANDING';FL.running=false;S.msg='GEAR NOT DOWN AT TOUCHDOWN'}
    /* the speed target shown on the PFD stays where it was (VAPP) from the flare to the stop, while the speed decays */
    if(FL.ver==='FLARE'){if(FL.tdSpd==null)FL.tdSpd=FL.spdT??null}else if(!FL.ground)FL.tdSpd=null;
    if(FL.ver==='FLARE'&&agl()<=1&&FL.vs<=0&&FL.gearPos>=1){FL.ground=true;FL.stage='ROLLOUT';FL.ver='ROLL OUT';FL.lat='ROLL OUT';FL.alt=gnd;FL.vs=0;FCU.ap1=FCU.ap2=false;FCU.athr=false;FL.tdPitch=Math.max(0.5,FL.pitch);FL.tdT=FL.t}}
  if(FL.stage==='ROLLOUT'){const idle=['IDLE','REVIDLE','REVMAX'].includes(LV.thr),ab=idle&&LV.askid&&LV.abrk;
    let dec=!idle?0.6:ab?{LO:2.5,MED:3.7,MAX:4.6}[LV.abrk]:LV.askid?(FL.ias>40?3:2.3):1.9;if(ab&&FL.ias<40)dec=Math.min(dec,2.7);   /* gentler roll-out (v0.15.7) */
    if(LV.thr==='REVMAX'&&FL.ias>70)dec+=1.1;else if(LV.thr==='REVIDLE'&&FL.ias>70)dec+=0.3;LV.decel=!!ab&&FL.ias>2;
    FL.ias=Math.max(0,FL.ias-dec*dt);{const x=Math.min(1,Math.max(0,(FL.t-(FL.tdT??FL.t))/3));FL.pitch=Math.max(0,(FL.tdPitch||6)*(1-x*x*(3-2*x)))}   /* nose down: from the touchdown pitch to 0 in 3 s, eased at both ends */
    const lg=locGeo(FL.pos),d=destRwy();trkT=brg(FL.pos,dst(d.r.pos,lg.crs+180,lg.along-1));if(FL.ias<=0){FL.stage='STOP';S.phase='DONE';FL.running=false}}
  if(FL.stage==='ROLL'){const o=DB.apt[orig()],r=o.rwy[S.active.rwy];trkT=r.crs+(o.var||0)}

  if(FL.stage==='AIR')spdT=Math.min(spdT,VFE[FL.conf]-4,FL.gear?VLE-4:999);   /* flaps or gear not retracted: the speed is held below VFE / VLE */
  /* speed on elevator (OP CLB, CLB, EXP CLB with CLB thrust; OP DES, EXP DES with idle): the vertical speed is what the thrust leaves
     once the acceleration toward the target speed is paid for (climb or descent capability minus the energy used to accelerate) */
  if(FL.stage==='AIR'&&FL.soe){const climb=CLIMBING.includes(FL.ver),k=Math.max(150,FL.tas)*5.3;
    const cap2=climb?clbCapVs():-(600+Math.max(0,FL.ias-200)*12+FL.alt*0.035)-cfgDrag(),g2=FL.gp||1;let a=Math.max(-1,Math.min(1,(spdT-(FL.ias+(FL.iasR||0)*2))*0.12))*(climb?g2:1),v=cap2-k*a;   /* the speed 2 s ahead: the pitch starts to change 1 to 2 kt before the target, no overshoot */
    if(climb&&v<0){v=0;a=cap2/k}
    /* accelerating (speed more than 3 kt above) with climb power: OP CLB +250 ft/min, managed CLB +1200 ft/min (after SRS, from the
       acceleration altitude), the rest of the thrust for the speed */
    /* the last 3 kt: the rate of climb goes from that value to the full climb rate as the speed closes on its target, together */
    {const vAcc=FL.ver==='OP CLB'?250:FL.ver==='CLB'?1200:null,dS=spdT-FL.ias,win=Math.max(3,3+Math.max(0,FL.iasR||0)*4);if(climb&&vAcc&&dS>0&&cap2>vAcc){const f=Math.min(1,dS/win);v=vAcc*f+cap2*(1-f);a=(cap2-v)/k}}   /* the pitch-up begins earlier the faster the speed is rising (about 7 kt before the target at 1 kt/s), so the target is met without overshoot */
    /* idle descent: the rate of descent that gives the deceleration (or acceleration) wanted; the speed then follows the rate actually flown */
    /* speed target above the speed (speed selected up, EXP DES): the nose goes down, the rate of descent increases and the speed increases in
       proportion to it; OP DES up to 10 kt per NM (4000 ft/min clean), EXP DES up to 15 kt per NM (5000 ft/min clean) */
    if(!climb){v=-idleVsOpen(Math.max(FL.ver==='EXP DES'?-15:-10,FL.ias-spdT),FL.gs);a=-idleDecelOpen(FL.vs,FL.gs)*FL.gs/3600;
      /* open descent with a speed below: idle, -250 ft/min while it decelerates; over the last 3 kt the rate of descent goes back to the
         on-speed idle descent as the speed closes on its target, together */
      const dD=FL.ias-spdT;if(dD>0){const f=Math.min(1,dD/3),vOn=-idleVsOpen(0,FL.gs);v=-250*f+vOn*(1-f)}}
    FL.accT=a;FL.capV=climb?cap2:null;vsT=v}
  expedSync();FL.spdT=spdT;vsT=Math.max(-6000,Math.min(6000,vsT));
  /* managed DES speed range (FCOM, magenta brackets): on the ECON descent speed, from the T/D to the DES SPD LIM deceleration, the speed
     may float at idle between the target - 20 kt (not below green dot or VLS) and the target + 20 kt (not above VMAX, VMO - 3 kt or
     MMO - 0.006); a speed constraint or the speed limit ends it */
  FL.spdMar=null;
  if(FL.ver==='DES'&&!FL.desBelow&&FCU.spdMgd!==false&&S.phase==='DES'&&!(FL.cst&&FL.cst.spd!=null)&&!FL.spdLimOn&&FL.stage==='AIR'){
    if(FL.hsActive==null){const gd=charSpeeds(gwNowF()).O,hi=Math.min(spdT+20,347,iasOf(0.814*sos(FL.alt),FL.alt),FL.vmax??999),
      lo=Math.max(spdT-20,gd,FL.vlsT??0);if(hi>lo)FL.spdMar=[lo,hi]}}
  /* ---- dynamics ---- */
  if(FL.stage==='AIR'){const g3=FL.gp||1;/* thrust at idle sets how fast the speed can come back: never faster than the idle deceleration of the configuration and rate of descent */
    const idle=FL.ver==='FLARE'||FL.ver==='SRS'?-9:-idleDecel(FL.vs,FL.gs)*FL.gs/3600;
    /* speed reduction with the auto-thrust on the speed (managed or selected): more than 10 kt to lose, the thrust goes to idle and the speed
       comes back at the idle deceleration; 3 kt before the target the thrust comes out of idle and the last knots go at 90 % of the idle
       deceleration. A reduction of 10 kt or less never goes to idle: 90 % of the idle deceleration throughout. */
    if(!FL.soe){const over=FL.ias-spdT;if(over>10&&!FL.thrIdle)FL.thrIdle=true;else if(over<=3)FL.thrIdle=false}else FL.thrIdle=false;
    const dRate=FL.soe?idle:idle*(FL.thrIdle||idle>=0?1:0.9);
    /* speed change (kt/s). The pitch leads, the speed follows: with the thrust fixed (speed on elevator: CLB thrust in OP CLB / CLB, idle in
       OP DES / DES) the acceleration comes from the vertical speed actually flown (the pitch), not the one asked for, so the speed and its
       trend change only as the pitch changes. With the A/THR on the speed, the speed closes on its target in proportion to the error, and
       every change of acceleration builds up over about 2 s (engine spool up and down): no jump of the trend arrow or the speed scale. */
    const kE=Math.max(150,FL.tas)*5.3;
    /* CLB thrust builds up over about 4 s from the thrust that held the previous path (engine spool), so the pitch keeps up with it */
    if(FL.soe&&FL.capV!=null){if(FL.capE==null)FL.capE=Math.min(FL.capV,Math.max(FL.vs,0));FL.capE+=(FL.capV-FL.capE)*Math.min(1,dt/4)}else FL.capE=null;
    let rDes=FL.soe?(FL.capV!=null?(FL.capE-FL.vs)/kE:FL.accT):Math.max(dRate,Math.max(-1.6,Math.min(1.6*g3,(spdT-(FL.ias+(FL.iasR||0)*2))*0.35)));
    /* V/S or FPA climb above the climb capability: CLB thrust (the A/THR at its maximum) and the speed decays, the faster the steeper the
       climb: the excess rate of climb is paid by the kinetic energy (about 1600 ft/min per kt/s at 300 kt TAS) */
    if(!FL.soe&&(FL.ver==='V/S'||FL.ver==='FPA')&&FL.vs>0){const ex=FL.vs-clbCapVs();if(ex>0)rDes=Math.min(rDes,-ex/kE)}
    /* managed DES speed range: idle thrust, the speed follows the path actually flown against the idle gradient (about 0.3 kt/s for each
       100 ft per NM steeper; speed brakes add the drag of their position); at the lower margin the A/THR holds it with thrust */
    FL.marThr=false;
    /* the FMS builds the path for idle at the target speed (geometric segments included, as the real one plans them with its weight and
       winds), so on the path the speed stays near the bug. What moves it is what the plan did not know: about a quarter of the wind
       (the forecast error: the gradient through the air, vs against TAS, weighed 25 % against the ground one), so a strong headwind
       makes the path shallower through the air and the speed decays, a tailwind the opposite; and a light aircraft decelerates on it
       (idle gradient x (64 t / weight)^0.1). Only strong winds or a very light aircraft
       reach a margin; at the lower one the A/THR holds it (FMA SPEED) */
    if(!FL.soe&&FL.ver==='DES'&&FL.spdMar){const P=FL.path,dtg=P?P.sThr-FL.s:0,G=P?Math.max(150,profileAlt(dtg+0.5)-profileAlt(Math.max(0,dtg-0.5))):idleGrad(),
        gw=gwNowF()>30?gwNowF():64,gid=G*Math.pow(64/Math.max(40,gw),0.1),gG=-FL.vs*60/Math.max(100,FL.gs),gA=-FL.vs*60/Math.max(100,FL.tas||FL.gs),ga=gG+0.25*(gA-gG),
        /* above the crossover the target is a Mach number, and the same Mach is more IAS lower down: the path is planned for the constant
           Mach descent, so on it the IAS rises with the Mach target (it used to stay put and drift to the lower margin until the IAS
           target took over) */
        mR=FL.spdIsMach&&FL.vs<0?(iasOf(mgd.desM()*sos(FL.alt-100),FL.alt-100)-iasOf(mgd.desM()*sos(FL.alt),FL.alt))*(-FL.vs)/6000:0,
        phys=Math.max(-1.6,Math.min(1.6,0.00314*(ga-gid)+mR-spbEff()*idleBase()*FL.gs/3600)),lo=FL.spdMar[0];
      if(FL.ias<lo+0.5&&phys<(lo-FL.ias)*0.35){rDes=Math.min(1.6,(lo-FL.ias)*0.35);FL.marThr=true}else rDes=phys}
    /* managed DES outside the speed range (slowing to the speed limit or a constraint, or holding it): the A/THR holds the target with
       thrust when slow; when fast, idle, and the speed comes off by the same physics as on the path (so the deceleration segment of the
       path, about 1°, gives the 8 kt per NM it is planned for) */
    else if(!FL.soe&&FL.ver==='DES'){const gA=-FL.vs*60/Math.max(100,FL.tas||FL.gs),gG=-FL.vs*60/Math.max(100,FL.gs),ga=gG+0.25*(gA-gG),
        idle=Math.max(-1.6,Math.min(1.6,0.00314*(ga-idleGradW())-spbEff()*idleBase()*FL.gs/3600));
      rDes=Math.max(idle,Math.max(-1.6,Math.min(1.6*g3,(spdT-(FL.ias+(FL.iasR||0)*2))*0.35)))}
    if(FL.ver==='FLARE')rDes=Math.max(-1.5,Math.min(0,spdT-FL.ias));
    FL.iasR=(FL.iasR??0)+(rDes-(FL.iasR??0))*Math.min(1,dt/2);
    FL.ias+=FL.iasR*dt;
    /* lift-off: the rate of climb builds up along an S curve (slow, faster, slow) and reaches its target 5 s after lift-off */
    const lo=FL.ver==='SRS'&&S.phase!=='GA'&&FL.loT!=null?(FL.t-FL.loT)/5:1;
    /* the vertical speed changes smoothly: its rate of change builds up and eases off (at most 500 ft/min per second per second, 700 ft/min
       per second), so a new rate is joined without a jump at the start or at the end */
    if(lo<1){const x=Math.max(0,lo),v0=FL.vs;FL.vs=vsT*x*x*(3-2*x);FL.vsR=(FL.vs-v0)/Math.max(dt,1e-3)}
    /* climb and descent modes (OP DES, DES, EXP DES, OP CLB, CLB, EXP CLB) start and change their rate gently, about 0.07 g (250 ft/min per
       second, 150 ft/min per second per second); the captures (ALT*, G/S*), V/S and FPA keep the quicker rate */
    else{const soft=['OP DES','DES','EXP DES','OP CLB','CLB','EXP CLB'].includes(FL.ver),rm=soft?250:700,jm=soft?150:500;
      const rW=Math.max(-rm,Math.min(rm,(vsT-FL.vs)*0.8));FL.vsR=(FL.vsR||0)+Math.max(-jm*dt,Math.min(jm*dt,rW-(FL.vsR||0)));FL.vs+=FL.vsR*dt}
    FL.vsCmd=vsT;
    FL.alt+=FL.vs/60*dt}
  else if(FL.ground)FL.alt=gnd;
  FL.tas=tasOf(FL.ias,FL.alt);FL.gs=FL.ground?FL.ias:FL.tas;FL.mach=FL.tas/sos(FL.alt);
  const dh=((trkT-FL.trkT+540)%360)-180,selTurn=!FL.ground&&FL.stage==='AIR'&&(FL.lat==='HDG'||FL.lat==='TRK');
  /* heading (or track) selected: the aircraft rolls at 3 degrees per second to 27 degrees of bank and the turn rate follows the bank
     (g tan(bank) / TAS), so the turn starts slowly; the roll-out starts early enough to level the wings on the selected heading */
  let rate;if(selTurn){const tas=Math.max(80,FL.tas)*0.5144,rOf=b=>9.81*Math.tan(Math.abs(b)*D2R)/tas/D2R,lead=rOf(FL.roll)*Math.abs(FL.roll)/6;
      const want=Math.sign(dh)*Math.min(27,Math.max(0,Math.abs(dh)-lead)*10);FL.rollCmd=want;FL.roll+=Math.max(-3*dt,Math.min(3*dt,want-FL.roll));
      rate=Math.sign(FL.roll)*rOf(FL.roll);if(Math.abs(dh)<0.3&&Math.abs(FL.roll)<0.5){rate=dh/Math.max(dt,0.1);FL.roll=0}}
    else{const loc=['LOC*','LOC','LAND'].includes(FL.lat),rMax=loc?9.81*Math.tan(25*D2R)/(Math.max(80,FL.tas)*0.5144)/D2R:3;rate=Math.max(-rMax,Math.min(rMax,dh*(FL.lat==='LOC*'?1.2:0.6)))}   /* localizer capture and tracking: 25° of bank at the TAS (2.5°/s at 200 kt), the bank the capture arc is built for */
  FL.trkT=(FL.trkT+rate*dt+360)%360;
  /* wind of the OFP: the guidance flies ground tracks, so the heading carries the drift and the ground speed the head or tail wind */
  FL.wind=FL.ground?{dir:0,spd:0}:windAt(FL.pos,FL.alt,FL.alt-groundElev());{const c=crabOf(FL.trkT,FL.tas,FL.wind);FL.hdgT=c.hdg;if(!FL.ground)FL.gs=c.gs}
  if(!selTurn){const bank=FL.ground?0:Math.max(-30,Math.min(30,Math.atan(rate*D2R*FL.tas*0.5144/9.81)/D2R));FL.rollCmd=bank;FL.roll+=Math.max(-5*dt,Math.min(5*dt,bank-FL.roll))}
  FL.pos=dst(FL.pos,FL.trkT,FL.gs*KT2NMS*dt);
  if(FL.stage==='AIR'){const fpa=Math.atan2(FL.vs,Math.max(60,FL.gs)*101.27)/D2R,aoa=FL.conf==='0'?2.5:FL.conf==='FULL'?4:3.5;
    /* flare: from the flare engagement (40 ft) the pitch eases up to 6 degrees along an S curve in height (slow start, faster in the middle,
       slow end), reached at 5 ft and held to the touchdown, never faster than 1.5 degrees per second */
    const ra=agl();if(FL.ver==='FLARE'){if(FL.p10==null){FL.p10=FL.pitch;FL.raF=Math.max(ra,10)}
      const x=Math.min(1,Math.max(0,(FL.raF-ra)/Math.max(1,FL.raF-5))),tgt=FL.p10+(6-FL.p10)*x*x*(3-2*x);FL.pitch+=Math.max(-1.5*dt,Math.min(1.5*dt,tgt-FL.pitch))}
    else{if(FL.ver!=='FLARE')FL.p10=null;const pr=FL.ver==='SRS'&&S.phase!=='GA'?3:2;   /* rotation: 3 degrees per second, 0 to 15 degrees in 5 s */
    FL.pitch+=Math.max(-2*dt,Math.min(pr*dt,(FL.ver==='SRS'?15:fpa+aoa)-FL.pitch))}
    /* flight director pitch command: the pitch of the vertical speed asked for (not the one reached yet), so the bar leads and the
       aircraft pitch follows it and meets it */
    {const fpaC=Math.atan2(FL.vsCmd??FL.vs,Math.max(60,FL.gs)*101.27)/D2R;FL.pitchCmd=FL.ver==='SRS'?15:FL.ver==='FLARE'?6:fpaC+aoa}}
  else{FL.pitchCmd=null;FL.rollCmd=FL.ground?0:FL.rollCmd}
  /* fuel burnt = the fuel flow of the running engines on the E/WD (ecam.js engTarget), calibrated on the OFP envelope (perf.js) */
  const ff=(typeof engTarget==='function'?engTarget().ff*(FL.eoEng?1:2)/1000:2.4);
  FL.fob=Math.max(0,FL.fob-ff*dt/3600);FL.t+=dt;
  /* speed trend (kt/s), smoothed, for the PFD trend arrow */
  const aNow=(FL.ias-ias0)/(dt||1);FL.acc=(FL.acc??0)+(aNow-(FL.acc??0))*Math.min(1,dt*1.2)}

/* ---------- loop ---------- */
function flightTick(dtReal){
  if(!FL.active)return;
  let dt=dtReal*FL.rate;
  let before=dt>0?cockpitAudio.readFlight():null;
  while(dt>0){
    const h=Math.min(0.5,dt);
    step(h);
    const after=cockpitAudio.readFlight();
    cockpitAudio.sample(before,after);
    before=after;
    dt-=h;
    if(!FL.running)break;
  }
  cockpitAudio.flush();
  setFma();refreshAll()
}
function refreshAll(){if(typeof render==='function')render();if(window.drawPFD2D)drawPFD2D();if(window.drawFcu)drawFcu();if(window.drawEcam)drawEcam();flightUI()}
let _lastFrame=null,_acc=0;
/* the flight advances on the animation frames of the page and of every pop-out window (flightPump), so it keeps running when the page
   itself is covered or minimised and only a pop-out window is in view; the time comes from one clock, so several callers do not add up */
function flightPump(){const ts=performance.now();if(FL.active&&FL.running){if(_lastFrame!=null){const d=Math.min(0.25,(ts-_lastFrame)/1000);_acc+=d;if(_acc>=0.1){flightTick(_acc);_acc=0}}}_lastFrame=ts}
function frame(){flightPump();requestAnimationFrame(frame)}
requestAnimationFrame(frame);
function flightSkip(cond){if(!FL.active)return;cockpitAudio.cancelFlight();let n=0;while(!cond()&&FL.stage!=='STOP'&&n<40000){step(0.5);if(n%20===0)setFma();n++}setFma();refreshAll()}

/* ---------- UTC in flight ---------- */
function utcStr(ms){const d=new Date(ms);return String(d.getUTCHours()).padStart(2,'0')+String(d.getUTCMinutes()).padStart(2,'0')}

/* ---------- control bar ---------- */
function flightUI(){const host=$('#flight');if(!host)return;const miss=FL.active?[]:flightReady();
  const st=$('#flState'),rd=$('#flReady');
  if(st)st.innerHTML=FL.active&&FL.stage==='LINEUP'?`<b>LINED UP</b><span>LEVERS: thrust levers 50% N1, then FLX/MCT or TOGA</span>`:FL.active?`<b>${S.phase}</b><span>${Math.max(0,FL.path.sThr-FL.s).toFixed(0)} NM to go</span><span>${Math.floor(FL.t/60)} min</span><span>${FL.conf==='0'?'CLEAN':'CONF '+FL.conf}${FL.gear?' · GEAR DOWN':''}</span>`:`<b>READY?</b><span>${miss.length?'Complete first:':'All set. Press START.'}</span>`;
  if(rd){rd.innerHTML=miss.map(m=>`<li>${m}</li>`).join('');rd.hidden=!miss.length||FL.active}
  const b=k=>host.querySelector(`[data-fl="${k}"]`);
  b('start').hidden=FL.active;b('start').disabled=!!miss.length;b('pause').hidden=!FL.active||FL.stage==='STOP';b('pause').textContent=FL.running?'PAUSE':'RESUME';
  b('reset').hidden=!FL.active;host.querySelectorAll('[data-fl^="rate"]').forEach(x=>x.setAttribute('aria-pressed',String(+x.dataset.fl.slice(5)===FL.rate)));
  ['td','appr'].forEach(k=>b(k).disabled=!FL.active||FL.stage==='STOP');
  {const x=b('ga');if(x)x.disabled=!FL.active||FL.ground||!['APPR','DES'].includes(S.phase)}
  ['eng:1','eng:2'].forEach(k=>{const x=b(k);if(x){x.disabled=!FL.active||FL.ground;x.setAttribute('aria-pressed',String(FL.eoEng===+k.slice(4)))}})}
function flightBtn(k){
  if(k==='start'){const m=flightStart();if(m.length)S.msg='F-PLN/PERF INCOMPLETE'}
  else if(k==='pause'){FL.running=!FL.running;if(!FL.running)cockpitAudio.cancelFlight()}
  else if(k==='reset')flightReset();
  else if(k.startsWith('rate'))FL.rate=+k.slice(5);
  else if(k==='ga')lever('thr','TOGA');
  else if(k.startsWith('pm:'))PM_AUTO=k==='pm:on';
  else if(k.startsWith('eng:')&&FL.active&&!FL.ground){
    const n=+k.slice(4);
    FL.eoEng=FL.eoEng===n?null:n;
    S.eo=!!FL.eoEng;
    if(typeof masterCaut==='function')masterCaut(S.eo);else if(S.eo)cockpitAudio.play('warning');   /* ENG FAIL: level 2, MASTER CAUT and single chime */
  }
  else if(k==='td')flightSkip(()=>FL.s>=FL.td-5||FL.tdReached);
  else if(k==='appr')flightSkip(()=>FL.path.sThr-FL.s<=30);
  refreshAll()}
{const host=$('#flight');if(host)host.querySelectorAll('[data-fl]').forEach(b=>b.addEventListener('click',()=>{const k=b.dataset.fl;
  if(k==='reset'&&typeof askConfirm==='function')askConfirm('Reset the flight?','The flight in progress will be stopped. The MCDU set-up is kept.','RESET FLIGHT',()=>flightBtn(k));
  else if(k==='setup:load'&&FL.active&&typeof askConfirm==='function')askConfirm('Load the saved set-up?','The flight in progress will be stopped and replaced by the saved set-up.','LOAD SET-UP',()=>flightBtn(k));
  else flightBtn(k)}))}
window.__FL=FL;window.__flight=flightBtn;window.__flSkip=flightSkip;
