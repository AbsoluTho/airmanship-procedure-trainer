'use strict';
/* ================= VNAV: altitude and speed constraints =================
   Managed climb (CLB) levels off at an AT or AT-OR-BELOW constraint (ALT CST* / ALT CST)
   until the waypoint is sequenced, then climbs again. Managed descent (DES) follows a
   3° path built backwards from the runway that meets every arrival constraint and does not
   go below an AT or AT-OR-ABOVE constraint before its waypoint. Speed constraints cap the
   managed speed: in climb up to the waypoint, in descent from the waypoint on (with the
   deceleration started before it). OP CLB, OP DES, V/S and FPA ignore all constraints.
   Simplified for procedure training; not the FMGS vertical guidance. */

/* the lateral path used for distances: the flight path in the air, a cached one on the ground */
let _vnPath={sig:null,P:null};
function vnPath(){if(flying()&&FL.path)return FL.path;const sig=planSig();if(_vnPath.sig!==sig){_vnPath={sig,P:buildPath()}}return _vnPath.P}

/* constrained legs with their along-path position s and distance to the threshold dc */
function cstrList(P){P=P||vnPath();const p=S.active;if(!p||!P)return[];const out=[],seen=new Set();
  for(const pt of P.pts){if(pt.ix==null||seen.has(pt.ix))continue;seen.add(pt.ix);const l=p.legs[pt.ix];if(!l||(!l.alt&&!l.spd)||l.k==='orig'||l.k==='dest')continue;
    const ph=l.seg==='dep'?'clb':legSeg(l)==='des'?'des':pt.s>P.sThr/2?'des':'clb';   /* en-route: by position along the route */
    out.push({ix:pt.ix,id:l.id,s:pt.s,dc:P.sThr-pt.s,alt:l.alt||null,spd:l.spd||null,ph})}
  return out}

/* managed descent path (ft) as a function of the distance to the threshold (NM), built backwards from the runway:
   - FAF to the threshold: the final approach angle (3.00° unless the approach gives gpa: 2.50° on Tabuk ILS 24), exactly, from the
     chart's TCH over the threshold (tch, 50 ft by default). The FAF is
     the last approach fix at least 1000 ft above the TDZE (RAGMI on Tabuk VOR 13, not the MAP MA13; SOBOX on ILS 24);
   - FAF to the IF (the first fix of the approach): 3°;
   - IF to the IAF (the first fix of the approach transition): 2°;
   - 3° up to the DES SPD LIM altitude (destination VERT REV, 250/10000 by default);
   - 1° over the distance needed to slow from the descent speed to the limit speed (8 kt per NM);
   - the idle descent gradient for the weight up to the cruise level (T/D). Altitude constraints then reshape it (profileAlt). */
const FT_NM=6076.12/1;
function finalFix(){const p=S.active;if(!p||!p.appr)return null;const tdze=destRwy().tdze,di=idxK(p,'dest');
  for(let i=di-1;i>0;i--){const l=p.legs[i];if(l.k==='wpt'&&l.alt&&l.seg==='arr'&&l.via===p.appr&&l.alt.v>=tdze+1000)return{ix:i,alt:l.alt.v}}return null}
