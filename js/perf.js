'use strict';
/* ================= performance model =================
   A generic, simplified A320-class model so that INIT B, PERF TAKE OFF and the F-PLN
   show plausible numbers. It is NOT the FMGS performance database and NOT a
   performance tool: never use its figures for real flight planning. */
/* Fuel consumption envelope: the average of 15 flyadeal OFPs (A320neo, CI15/20, Nov-Dec 2026; FAD122, FAD13, FAD139, FAD14, FAD225,
   FAD226, FAD309, FAD310, FAD341, FAD342, FAD385, FAD386, FAD400, FAD429, FAD430), fitted with tools/ofp/fuelenv.py:
   - climb, brake release to TOC (taxi fuel removed), 15 flights, FL170 to FL380, TOM 55 to 71 t (FAD13 and FAD14 from the climb
     line of their OFP, the other 13 from the PDFs)
   - cruise, TOC to TOD, 13 flights: about 2.16 t/h at FL350 and 65 t, rising with the weight (exponent 0.6)
   - descent, TOD to touchdown, straight-in arrivals only (the Riyadh arrivals add level legs at FL130 to FL50): about 230 kg, 18 min
   - level flight below FL170 (the level legs of the arrivals): about 2.65 t/h
   - holding: the final reserve of 11 OFPs, 1750 kg/h (about 60 t) */
const PM={
  climb(fl,gw){const w=(gw||65)/65;return{d:(-0.00526*fl+0.0010363*fl*fl)*Math.pow(w,1.3),t:(0.00331*fl+0.0001733*fl*fl)*Math.pow(w,0.1),
    f:(3.0948*fl+0.0032973*fl*fl)/1000*Math.pow(w,0.7)}},             /* NM, min, t (weight included) */
  desc(fl){return{d:20+0.21*fl,t:7+0.033*fl,f:0.10+0.0004*fl}},        /* TOD to touchdown, approach included */
  tas(fl,ci){return(fl>=290?447:250+fl*0.58)+(ci||0)*0.2},
  ff(fl,ci){const z=f=>(1704.1+5.090*f-0.010825*f*f)/1000;             /* level flight, t/h at 65 t */
    return(fl>=170?z(fl):2.65+(z(170)-2.65)*Math.max(0,fl-50)/120)*(1+((ci??15)-15)*0.0008)},
  wf(gw){return Math.pow(gw/65,0.6)},
  hold(gw){return 1.75*Math.pow(gw/60,0.6)},                            /* t/h */
  clbFF(alt,gw){return Math.max(1100,3120-496*alt/1e4)*Math.pow(gw/65,0.7)}};   /* climb thrust, kg/h per engine */

/* Flight profile over a distance: returns time (min) and fuel (t), plus a time(d) function. */
function profile(D,fl,ci,gw,wind){const c=PM.climb(fl,gw),d=PM.desc(fl),w=PM.wf(gw),wi=wind||0;
  let k=1;if(c.d+d.d>D)k=D/(c.d+d.d);
  const cd=c.d*k,dd=d.d*k,crz=Math.max(0,D-cd-dd);
  const vc=cd/(c.t*k)*60+wi/2,vd=dd/(d.t*k)*60+wi/2,gs=PM.tas(fl,ci)+wi;
  const tc=cd/vc*60,td=dd/vd*60,tz=crz/gs*60;
  const fuel=c.f*k+d.f*k+PM.ff(fl,ci)*w*tz/60;
  const at=x=>x<=cd?x/vc*60:x<=cd+crz?tc+(x-cd)/gs*60:tc+tz+Math.min(x-cd-crz,dd)/vd*60;
  /* fuel burnt up to a distance from the origin: climb, cruise and descent blocks (the descent includes the approach, as on the OFP) */
  const fc=c.f*k,fz=PM.ff(fl,ci)*w*tz/60,fd=d.f*k;
  const burn=x=>x<=cd?fc*(cd?Math.max(0,x)/cd:1):x<=cd+crz?fc+fz*(crz?(x-cd)/crz:1):fc+fz+fd*Math.min(1,dd?(x-cd-crz)/dd:1);
  return{time:tc+tz+td+2,fuel,at,burn}}