let _prof={k:null};
function profGeo(){const p=S.active,P=vnPath(),k=planSig()+'|'+(P?P.sThr.toFixed(2):'')+'|'+JSON.stringify(spdLim('des'))+'|'+(S.fuel&&S.fuel.zfw)+'|'+I().ci+'|'+(typeof decelNm==='function'?Math.round(decelNm()*2):0)+'|'+Math.round(flying()?gwNowF():0)+'|'+(flying()&&S.phase==='DES'?(FL.spdLimOn?FL.decVd:Math.round(FL.ias/2)):0);
  if(_prof.k===k)return _prof;const tdze=destRwy().tdze,ap=p&&p.appr&&(APPRS[destId()]||{})[p.appr],gpa=ap&&ap.gpa||3,fs=Math.tan(gpa*D2R)*FT_NM,
    ff=finalFix();let dF=null;
  if(ff&&P){const pt=P.pts.find(q=>q.ix===ff.ix);if(pt)dF=P.sThr-pt.s}
  if(dF==null)dF=Math.max(1,(faf()-tdze-(ap&&ap.tch||50))/fs);
  /* the final angle goes on above the FAF up to the last AT altitude before it (the glide path or final intercept altitude: 5000 ft at
     CI24 on Tabuk ILS 24, 7.5 NM out), so the path meets that level where the intercept is, not with a step at the fix */
  if(ff&&P){const cs=cstrList(P).filter(c=>c.ix<ff.ix&&c.alt&&c.alt.t==='@'&&p.legs[c.ix]&&p.legs[c.ix].seg==='arr');const c=cs[cs.length-1];
    if(c){const di=(c.alt.v-tdze-(ap&&ap.tch||50))/fs;if(di>dF&&di<=c.dc+0.01)dF=di}}
  /* the slowdown to the limit speed starts from the speed actually flown in the descent (it floats in the speed range), so the path's
     deceleration segment is as long as the slowdown will be */
  const lim=spdLim('des'),vd0=typeof mgd!=='undefined'&&mgd.des?mgd.des():290,vd=flying()&&S.phase==='DES'?(FL.spdLimOn?(FL.decVd??vd0):(FL.decVd=Math.max(vd0,Math.round(FL.ias/2)*2))):vd0,L1=Math.max(0,(vd-lim.spd)/8),
    f3=Math.tan(3*D2R)*FT_NM,f2=Math.tan(2*D2R)*FT_NM,f1=Math.tan(1*D2R)*FT_NM;
  /* IF: the first fix of the approach itself (CF15G on Gassim ILS 15); IAF: the first fix of the approach transition (GOKDU) */
  const dOf=ix=>{if(ix<0||!P)return null;const pt=P.pts.find(q=>q.ix===ix);return pt?P.sThr-pt.s:null};
  let dIF=null,dIAF=null;if(p&&p.appr){const di=idxK(p,'dest');
    const iIF=p.legs.findIndex((l,i)=>i<di&&l.seg==='arr'&&l.via===p.appr&&l.k==='wpt'),iIAF=p.legs.findIndex((l,i)=>i<di&&l.seg==='arr'&&l.k==='wpt');
    dIF=dOf(iIF);dIAF=dOf(iIAF);if(dIF!=null&&dIF<=dF+0.05)dIF=null;if(dIAF!=null&&dIAF<=(dIF??dF)+0.05)dIAF=null}
  /* break points [distance, altitude] going out from the threshold; beyond the last one the path rises at 3° */
  const tch=ap&&ap.tch||50,B=[[0,tdze+tch]];let d=dF,a=tdze+tch+fs*dF;B.push([d,a]);
  if(dIF!=null){a+=f3*(dIF-d);d=dIF;B.push([d,a])}                                  /* FAF to the IF: 3° */
  if(dIAF!=null&&a<lim.alt){const e=Math.min(dIAF,d+(lim.alt-a)/f2);a+=f2*(e-d);d=e;B.push([d,a])}   /* IF to the IAF: 2° */
  if(a<lim.alt){d+=(lim.alt-a)/f3;a=lim.alt;B.push([d,a])}                           /* 3° up to the speed limit altitude */
  /* while slowing to the limit speed: the gradient that gives 8 kt per NM at idle (the same model the guidance flies), about 1°
     (0.7° to 1.2° with the weight and the true airspeed there) */
  const gw=flying()?gwNowF():((S.fuel&&S.fuel.zfw)||60)+2.5,gi=Math.tan(3*Math.pow(64/Math.max(40,gw),0.3)*D2R)*FT_NM,gwW=gw>30?gw:64,
    g8=Math.min(Math.tan(1.2*D2R)*FT_NM,Math.max(Math.tan(0.7*D2R)*FT_NM,gi*Math.pow(64/Math.max(40,gwW),0.15)-8*vd*(1+lim.alt/50000)/(3600*0.00314)));
  const dLim=d;if(L1>0){d+=L1;a+=g8*L1;B.push([d,a])}const dDec=L1>0?d:null;
  /* above it, up to the T/D: the idle descent gradient at the descent speed, which depends on the weight (3.0° at 64 t, steeper lighter,
     shallower heavier: 3.1° at 55 t, 2.9° at 75 t) */
  _prof={k,B,dF,fs,gi,dLim,dDec};return _prof}
function idleGrad(){return profGeo().gi||318}
function baseProfile(dtg){const G=profGeo(),B=G.B;if(dtg<=0)return B[0][1];
  for(let i=1;i<B.length;i++)if(dtg<=B[i][0]){const[d0,a0]=B[i-1],[d1,a1]=B[i];return a0+(a1-a0)*(dtg-d0)/Math.max(1e-6,d1-d0)}
  const[dl,al]=B[B.length-1];return al+(G.gi||318)*(dtg-dl)}
function profileAlt(dtg){let a=baseProfile(dtg);const cs=cstrList().filter(c=>c.ph==='des'&&c.alt),dF=profGeo().dF;
  if(dtg<=dF+0.01)return a;   /* FAF to the runway: the final approach angle exactly */
  for(const c of cs)if(c.alt.t==='-'||c.alt.t==='@')a=Math.min(a,c.alt.v+318*Math.max(0,dtg-c.dc));   /* reach it at the waypoint on a 3° path */
  for(const c of cs)if((c.alt.t==='+'||c.alt.t==='@')&&dtg>=c.dc-0.01)a=Math.max(a,c.alt.v);           /* not below it before the waypoint */
  return a}
/* T/D: where the constrained descent path meets the cruise level */
let _td={k:null,v:0};
function tdDist(){const crz=I().crz*100,P=vnPath(),k=planSig()+'|'+crz+'|'+JSON.stringify(S.active.legs.map(l=>[l.alt,l.spd]))+'|'+(P?P.sThr.toFixed(2):'');
  if(_td.k===k)return _td.v;let d=0;const max=P?P.sThr:400;
  while(d<max&&profileAlt(d)<crz)d+=1;let lo=Math.max(0,d-1),hi=d;for(let n=0;n<12;n++){const m=(lo+hi)/2;if(profileAlt(m)<crz)lo=m;else hi=m}
  _td={k,v:hi};return hi}

/* constraints acting on the guidance now */
function cstrNow(){const r={clb:null,clbIx:null,des:null,desIx:null,spd:null};if(!flying()||!FL.path)return r;const A=FCU.alt;
  for(const c of cstrList(FL.path)){if(c.ix<=FL.fromIx&&!(c.ph==='des'&&c.spd))continue;
    const ahead=c.ix>FL.fromIx;
    if(ahead&&c.alt&&c.ph==='clb'&&(c.alt.t==='-'||c.alt.t==='@')&&c.alt.v<A-50&&(r.clb==null||c.alt.v<=r.clb)){r.clb=c.alt.v;r.clbIx=c.ix}
    if(ahead&&c.alt&&c.ph==='des'&&(c.alt.t==='+'||c.alt.t==='@')&&c.alt.v>A+50&&(r.des==null||c.alt.v>=r.des)){r.des=c.alt.v;r.desIx=c.ix}
    if(c.spd){if(c.ph==='clb'&&ahead&&['CLB','TAKEOFF'].includes(S.phase))r.spd=Math.min(r.spd??999,c.spd);
      /* descent speed constraint: the deceleration starts where the speed is reached at the waypoint (lead from the speed the aircraft
         would otherwise fly, not the present speed, which falls as it slows down) and, once started, it is kept: no toggling */
      /* planned on the deceleration segment of the descent path (about 1000 ft/min at idle), not the present rate of descent; a constraint
         passed before the descent began (in cruise) does not apply */
      /* a speed constraint below the manoeuvring speed of the configuration (green dot clean, S, F, VAPP) is flown at that speed until
         the aircraft is configured (a 132 kt constraint at the FAF: green dot clean, S, F, then 132): the lead is worked out from it too */
      if(c.ph==='des'&&['DES','APPR'].includes(S.phase)&&!(!ahead&&FL.desS!=null&&c.s<FL.desS-0.5)){const togo=c.s-FL.s,L=FL.spdCstOn||(FL.spdCstOn={}),key=c.ix+':'+c.spd,vRef=Math.max(FL.ias,FL.spdU||0);
        const vMan=typeof apprCfgSpd==='function'?apprCfgSpd(cfgSpeeds(),S.p2):0,vEff=Math.max(c.spd,vMan);
        const lead=Math.max(0,vRef-vEff)/Math.max(2.5,idleDecel(-1000,FL.gs))+1;
        if(!ahead||L[key]||togo<=lead){L[key]=true;r.spd=Math.min(r.spd??999,c.spd);if(!ahead&&(FL.spdKeepIx==null||c.ix>=FL.spdKeepIx)){FL.spdKeep=c.spd;FL.spdKeepIx=c.ix}}}}}
  /* the last descent speed constraint passed stays the maximum speed until the next one is passed, even if its waypoint later leaves the
     flight plan (DIR TO, a new approach, the secondary activated); cleared in a go-around or a climb */
  if(['DES','APPR'].includes(S.phase)){if(FL.spdKeep!=null)r.spd=Math.min(r.spd??999,FL.spdKeep)}else{FL.spdKeep=null;FL.spdKeepIx=null}
  return r}