/* EFOB at a distance c from the origin. In flight: the fuel on board less the burn predicted from the present position to that point. */
function efobAt(pr,c){c=Math.min(c,pr.D);
  if(typeof flying==='function'&&flying()&&FL.path){const gone=Math.max(0,pr.D-Math.max(0,FL.path.sThr-FL.s));return FL.fob-Math.max(0,pr.trip.burn(c)-pr.trip.burn(Math.min(gone,c)))}
  return S.fuel.block-pr.taxi-pr.trip.burn(c)}

/* Cumulative distance from the origin for every leg (discontinuities bridged direct). */
function cumDist(p){let prev=null,acc=0;return p.legs.map(l=>{
  const pos=legPos(l);if(l.k==='orig'){prev=pos;return 0}
  if(l.k==='disc'||l.seg==='map')return null;
  if(l.k==='proc'){acc+=l.dist||0;return null}
  if(!pos)return null;
  acc+=l.dist!=null?l.dist:(prev?gc(prev,pos):0);prev=pos;return acc})}

/* Full fuel prediction for INIT B and the F-PLN. Needs FROM/TO, CRZ FL, ZFW and BLOCK. */
function predict(){const p=S.active,i=I(),f=S.fuel;
  if(!p||!i.crz||f.zfw==null||f.block==null)return null;
  const di=idxK(p,'dest'),cum=cumDist(p),D=cum[di];if(!D)return null;
  const taxi=f.taxi??0.2,tow=f.zfw+f.block-taxi,wind=f.wind||0;
  let trip=profile(D,i.crz,i.ci,tow,wind);trip=profile(D,i.crz,i.ci,tow-trip.fuel/2,wind);
  const lw=tow-trip.fuel;
  const pct=f.rsvPct??5,rsv=f.rsv??trip.fuel*pct/100;
  let altn={fuel:0,time:0};const dest=legPos(p.legs[di]);
  if(i.altn&&DB.apt[i.altn]){const R=typeof altRte==='function'?altRte():{wpts:[]},pts=[dest,...R.wpts.map(id=>DB.wpt[id]).filter(Boolean),DB.apt[i.altn].pos];
    const Da=(pts.length>2?pts.slice(1).reduce((n,q,k)=>n+gc(pts[k],q),0):gc(dest,DB.apt[i.altn].pos)*1.05)+15;   /* along the ALTN F-PLN when it has waypoints */
    const fl=Math.max(100,Math.min(310,Math.round(Da*0.85/10)*10));altn=profile(Da,fl,0,lw,0)}
  const altnF=f.altn??altn.fuel;
  const hff=PM.hold(lw-altnF);
  const finT=f.finalTime??30,finF=f.final??hff*finT/60;
  const extra=f.block-taxi-trip.fuel-rsv-altnF-finF;
  return{D,cum,taxi,tow,lw,trip,rsv,pct,altn:{fuel:altnF,time:altn.time},final:{fuel:finF,time:f.final!=null?f.final/hff*60:finT},
    extra:{fuel:extra,time:extra/PM.hold(lw)*60},minFob:f.minFob??(altnF+finF)}}

/* Characteristic speeds from the takeoff weight (rule-of-thumb approximations). */
/* F and S speeds: FlyByWire NXSpeeds tables (gross weight in t, 5 t steps from 40 to 80 t; GPL-3.0), used in every phase until
   performance data is available; green dot 2 x weight + 85 (FBW _computeGD) */
const FBW_F=[()=>131,()=>131,()=>131,m=>131+1.2*(m-50),m=>137+1.4*(m-55),m=>144+(m-60),m=>149+1.2*(m-65),m=>155+(m-70),m=>160+1.2*(m-75),()=>166];
const FBW_S=[()=>152,m=>152+1.8*(m-40),m=>161+1.6*(m-45),m=>169+1.8*(m-50),m=>178+1.6*(m-55),m=>186+1.4*(m-60),m=>193+1.4*(m-65),m=>200+1.4*(m-70),m=>207+1.4*(m-75),()=>214];
const fbwMassIdx=m=>Math.max(0,Math.min(9,Math.ceil((Math.min(80,m)-40)/5)));
function charSpeeds(tow){const i=fbwMassIdx(tow);return{F:Math.round(FBW_F[i](tow)),S:Math.round(FBW_S[i](tow)),O:Math.round(2*tow+85)}}