/* ---------- vertical prediction along the path (altitude at each constrained waypoint) ---------- */
const MANAGED_V=['SRS','CLB','ALT CST*','ALT CST','DES','ALT CRZ'];
function vPredict(){try{const p=S.active;if(!p||!p.appr||!I().crz)return null;const P=vnPath();if(!P)return null;
  const crz=I().crz*100,cs=cstrList(P),td=flying()?FL.td:P.sThr-tdDist();
  let s=flying()?FL.s:0,alt=flying()?FL.alt:elevO();
  const ver=flying()?FL.ver:'CLB',mgdV=!flying()||MANAGED_V.includes(ver)||(ver==='ALT'&&FL.verArm.includes('DES'));
  const ceil0=flying()?(['CLB','SRS','ALT CST*','ALT CST','OP CLB','EXP CLB','ALT*'].includes(ver)?FCU.alt:Math.max(alt,ver==='V/S'&&FCU.vsVal>0?FCU.alt:alt)):crz;
  const wp={},lv=[],all={},seen=new Set(),pts=[];let held=null;
  for(const q of P.pts)if(q.ix!=null&&!seen.has(q.ix)){seen.add(q.ix);if(q.s>=s-0.01)pts.push({ix:q.ix,s:q.s})}
  /* predicted speed at a point (F-PLN SPD column, FlyByWire predictions): the managed speed of the phase, as a Mach above the crossover */
  const lim=spdLim('clb'),dl=spdLim('des'),dD=typeof decelNm==='function'?decelNm():13,ff=typeof finalFix==='function'?finalFix():null;
  const mach=(v,m,a)=>tasOf(v,a)/sos(a)>m?{m}:{v};
  const spdAt=(s_,a,dtg)=>{if(s_<td){if(a<lim.alt-50)return{v:Math.min(lim.spd,mgd.clb())};if(a>=crz-50)return{m:mgd.crzM()};return mach(mgd.clb(),mgd.crzM(),a)}
    if(dtg<dD){const w=gwNowF?(flying()?gwNowF():((S.fuel&&S.fuel.zfw)||60)+2.5):60,cs=charSpeeds(w),va=vappNow(cfgSpeeds(),S.p2);
      const fd=ff&&P.pts.find(q=>q.ix===ff.ix);return{v:fd&&dtg<=P.sThr-fd.s+0.05?va:cs.O}}
    if(a<dl.alt+50)return{v:dl.spd};return mach(mgd.des(),mgd.desM(),a)};
  for(let n=0;n<4000&&s<P.sThr;n++){const ds=0.5,dtg=P.sThr-s;
    if(s<td){let ceil=Math.min(ceil0,crz);
      if(mgdV)for(const c of cs)if(c.s>s&&c.ph==='clb'&&c.alt&&(c.alt.t==='-'||c.alt.t==='@')&&c.alt.v<ceil)ceil=c.alt.v;
      if(held!=null&&ceil>held+1&&alt>=held-20){lv.push({k:'sc',s,alt:held});held=null}
      if(alt<ceil-20){const vs=alt<10000?2800:alt<25000?2000:1300,gs=tasOf(alt<10000?250:mgd.clb(),alt);const na=Math.min(ceil,alt+vs*60/gs*ds);
        if(na>=ceil-1&&ceil<Math.min(ceil0,crz)-1&&held!==ceil){lv.push({k:'up',s:s+ds,alt:ceil});held=ceil}alt=na}}
    else{const pa=profileAlt(dtg);alt=Math.max(pa,alt-3000*60/tasOf(mgd.des(),alt)*ds);if(!mgdV)alt=Math.max(alt,0)}
    s+=ds;for(const c of cs)if(c.alt&&wp[c.ix]==null&&c.s<=s)wp[c.ix]=alt;
    for(const q of pts)if(all[q.ix]==null&&q.s<=s)all[q.ix]={alt,...spdAt(q.s,alt,P.sThr-q.s)}}
  const out={};for(const c of cs){if(!c.alt)continue;const a=wp[c.ix]??alt,v=c.alt.v;
    const met=c.alt.t==='+'?a>=v-60:c.alt.t==='-'?a<=v+60:Math.abs(a-v)<=150;out[c.ix]={alt:a,met}}
  return{wp:out,lv,mgd:mgdV,all}}catch(e){return null}}
let _vp={t:-1,k:null,v:null};
function vPred(){const k=planSig()+(flying()?Math.floor(FL.t/4):'g')+FCU.alt+(flying()?FL.ver:'');if(_vp.k!==k){_vp={k,v:vPredict()}}return _vp.v}
window.__vnav={cstrList,cstrNow,vPredict,profileAlt,tdDist,profGeo};
