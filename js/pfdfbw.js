'use strict';
/* ================= PFD: FlyByWire A32NX port =================
   Geometry, colours, stroke widths and logic from the FlyByWire A32NX PFD (fbw-a32nx/src/systems/instruments/src/PFD, GPL-3.0):
   the SVG paths are used as they are (Path2D) in the FlyByWire drawing space, a 158.75 x 158.75 square (mm, 1 unit = 1 mm).
   pfd.js maps that square onto its canvas and draws the parts not yet ported in its own space (FlyByWire units x 3.729 + (41, 39)). */
const FBW={
  /* colours: MsfsAvionicsCommon/definitions.scss (the background is the app's PFD background) */
  c:{w:'#ffffff',a:'#e68000',c:'#00ffff',g:'#00ff00',m:'#ff94ff',r:'#ff0000',y:'#ffff00',grey:'#787878',sky:'#0698ff',earth:'#9c480c',out:'#040404'},
  /* stroke widths: PFD/style.scss, in mm (1 mm = 1 unit) */
  sw:{Small:0.10,Normal:0.16,Thick:0.22,Huge:0.32},ow:{Small:0.09,Normal:0.21,Thick:0.29,Huge:0.39},text:0.05,
  /* font sizes (px = units): FontLargest 7, Large 6.5, Medium 6, MediumSmaller 5.4, Small 5, Smallest 4.5, Tiny 4 */
  fs:{Largest:7,Large:6.5,Medium:6,MediumSmaller:5.4,Small:5,Smallest:4.5,Tiny:4},
  K:592/158.75,cache:new Map()};
/* the CSS mm of FlyByWire's stroke widths: 1 mm = 96/25.4 px in an SVG whose user unit is a px, so in user units */
const FBW_MM=96/25.4;
function fbwP(d){let p=FBW.cache.get(d);if(!p){p=new Path2D(d);FBW.cache.set(d,p)}return p}
/* stroke a path: 'Normal' etc. width, colour key; outline first (black, the wider ...Outline class) when ol is set */
function fbwS(g,d,col,w,ol,round){const p=fbwP(d);g.lineCap='round';g.lineJoin=round?'round':'miter';
  if(ol){g.strokeStyle=FBW.c.out;g.lineWidth=FBW.ow[w||'Normal']*FBW_MM;g.stroke(p)}
  g.strokeStyle=FBW.c[col]||col;g.lineWidth=FBW.sw[w||'Normal']*FBW_MM;g.stroke(p)}
function fbwF(g,d,col,rule){g.fillStyle=FBW.c[col]||col;g.fill(fbwP(d),rule||'nonzero')}
/* text at an SVG position (baseline), anchor 'start' | 'middle' | 'end', optional black outline (TextOutline) */
function fbwT(g,t,x,y,size,col,anchor,ol){g.font=(FBW.fs[size]||size)+'px Ecam,"Helvetica Neue",Arial,sans-serif';g.textBaseline='alphabetic';
  g.textAlign=anchor==='end'?'right':anchor==='middle'?'center':'left';
  if(ol){g.lineJoin='round';g.strokeStyle=FBW.c.out;g.lineWidth=FBW.text*FBW_MM*4;g.strokeText(t,x,y)}
  g.fillStyle=FBW.c[col]||col;g.fillText(t,x,y)}
/* PFDUtils.tsx */
function fbwHorizonOffset(p){if(p>-5&&p<=20)return p*1.8;if(p>20&&p<=30)return -0.04*p*p+3.4*p-16;if(p>30)return 20+p;if(p<-5&&p>=-15)return 0.04*p*p+2.2*p+1;return p-8}
function fbwRollOffset(r){return Math.abs(r)>60?Math.max(0,41-35.87/Math.sin(Math.abs(r)/180*Math.PI)):0}

/* ---------- attitude: AttitudeIndicatorHorizon.tsx, AttitudeIndicatorFixed.tsx, FlightPathVector.tsx, PFD.tsx Mask1 ----------
   d: {pitch, roll, on, ground, hdg (deg), trk (deg), ra (ft, null when not shown), dh (ft or null), ias, fd:{show, roll, pitch} (bar offsets in
   FlyByWire units), fpv:{fpa, da} or null, hdgBug (deg or null), tailstrike, groundCursor, bg (background colour) } */
const FBW_MASK1='m32.138 101.25c7.4164 13.363 21.492 21.652 36.768 21.652 15.277 0 29.352-8.2886 36.768-21.652v-40.859c-7.4164-13.363-21.492-21.652-36.768-21.652-15.277 0-29.352 8.2886-36.768 21.652zm-32.046 57.498h158.66v-158.75h-158.66z';
/* failure flags (FlyByWire FlashOneHertz): red, flashing at 1 Hz for their first 9 s, then steady */
const FBW_FLAG={};
function fbwFlagOn(k,on){if(!on){delete FBW_FLAG[k];return false}const t=performance.now()/1000;if(FBW_FLAG[k]==null)FBW_FLAG[k]=t;return t-FBW_FLAG[k]>=9||Math.floor((t-FBW_FLAG[k])*2)%2===0}
function fbwAttitude(g,d){
  /* IR attitude not available (AttitudeIndicatorFixed): no sphere or symbols, red ATT */
  if(d.attFail){fbwF(g,FBW_MASK1,'out');if(fbwFlagOn('att',true))fbwT(g,'ATT',75.893127,83.136955,'Largest','r','end');return}fbwFlagOn('att',false);
  const pitch=d.pitch,roll=d.roll,cx=68.814,cy=80.730;
  const yOff=Math.max(Math.min(fbwHorizonOffset(pitch),31.563),-31.563);
  /* --- RollGroup: rotate(-roll 68.814 80.730); drawn only near the attitude window (the mask is drawn unclipped over its edges, so no seam) --- */
  g.save();g.beginPath();g.rect(26,28,86,102);g.clip();g.translate(cx,cy);g.rotate(-roll*Math.PI/180);g.translate(-cx,-cy);
  /* PitchGroup: translate(0, offset) */
  g.save();g.translate(0,fbwHorizonOffset(pitch));
  fbwF(g,'m23.906 80.823v-160h90v160z','sky');fbwF(g,'m113.91 223.82h-90v-143h90z','earth');
  ['m66.406 85.323h5h0','m64.406 89.823h9h0','m66.406 94.073h5h0','m59.406 97.823h19h0','m64.406 103.82h9h0','m59.406 108.82h19h0','m55.906 118.82h26h0',
   'm52.906 138.82h32h0','m47.906 168.82h42h0','m66.406 76.323h5h0','m64.406 71.823h9h0','m66.406 67.323h5h0','m59.406 62.823h19h0','m66.406 58.323h5h0',
   'm64.406 53.823h9h0','m66.406 49.323h5h0','m59.406 44.823h19h0','m66.406 40.573h5h0','m64.406 36.823h9h0','m66.406 33.573h5h0','m55.906 30.823h26h0',
   'm52.906 10.823h32h0','m47.906-19.177h42h0'].forEach(p=>fbwS(g,p,'w'));
  /* pitch protection (normal law): green = at +30 and -15 */
  ['m51.506 31.523h4m-4-1.4h4','m86.306 31.523h-4m4-1.4h-4','m59.946 104.52h4m-4-1.4h4','m77.867 104.52h-4m4-1.4h-4'].forEach(p=>fbwS(g,p,'g'));
  /* excessive pitch chevrons */
  ['m68.906 121.82-8.0829 14h2.8868l5.1962-9 5.1962 9h2.8868z','m57.359 163.82 11.547-20 11.547 20h-4.0414l-7.5056-13-7.5056 13z',
   'm71.906 185.32v3.5h15l-18-18-18 18h15v-3.5h-6.5l9.5-9.5 9.5 9.5z','m60.824 13.823h2.8868l5.1962 9 5.1962-9h2.8868l-8.0829 14z',
   'm61.401-13.177h-4.0414l11.547 20 11.547-20h-4.0414l-7.5056 13z','m68.906-26.177-9.5-9.5h6.5v-3.5h-15l18 18 18-18h-15v3.5h6.5z'].forEach(p=>fbwS(g,p,'r'));
  /* tailstrike pitch limit (below 400 ft RA, 50 kt or more, thrust levers below FLX/MCT) */
  if(d.tailstrike)fbwS(g,'m72.682 50.223h2.9368l-6.7128 8-6.7128-8h2.9368l3.7759 4.5z','a');
  fbwS(g,'m23.906 80.823h90h0','w','Normal',true);
  [['10',55.729935,64.812828],['10',88.618317,64.812714],['20',54.710766,46.931034],['20',89.564583,46.930969],['30',50.867237,32.910896],['30',93.408119,32.910839],
   ['50',48.308414,12.690886],['50',96.054962,12.690853],['80',43.050652,-17.138285],['80',101.48304,-17.138248],['10',55.781109,99.81395],['10',88.669487,99.813919],
   ['20',54.645519,110.8641],['20',89.892426,110.86408],['30',51.001217,120.96314],['30',93.280037,120.96311],['50',48.220913,140.69778],['50',96.090324,140.69786],
   ['80',43.125065,170.80962],['80',101.38947,170.80959]].forEach(([t,x,y])=>fbwT(g,t,x,y,'Small','w','end'));
  g.restore();
  /* the sky box under the roll index */
  {const b='m40.952 49.249v-20.562h55.908v20.562z';g.strokeStyle=FBW.c.out;g.lineWidth=FBW.ow.Normal*FBW_MM;g.stroke(fbwP(b));fbwF(g,b,'sky');fbwS(g,b,'w')}
  /* sideslip: roll index (sky pointer) and slip / beta target; lowered at big bank angles */
  {const vo=fbwRollOffset(roll),ss=Math.max(-15,Math.min(15,d.slip||0));g.save();g.translate(0,vo);
    fbwS(g,'m66.074 43.983 2.8604-4.2333 2.8604 4.2333z',d.betaTarget?'c':'y','Normal',false,true);
    g.translate(ss,0);fbwS(g,'m73.974 47.208-1.4983-2.2175h-7.0828l-1.4983 2.2175z',d.betaTarget?'c':'y','Normal',false,true);g.restore()}
  /* rising ground: the earth rectangle rises from the bottom from 0.1 deg of pitch per ft of RA */
  {const tp=d.ra==null?200:0.1*d.ra,to=Math.max(Math.min(fbwHorizonOffset(pitch+tp)-31.563,0),-63.093);if(to>-63.093&&to<0||d.ra!=null&&d.ra<600){g.save();g.translate(0,to);
    const r='m113.95 157.74h-90.08v-45.357h90.08z';g.strokeStyle=FBW.c.out;g.lineWidth=FBW.ow.Normal*FBW_MM;g.stroke(fbwP(r));fbwF(g,r,'earth');fbwS(g,r,'w');g.restore()}}
  /* heading ticks on the horizon (every 10 deg, 1.5 units per deg), clamped with the horizon to +/-31.563 */
  {g.save();g.translate(0,yOff);const h=d.hdg,first=Math.ceil((h-35)/10)*10;
    for(let k=first;k<=h+35;k+=10){const x=(k-h)*1.5;g.save();g.translate(x,0);fbwS(g,'m68.906 80.823v1.8','w');g.restore()}
    /* selected heading (track) bug on the horizon: only with the FD off */
    if(d.hdgBug!=null){const dl=((d.hdgBug-h+540)%360)-180,x=dl*1.5;if(Math.abs(x)<=45){g.translate(x,0);fbwS(g,'m68.906 80.823v-9.0213','c','Thick',true)}}
    g.restore()}
  /* radio altitude and DH: amber below 400 ft (green above, or more than DH + 100), FontLargest below 400 ft */
  if(d.ra!=null&&d.ra<2500){const ra=d.ra,dhv=d.dh!=null&&d.dh>=0,col=ra>400||(dhv&&ra>d.dh+100)?'g':'a',sz=ra<400?'Largest':'Large';
    const t=ra<5?String(Math.round(ra)):ra<=50?String(Math.round(ra/5)*5):String(Math.round(ra/10)*10);g.save();g.translate(0,-fbwRollOffset(roll));
    fbwT(g,t,69.202454,119.76205,sz,col,'middle',true);if(dhv&&ra<=d.dh)fbwT(g,'DH',73.511879,113.19068,'Largest','a','end',true);g.restore()}
  g.restore();
  /* --- AttitudeIndicatorFixedCenter --- */
  if(d.groundCursor){fbwS(g,'m92.327 103.75h6.0441v-6.0476m-58.93 0v6.0476h6.0441m46.842-45.861h6.0441v6.0476m-58.93 0v-6.0476h6.0441','w');
    fbwS(g,'m73.994 81.579h-4.3316v4.3341m-5.8426-4.3341h4.3316v4.3341m5.8426-5.846h-4.3316v-4.3341m-5.8426 4.3341h4.3316v-4.3341','w')}
  /* FD bars (green, black outline): roll offset 0.44 unit per deg of command (+/-45), pitch 0.89 (+/-22.5) */
  if(d.fd&&d.fd.show){g.save();g.translate(d.fd.roll,0);fbwS(g,'m68.903 61.672v38.302','g','Thick',true);g.restore();
    g.save();g.translate(0,d.fd.pitch);fbwS(g,'m49.263 80.823h39.287','g','Thick',true);g.restore()}
  /* flight path vector (TRK/FPA): drift x 1.5 (+/-21 deg), pitch - FPA on the pitch scale, both turned with the roll */
  if(d.fpv){const da=Math.max(-21,Math.min(21,d.fpv.da))*1.5,pf=fbwHorizonOffset(pitch)-fbwHorizonOffset(d.fpv.fpa),rc=Math.cos(roll*Math.PI/180),rs=Math.sin(-roll*Math.PI/180);
    g.save();g.translate(53.4+da*rc-pf*rs,65.3+pf*rc+da*rs);
    const c='m17.766 15.501c8.59e-4 -1.2531-1.0142-2.2694-2.2665-2.2694-1.2524 0-2.2674 1.0163-2.2665 2.2694-8.57e-4 1.2531 1.0142 2.2694 2.2665 2.2694 1.2524 0 2.2674-1.0163 2.2665-2.2694z',w='m17.766 15.501h5.0367m-9.5698 0h-5.0367m7.3033-2.2678v-2.5199';
    fbwS(g,c,'g','Thick',true);fbwS(g,w,'g','Thick',true);g.restore()}
  /* aircraft reference (black fill, yellow outline) */
  const sq='m67.647 82.083v-2.5198h2.5184v2.5198z',wr='m88.55 86.114h2.5184v-4.0317h12.592v-2.5198h-15.11z',wl='m34.153 79.563h15.11v6.5516h-2.5184v-4.0317h-12.592z';
  fbwF(g,sq,'out');[sq,wr,wl].forEach(p=>{g.strokeStyle=FBW.c.out;g.lineWidth=FBW.ow.Normal*FBW_MM;g.stroke(fbwP(p))});
  [wr,wl].forEach(p=>fbwF(g,p,'out'));[sq,wr,wl].forEach(p=>fbwS(g,p,'y'));
  /* sidestick position (on the ground, flight control check): MAX brackets and the white cross */
  if(d.stick){const cx=68.906,cy=80.823,R=19;[[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([sx,sy])=>fbwS(g,`m${cx+sx*R} ${cy+sy*(R-5)}v${sy*5}h${-sx*5}`,'w'));
    const x=cx+d.stick.x*R,y=cy-d.stick.y*R;fbwS(g,`m${x-4} ${y}h8m-4 -4v8`,'w','Thick')}
  /* --- Mask1: everything outside the attitude window --- */
  fbwF(g,FBW_MASK1,d.bg||FBW.c.out,'evenodd');
  /* --- AttitudeIndicatorFixedUpper: roll scale and the fixed roll index --- */
  ['m98.645 51.067 2.8492-2.8509','m39.168 51.067-2.8492-2.8509','m90.858 44.839a42.133 42.158 0 0 0-43.904 0','m89.095 43.819 1.8313-3.1738 1.7448 1.0079-1.8313 3.1738',
   'm84.259 41.563 0.90817-2.4967-1.8932-0.68946-0.90818 2.4966','m75.229 39.142 0.46109-2.6165 1.9841 0.35005-0.46109 2.6165','m60.6 39.492-0.46109-2.6165 1.9841-0.35005 0.46109 2.6165',
   'm53.553 41.563-0.90818-2.4967 0.9466-0.34474 0.9466-0.34472 0.90818 2.4966','m46.973 44.827-1.8313-3.1738 1.7448-1.0079 1.8313 3.1738'].forEach(p=>fbwS(g,p,'w','Small'));
  /* roll protection (normal law): green = at 67 deg */
  ['m105.64 62.887 1.5716-0.8008m-1.5716-0.78293 1.5716-0.8008','m32.064 61.303-1.5716-0.8008m1.5716 2.3845-1.5716-0.8008'].forEach(p=>fbwS(g,p,'g','Small'));
  fbwS(g,'m68.906 38.650-2.5184-3.7000h5.0367l-2.5184 3.7000','y','Normal',false,true)}
const FBW_VAlphaProtBarberpole='m19.031 169.9v-1.4111h2.9213v1.4111zm2.9213-2.923v1.5119m0-4.4349v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.8461v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.8461v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm0-10.18h2.9213v1.4111h-2.9213zm2.9213 4.3341v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.846v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm0-5.846v-1.4111h2.9213v1.4111zm2.9213 0v1.5119m0-4.4349v1.5119m0-4.4349v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.8461v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.8461v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm0-10.18h2.9213v1.4111h-2.9213zm2.9213 4.3341v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.846v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm0-5.846v-1.4111h2.9213v1.4111zm2.9213 0v1.5119m0-4.4349v1.5119m0-4.4349v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.8461v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.8461v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm0-10.18h2.9213v1.4111h-2.9213zm2.9213 4.3341v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.846v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm0-5.846v-1.4111h2.9213v1.4111zm2.9213 0v1.5119m0-4.4349v1.5119m0-4.4349v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.8461v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.8461v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm0-10.18h2.9213v1.4111h-2.9213zm2.9213 4.3341v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm2.9213-5.846v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm0-5.846v-1.4111h2.9213v1.4111zm2.9213 0v1.5119m0-4.4349v1.5119m0-4.4349v1.5119m-2.9213 1.4111v-1.4111h2.9213v1.4111zm1.9748-4.3341h0.94654v1.4111h-2.9213v-1.4111z';
const FBW_OverspeedBarberpole='m22.053-2.2648v-2.6206m-3.022-2.419v2.419h3.022v-2.419zm3.022 10.079v-2.6206m0 7.6603v-2.6206m0 7.6603v-2.6206m0 7.6603v-2.6206m0-12.498h-3.022v2.4191h3.022zm0 12.498v-2.4191h-3.022v2.4191zm0-7.4588v2.4191h-3.022v-2.4191zm-3.022-10.079v2.419h3.022v-2.419zm3.022 25.198v-2.6206m0 7.6603v-2.6206m0 7.6603v-2.6206m0 7.6603v-2.6206m0-12.498h-3.022v2.4191h3.022zm0 12.498v-2.4191h-3.022v2.4191zm0-7.4588v2.4191h-3.022v-2.4191zm-3.022-10.079v2.419h3.022v-2.419zm3.022 25.198v-2.6206m0 7.6603v-2.6206m0 7.6603v-2.6206m0 7.6603v-2.6206m0-12.498h-3.022v2.4191h3.022zm0 12.498v-2.4191h-3.022v2.4191zm0-7.4588v2.4191h-3.022v-2.4191zm-3.022-10.079v2.419h3.022v-2.419zm3.022 25.198v-2.6206m0 7.6603v-2.6206m0 7.6603v-2.6206m0 7.6603v-2.6206m-3.022 5.0397h3.022v-2.4191h-3.022zm3.022-17.538h-3.022v2.4191h3.022zm0 12.498v-2.4191h-3.022v2.4191zm0-7.4588v2.4191h-3.022v-2.4191zm-3.022-10.079v2.419h3.022v-2.419z';

/* ---------- speed tape: SpeedIndicator.tsx (AirspeedIndicator, AirspeedIndicatorOfftape, MachNumber), VerticalTape.tsx ----------
   1 unit = 1 kt, display range +/-42 kt, tape x 1.9058-19.031, y 38.086-123.56, reference line y 80.82.
   d: {ias, on, bars (bands shown: airborne), vmax, vls, ap, amax, vfeNext, gd, sBug, fBug, v1, vr, tgt, tgtCol ('m'|'c'), noUpper, label, trend, mach, decel, mar ([lower, upper] managed DES speed range)} */
const FBW_SPD={trend:0,show:false,t:null,mach:false};
function fbwSpeed(g,d){
  /* no airspeed (ADR): grey tape, red right outline, red SPD */
  if(d.fail){fbwF(g,'m1.9058 123.56v-85.473h17.125v85.473z','grey');fbwS(g,'m19.031 38.086v85.473','r');if(fbwFlagOn('spd',true))fbwT(g,'SPD',17.756115,83.386398,'Largest','r','end');return}fbwFlagOn('spd',false);
  const v=Math.max(30,d.ias||0),R=42,off=x=>v-x;   /* y offset of a speed from the reference (positive: below) */
  fbwF(g,'m1.9058 123.56v-85.473h17.125v85.473z','grey');
  fbwS(g,'m19.031 38.086v'+(42.9+Math.max(Math.max(Math.min(d.ias||0,72.1),30)-30,0)),'w');
  g.save();g.beginPath();g.rect(1.9,38.086,27.55,85.474);g.clip();
  /* graduations every 10 kt, labels every 20 (VerticalTape, display range 42 + 6) */
  g.save();g.translate(0,v);
  {let lo=Math.max(Math.round((v-48)/10)*10,30);if(lo<v-48)lo+=10;
    for(let i=0;i<10;i++){const e=lo+i*10;g.save();g.translate(0,-e);fbwS(g,'m19.031 80.818h-2.8206','w');if(e%20===0)fbwT(g,String(e).padStart(3,'0'),8.0348943,82.936722,'Medium','w','middle');g.restore()}}
  const at=(val,fn)=>{if(val==null||Math.abs(val-v)>R+6)return;g.save();g.translate(0,-val);fn();g.restore()};
  at(d.v1,()=>{fbwS(g,'m16.613 80.82h5.4899','c');fbwT(g,'1',26.205544,82.96,'Large','c','middle')});
  at(d.vr,()=>fbwS(g,'m21.549 80.82a1.2592 1.2599 0 1 0-2.5184 0 1.2592 1.2599 0 1 0 2.5184 0z','c'));
  at(d.gd,()=>fbwS(g,'m20.29 80.85a1.2592 1.2599 0 1 0-2.5184 0 1.2592 1.2599 0 1 0 2.5184 0z','g','Thick',true));
  at(d.sBug,()=>{fbwS(g,'m19.031 80.82h3.8279','g');fbwT(g,'S',27.536509,83.327988,'Large','g','middle')});
  at(d.fBug,()=>{fbwS(g,'m19.031 80.82h3.8279','g');fbwT(g,'F',27.536509,83.327988,'Large','g','middle')});
  at(d.vfeNext,()=>fbwS(g,'m19.031 81.34h-2.8709m0-1.0079h2.8709','a'));
  g.restore();
  const bar=(dd,col,w)=>{const p=fbwP(dd);g.fillStyle=FBW.c[col];g.fill(p);g.strokeStyle=FBW.c[col];g.lineWidth=w;g.stroke(p)};
  /* overspeed barber pole (VMAX), alpha prot barber pole, alpha max red bar, VLS amber line (bands: airborne only) */
  if(d.bars){
    if(d.vmax!=null&&!(v-d.vmax<-R)){g.save();g.translate(0,Math.min(v-d.vmax,R));bar(FBW_OverspeedBarberpole,'r',0.11);g.restore()}
    if(d.ap!=null&&!(v-d.ap>R)){g.save();g.translate(0,Math.max(v-d.ap,-R));bar(FBW_VAlphaProtBarberpole,'a',0.13);g.restore()}
    if(d.amax!=null&&!(d.amax-v<-R))fbwF(g,'m19.031 123.56h3.425v'+(v-R-d.amax)+'h-3.425z','r');
    if(d.vls!=null&&d.ap!=null)fbwS(g,'m19.031 '+(v-d.vls+80.818)+'h 1.9748v'+(d.vls-d.ap),'a')}
  /* speed trend arrow: speed in 10 s, rate limited 12 kt/s, shown beyond 2 kt and hidden below 1 kt */
  {const now=performance.now(),dt=Math.min(0.5,Math.max(0,(now-(FBW_SPD.t||now))/1000));FBW_SPD.t=now;const tr=d.trend==null?0:d.trend;
    FBW_SPD.trend+=Math.max(-12*dt,Math.min(12*dt,tr-FBW_SPD.trend));if(d.trend==null)FBW_SPD.trend=0;
    if(Math.abs(tr)<1||d.trend==null)FBW_SPD.show=false;else if(Math.abs(tr)>2)FBW_SPD.show=true;
    if(FBW_SPD.show){const o=-FBW_SPD.trend,n=80.823;fbwS(g,'m15.455 80.823v'+o.toFixed(3),'y');
      fbwS(g,FBW_SPD.trend>0?`m15.455 ${n+o} l -1.2531 2.4607 M15.455 ${n+o} l 1.2531 2.4607`:`m15.455 ${n+o} l 1.2531 -2.4607 M15.455 ${n+o} l -1.2531 -2.4607`,'y')}}
  /* V1 beyond the top of the tape: its value, small cyan */
  if(d.v1&&d.v1-v>R)fbwT(g,String(Math.round(d.v1)),21.271021,43.23,'Tiny','c','start');
  g.restore();
  /* --- offtape --- */
  fbwS(g,'m1.9058 38.086h21.859','w');fbwS(g,'m1.9058 123.56h21.859','w');
  if(d.tgt!=null){const t=d.tgt,c=d.tgtCol||'m',txt=String(Math.round(t)).padStart(3,'0');
    if(v-t<-R){if(!d.noUpper)fbwT(g,txt,24.113895,36.670692,'Smallest',c,'end')}
    else if(v-t>R&&!d.decel)fbwT(g,txt,24.078989,128.27917,'Smallest',c,'end');
    else if(Math.abs(v-t)<R){g.save();g.translate(0,v-t);
      fbwS(g,'m19.274 81.895 5.3577 1.9512v-6.0476l-5.3577 1.9512',c,'Normal',false,true);g.restore()}}
  /* managed DES speed range (FBW SpeedMargins): the target keeps its triangle; each margin is a thin filled magenta bar */
  if(d.mar)for(const m of d.mar)if(Math.abs(v-m)<42){g.save();g.translate(0,v-m);fbwF(g,'m19.7 80.5h5.3577v0.7h-5.3577z','m');g.restore()}
  if(d.label){fbwT(g,d.label[0],12.3,27.8,'Small','w','middle');fbwT(g,d.label[1],12.3,34.6,'Medium',d.tgtCol||'m','middle')}
  if(d.decel)fbwT(g,'DECEL',20.53927,129.06996,'Medium','g','end');
  /* yellow speed reference: triangle and left mark (SmallOutline under the fill) */
  ['m13.994 80.46v0.7257h6.5478l3.1228 1.1491v-3.0238l-3.1228 1.1491z','m0.092604 81.185v-0.7257h2.0147v0.7257z'].forEach(p=>{g.lineJoin='miter';g.strokeStyle=FBW.c.out;g.lineWidth=FBW.ow.Small*FBW_MM;g.stroke(fbwP(p));fbwF(g,p,'y')});
  /* Mach: above M.50, until below M.45 */
  if(d.mach>0.5)FBW_SPD.mach=true;else if(!(d.mach>=0.45))FBW_SPD.mach=false;
  if(FBW_SPD.mach)fbwT(g,'.'+Math.round(d.mach*1000),5.566751,137.03004,'Largest','g','start')}

/* ---------- altitude: AltitudeIndicator.tsx, DigitalAltitudeReadout.tsx, LinearDeviationIndicator.tsx ----------
   7.5 units per 100 ft, display range +/-570 ft, tape x 117.75-130.85, y 38.086-123.56, reference y 80.82.
   d: {alt, std, baro (text), flash (altimeter reference flashing), tgt, tgtCol ('c'|'m'|'w'), landElev, mda, ra, vdev, metric, metricTgt} */
function fbwAltitude(g,d){
  /* no altitude (ADR): red outline, black readout, red ALT */
  if(d.fail){fbwS(g,'m117.75 123.56h13.096v-85.473h-13.096','r');fbwF(g,'m131.35 85.308h-13.63v-8.9706h13.63z','out');if(fbwFlagOn('alt',true))fbwT(g,'ALT',131.16769,83.433167,'Largest','r','end');return}fbwFlagOn('alt',false);
  const a=d.alt,K=7.5/100,R=570;
  fbwF(g,'m130.85 123.56h-13.096v-85.473h13.096z','grey');
  g.save();g.beginPath();g.rect(115.23,38.086,20.35,85.474);g.clip();
  /* landing elevation (earth) within 570 ft in the approach and landing */
  if(d.landElev!=null&&a-d.landElev<=R)fbwF(g,'m130.85 123.56h-13.096v'+((a-d.landElev-R)*K)+'h13.096z','earth');
  /* graduations every 100 ft, labels every 500 ft in hundreds (VerticalTape, display range 570 + 60) */
  g.save();g.translate(0,a*K);
  {const cv=Math.max(Math.min(a,50000),-1500);let lo=Math.max(Math.round((cv-630)/100)*100,-1500);if(lo<a-630)lo+=100;
    for(let i=0;i<13;i++){const e=lo+i*100;g.save();g.translate(0,-e*K);fbwS(g,'m130.85 80.819h-2.0147','w');
      if(e%500===0)fbwT(g,String(Math.abs(e)/100).padStart(3,'0'),123.28826,82.64006,'Medium','w','middle');g.restore()}}
  g.restore();g.restore();
  /* --- offtape --- */
  fbwS(g,'m117.75 123.56h17.83m-4.7345-85.473v85.473m-13.096-85.473h17.83','w');
  if(d.mda!=null&&Math.abs(d.mda-a)<=R)fbwF(g,'m 127.9276,'+(80.249604-(d.mda-a)*K)+' h 5.80948 v 1.124908 h -5.80948 z','a');
  /* selected altitude (or constraint): the target box on the tape within 570 ft, else its value above or below */
  if(d.tgt!=null){const c=d.tgtCol||'c',txt=d.std?String(Math.round(d.tgt/100)).padStart(3,'0'):String(Math.round(d.tgt)).padStart(5,' ');
    if(a-d.tgt>R){fbwT(g,txt.trim(),135.7511,128.70299,'Medium',c,'end');if(d.std)fbwT(g,'FL',120.87094,128.71681,'Small',c,'middle')}
    else if(a-d.tgt<-R){fbwT(g,txt.trim(),136.22987,37.250134,'Medium',c,'end');if(d.std)fbwT(g,'FL',120.85925,37.125755,'Small',c,'middle')}
    else{g.save();g.beginPath();g.rect(115.23,38.086,20.35,85.474);g.clip();g.translate(0,(a-d.tgt)*K);const L=d.std?12.5:19.14;fbwF(g,`m117.75 77.784h${L}v6.0476h-${L}z`,'out');
      fbwS(g,'m122.79 83.831v6.5516h-7.0514v-8.5675l2.0147-1.0079m4.8441-3.0238v-6.5516h-6.8588v8.5675l2.0147 1.0079',c);
      g.font=FBW.fs.Medium+'px Ecam,monospace';g.fillStyle=FBW.c[c];g.textAlign='left';g.textBaseline='alphabetic';
      /* white-space: pre — the padded digits keep their places */
      const cw=g.measureText('0').width;[...txt].forEach((ch,i)=>{if(ch!==' ')g.fillText(ch,118.228+i*cw,83.067062)});g.restore()}}
  /* altimeter reference: STD (yellow box) or QNH and its value, flashing above the transition altitude / below the transition level */
  if(!(d.flash&&Math.floor(Date.now()/500)%2)){if(d.std){fbwS(g,'m124.79 131.74h13.096v7.0556h-13.096z','y');fbwT(g,'STD',125.75785,137.36,'Medium','c','start')}
    else{fbwT(g,'QNH',118.23066,138.11342,'Medium','w','start');fbwT(g,d.baro,141.25583,138.09006,'Medium','c','middle')}}
  /* metric altitude */
  if(d.metric){fbwS(g,'m116.56 140.22h29.213v7.0556h-29.213z','y');fbwT(g,'M',142.03537,145.8689,'Medium','c','middle');fbwT(g,String(Math.round(a*0.3048/10)*10),128.64708,145.86191,'Medium','g','middle');
    if(d.metricTgt!=null){fbwT(g,String(Math.round(d.metricTgt*0.3048/10)*10),94.088852,37.926617,'Smallest','c','middle');fbwT(g,'M',105.25774,37.872921,'Smallest','c','middle')}}
  /* readout background, ground reference (RA, red), readout drums */
  fbwF(g,'m130.85 85.308h-13.13v-8.9706h13.13v-2.671h8.8647v14.313h-8.8647z','out');
  if(d.ra!=null&&d.ra<=R)fbwF(g,'m131.15 123.56h2.8709v'+((d.ra-R)*K)+'h-2.8709z','r');
  {const col=d.mda!=null&&a<d.mda?'a':'g',abs=Math.abs(Math.max(Math.min(a,50000),-1500)),tens=abs%100,hv=Math.floor((abs/100)%10);
    const hp=tens>80?tens/20-4:0,tv=Math.floor((abs/1000)%10),tp=hv>=9?hp:0,ttv=Math.floor((abs/10000)%10),ttp=tv>=9?tp:0;
    /* Drum: digits at -elementPosition*ds/vs, the group at +position*ds/vs, inside its window */
    const drum=(ox,oy,w,h,pos,val,vs,ds,rng,amount,x,y,size,txt,showZero)=>{g.save();g.translate(ox,oy);g.beginPath();g.rect(0,0,w,h);g.clip();g.translate(0,pos*ds/vs);
      let hP=Math.round((pos+rng)/vs)*vs;if(hP>pos+rng)hP-=vs;let hV=Math.round((val+rng)/vs)*vs;if(hV>val+rng)hV-=vs;
      for(let i=0;i<amount;i++){let ev=hV-i*vs;const ep=hP-i*vs;if(!showZero&&ev===0)ev=NaN;const t=txt(ev);if(t!=='')fbwT(g,t,x,y-ep*ds/vs,size,col,'middle')}g.restore()};
    const hund=v=>v<0?String(v+1):v>=10?String(v-10):String(v),tns=v=>v<0?String(v+100):v>=100?String(v-100).padEnd(2,'0'):String(v).padEnd(2,'0');
    drum(117.754,76.3374,13.5,8.9706,ttp,ttv,1,7,1,2,2.498,7.1,'Largest',v=>Number.isNaN(v)?'':String(v),false);
    drum(117.754,76.3374,13.5,8.9706,tp,tv,1,7,1,2,7.18,7.1,'Largest',v=>Number.isNaN(v)?'':String(v%10),ttv!==0);
    drum(117.754,76.3374,13.5,8.9706,hp,hv,1,7,1,10,11.631,7.1,'Largest',hund,true);
    drum(130.85,73.6664,8.8647,14.313,tens,tens,20,4.7,40,4,4.5894,8.9133,'Smallest',tns,true)}
  fbwS(g,'m117.75 76.337h13.096v-2.671h8.8647v14.313h-8.8647v-2.671h-13.096','y');
  if(a<0){fbwT(g,'N',121.51714,77.956947,'Large','w','end');fbwT(g,'E',121.7,83.251389,'Large','w','end');fbwT(g,'G',121.63675,88.486031,'Large','w','end')}
  /* vertical deviation from the managed descent path: green dot, 40.5 units for 500 ft (dot low: above the path); half dot and the value beyond */
  if(d.vdev!=null){const dv=d.vdev,po=Math.max(-500,Math.min(500,dv))*40.5/500,rd=String(Math.min(99,Math.round(Math.abs(dv)/100))).padStart(2,'0');
    g.save();g.translate(-1.8,po);   /* all of it on the black, its right edge just touching the tape (left edge 117.75), clear of the digits */
    if(dv>540){fbwF(g,'m116.24 80.796c4.9e-4 0.83465 0.67686 1.511 1.511 1.511 0.83418 0 1.5105-0.67636 1.511-1.511h-1.511z','g')}
    else if(dv<-540){fbwF(g,'m116.24 80.796c4.9e-4 -0.83466 0.67686-1.511 1.511-1.511 0.83418 0 1.5105 0.67635 1.511 1.511h-1.511z','g')}
    else if(Math.abs(dv)<500)fbwF(g,'m119.26 80.796a1.511 1.5119 0 1 0-3.022 0 1.511 1.5119 0 1 0 3.022 0z','g');g.restore();
    if(dv>540)fbwT(g,rd,110,123,'Smallest','g','start');else if(dv<-540)fbwT(g,rd,110,42.5,'Smallest','g','start')}}

/* ---------- vertical speed: VerticalSpeedIndicator.tsx ---------- */
function fbwVsY(v){const a=Math.abs(v),s=Math.sign(v);if(a<1000)return v/1000*-27.22;if(a<2000)return(v-s*1000)/1000*-10.1-s*27.22;if(a<6000)return(v-s*2000)/4000*-10.1-s*37.32;return s*-47.37}
/* d: {vs, ra} */
function fbwVs(g,d){
  fbwF(g,'m151.84 131.72 4.1301-15.623v-70.556l-4.1301-15.623h-5.5404v101.8z','grey');
  /* no vertical speed: red V/S, no scale */
  if(d.fail){if(fbwFlagOn('vs',true))[['V',153.13206,77.501472],['/',153.13406,83.211388],['S',152.99374,88.870819]].forEach(([t,x,y])=>fbwT(g,t,x,y,'Largest','r','end'));return}fbwFlagOn('vs',false);
  ['m149.92 54.339v-1.4615h1.9151v1.4615z','m149.92 44.26v-1.4615h1.9151v1.4615z','m149.92 34.054v-1.2095h1.9151v1.2095z','m151.84 107.31h-1.9151v1.4615h1.9151z',
   'm151.84 117.39h-1.9151v1.4615h1.9151z','m151.84 127.59h-1.9151v1.2095h1.9151z'].forEach(p=>fbwF(g,p,'w'));
  ['m149.92 67.216h1.7135h0','m151.84 48.569h-1.9151h0','m151.84 38.489h-1.9151h0','m149.92 94.43h1.7135h0','m151.84 113.08h-1.9151h0','m151.84 123.16h-1.9151h0'].forEach(p=>fbwS(g,p,'w','Small'));
  [['1',148.47067,109.72845],['2',148.24495,119.8801],['6',148.27068,129.90607],['1',148.49667,55.316456],['2',148.26495,45.356102],['6',148.21367,35.195072]].forEach(([t,x,y])=>fbwT(g,t,x,y,'Smallest','w','middle'));
  fbwF(g,'m145.79 80.067h6.0476v1.5119h-6.0476z','y');
  const vs=d.vs||0,y=fbwVsY(vs),a=Math.abs(vs),raOk=d.ra!=null;
  const exc=a>=6000||(vs<=-2000&&raOk&&d.ra<=2500&&d.ra>=1000)||(vs<=-1200&&raOk&&d.ra<=1000),col=exc?'a':'g';
  const cx=162.74,cy=80.822,dxF=12,dxB=5;fbwS(g,`m${cx-dxB} ${cy+(dxB/dxF)*y} l ${dxB-dxF} ${(1-dxB/dxF)*y}`,col,'Huge',true);
  if(a>=200){g.save();g.translate(0,y-Math.sign(vs)*2.4);fbwF(g,'m158.4 83.011h-7.0514v-4.3989h7.0514z',d.bg||FBW.c.out);
    fbwT(g,(Math.round(a/100)<10?'0':'')+Math.round(a/100),155.14055,82.554756,'Smallest',col,'middle');g.restore()}}

/* ---------- heading: HeadingIndicator.tsx, HorizontalTape.tsx (heading tape) ----------
   7.555 units per 5 deg, display range +/-24 (+3 for the ticks), tape x 32.138-105.67, y 145.34-155.72.
   d: {hdg, trkDelta (track - heading, deg, or null), sel (selected heading/track or null), ils (ILS course or null)} */
function fbwHeading(g,d){const h=d.hdg,K=7.555/5,wrap=a=>((a%360)+540)%360-180;
  /* no heading: grey tape, red outline, red HDG */
  if(d.fail){fbwF(g,'m32.138 145.34h73.536v10.382h-73.536z','grey');fbwS(g,'m32.138 156.23v-10.886h73.536v10.886','r');if(fbwFlagOn('hdg',true))fbwT(g,'HDG',75.926208,151.95506,'Largest','r','end');return}fbwFlagOn('hdg',false);
  fbwF(g,'m32.138 145.34h73.536v10.382h-73.536z','grey');
  g.save();g.beginPath();g.rect(32.138,145.34,73.536,10.382);g.clip();
  for(let k=Math.ceil((h-27)/5)*5;k<=h+27;k+=5){const x=(k-h)*K,big=((k%10)+10)%10===0;g.save();g.translate(x,0);fbwS(g,'m68.913 145.34v'+(big?4:4*0.42),'w');
    if(big){const hv=((k%360)+360)%360;fbwT(g,hv!==0?String(hv/10):'0',68.979425,154.64206,hv%30===0?'Medium':'Smallest','w','middle')}g.restore()}
  g.restore();
  fbwS(g,'m32.138 156.23v-10.886h73.536v10.886','w');
  /* actual track (green diamond) */
  if(d.trkDelta!=null&&Math.abs(d.trkDelta)<24){g.save();g.translate(d.trkDelta*K,0);fbwS(g,'m68.906 145.75-1.2592 1.7639 1.2592 1.7639 1.2592-1.7639z','g','Thick',true,true);g.restore()}
  /* ILS course: magenta pointer on the tape, or its value boxed at the side */
  if(d.ils!=null){const dl=wrap(d.ils-h),t=String(Math.round(d.ils)%360||360).padStart(3,'0');
    if(Math.abs(dl)<=24){g.save();g.translate(dl*K,0);fbwS(g,'m66.992 152.82h3.8279m-1.914-6.5471v9.4518','m','Thick',true);g.restore()}
    else if(dl>0){fbwF(g,'m100.57 149.68h12.088v6.5516h-12.088z','out');fbwS(g,'m100.57 149.68h12.088v6.5516h-12.088z','w');fbwT(g,t,106.95047,155.22305,'Medium','m','middle')}
    else{fbwF(g,'m26.094 156.18v-6.5516h12.088v6.5516z','out');fbwS(g,'m26.094 156.18v-6.5516h12.088v6.5516z','w');fbwT(g,t,32.406616,155.22305,'Medium','m','middle')}}
  /* selected heading / track: cyan triangle, or its value at the side */
  if(d.sel!=null){const dl=wrap(d.sel-h),t=String(Math.round(d.sel)%360||360).padStart(3,'0');
    if(Math.abs(dl)<24){g.save();g.translate(dl*K,0);fbwS(g,'m69.978 145.1 1.9501-5.3609h-6.0441l1.9501 5.3609','c','Normal',false,true);g.restore()}
    else if(dl>0)fbwT(g,t,101.70432,144.34792,'Smallest','c','middle');else fbwT(g,t,36.418198,144.32108,'Smallest','c','middle')}
  fbwF(g,'m69.61 147.31h-1.5119v-8.0635h1.5119z','y')}

/* ---------- landing system: LandingSystemIndicator.tsx ----------
   d: {ls (LS pushbutton on), loc (dots or null), gs (dots or null), ident, freq, dme (NM or null)} */
function fbwLs(g,d){
  if(d.ls){
    if(d.ident)fbwT(g,d.ident,1.184,145.11522,'Large','m','start');
    if(d.freq){const[a,b]=d.freq.toFixed(2).split('.');fbwT(g,a,1.3610243,151.11575,'Large','m','start');fbwT(g,'.'+b,12.964463,151.24084,'Smallest','m','start')}
    if(d.dme!=null){const L=d.dme<20?String(Math.trunc(d.dme)):String(Math.round(d.dme)),T=d.dme<20?'.'+Math.round((d.dme-Math.trunc(d.dme))*10)%10:'';
      g.font=FBW.fs.Large+'px Ecam,monospace';const w=g.measureText(L).width;fbwT(g,L,1.3685881,157.26602,'Large','m','start');if(T)fbwT(g,T,1.3685881+w,157.26602,'Smallest','m','start');fbwT(g,'NM',17.159119,157.22606,'Smallest','c','start')}
    /* localizer scale */
    ['m54.804 130.51a1.0073 1.0079 0 1 0-2.0147 0 1.0073 1.0079 0 1 0 2.0147 0z','m39.693 130.51a1.0074 1.0079 0 1 0-2.0147 0 1.0074 1.0079 0 1 0 2.0147 0z',
     'm85.024 130.51a1.0073 1.0079 0 1 0-2.0147 0 1.0073 1.0079 0 1 0 2.0147 0z','m100.13 130.51a1.0074 1.0079 0 1 0-2.0147 0 1.0074 1.0079 0 1 0 2.0147 0z'].forEach(p=>fbwS(g,p,'w'));
    if(d.loc!=null){const k=d.loc;if(k>2)fbwS(g,'m99.127 133.03 3.7776-2.5198-3.7776-2.5198','m');else if(k<-2)fbwS(g,'m38.686 133.03-3.7776-2.5198 3.7776-2.5198','m');
      else{g.save();g.translate(k*30.221/2,0);fbwS(g,'m65.129 130.51 3.7776 2.5198 3.7776-2.5198-3.7776-2.5198z','m');g.restore()}}
    fbwF(g,'m 68.14059,133.69116 v -6.35451 h 1.531629 v 6.35451 z','y');
    /* glideslope scale */
    ['m110.71 50.585a1.0074 1.0079 0 1 0-2.0147 0 1.0074 1.0079 0 1 0 2.0147 0z','m110.71 65.704a1.0074 1.0079 0 1 0-2.0147 0 1.0074 1.0079 0 1 0 2.0147 0z',
     'm110.71 95.942a1.0074 1.0079 0 1 0-2.0147 0 1.0074 1.0079 0 1 0 2.0147 0z','m110.71 111.06a1.0074 1.0079 0 1 0-2.0147 0 1.0074 1.0079 0 1 0 2.0147 0z'].forEach(p=>fbwS(g,p,'w'));
    if(d.gs!=null){const k=d.gs;if(k>2)fbwS(g,'m107.19 111.06 2.5184 3.7798 2.5184-3.7798','m');else if(k<-2)fbwS(g,'m107.19 50.585 2.5184-3.7798 2.5184 3.7798','m');   /* beyond 2 dots: the half diamond at the end the glideslope is (above the path: at the bottom) */
      else{g.save();g.translate(0,k*30.238/2);fbwS(g,'m109.7 77.043-2.5184 3.7798 2.5184 3.7798 2.5184-3.7798z','m');g.restore()}}}
  /* yellow reference line left of the altitude tape */
  fbwF(g,'m 114.84887,80.06669 v 1.51188 h -8.43284 v -1.51188 z','y')}

/* ---------- FMA: FMA.tsx layout (columns, rows, fonts, boxes, borders); the modes themselves come from setFma ----------
   F: {c1..c5: [[text, colour, flash], ...] rows 1-3, msg (row 3 across the first columns), land (mode across the vertical and lateral columns)}
   box: {c1, c2, c3, land, c5_0, c5_1, c5_2} mode-change box shown; flashOn: the flashing phase.
   Every text is fitted inside its box (or its column), measured with the font it is drawn in. */
const FBW_FONT=sz=>(FBW.fs[sz]||sz)+'px Ecam,"Helvetica Neue",Arial,sans-serif';
function fbwFit(g,t,x,y,sz,col,maxW,anchor){g.font=FBW_FONT(sz);const w=g.measureText(t).width;
  if(w<=maxW){fbwT(g,t,x,y,sz,col,anchor||'middle');return}
  g.save();g.translate(x,0);g.scale(maxW/w,1);fbwT(g,t,0,y,sz,col,anchor||'middle');g.restore()}
function fbwFma(g,F,box,flashOn){
  const col=c=>c==='b'?'c':c,ROW=[6.9873109,14.351689,21.641243];
  const shared=!!F.land,msg=!!F.msg;
  g.strokeStyle=FBW.c.grey;g.lineWidth=FBW.sw.Normal*FBW_MM;g.lineCap='round';
  [[33.117,msg?15.766:20.864],shared?null:[66.241,msg?15.766:20.864],[102.52,20.864],[133.72,20.864]].forEach(b=>{if(!b)return;g.beginPath();g.moveTo(b[0],0.33732);g.lineTo(b[0],0.33732+b[1]);g.stroke()});
  const P=(t)=>t&&t[0]&&!(t[2]&&!flashOn);
  /* --- A: thrust. MAN TOGA / MCT / FLX xx / GA SOFT: two lines in a permanent white box sized to the mode (FlyByWire A1 cell) --- */
  {const c=F.c1||[],r0=c[0],r1=c[1];
    if(r0&&r0[0]==='MAN'&&r1&&r1[0]){const m=r1[0],flx=/^FLX/.test(m),ga=m==='GA SOFT';
      const bx=ga?[1.304,30.217]:flx?[3.304,27.217]:[8.162,16.952];fbwS(g,`m${bx[0]+bx[1]} 1.8143v13.506h-${bx[1]}v-13.506z`,r0[1]==='a'?'a':'w');
      fbwFit(g,'MAN',17.052249,7.1280665,'Medium','w',bx[1]-2);
      if(flx){fbwT(g,'FLX',9.669141,14.351689,'Medium','w','middle');fbwT(g,m.replace(/^FLX\s*/,''),24.099141,14.351689,'Medium','c','middle')}
      else fbwFit(g,m,16.869141,14.351689,'Medium','w',bx[1]-2)}
    else{if(P(r0)){const sm=/^THR IDLE$/.test(r0[0]);fbwFit(g,r0[0],16.782249,ROW[0],sm?'MediumSmaller':'Medium',col(r0[1]),27.127-2);
        if(box.c1)fbwS(g,'m3.3 1.8143h27.127v6.0476h-27.127z','w')}
      if(P(r1))fbwFit(g,r1[0],16.782249,ROW[1],'Medium',col(r1[1]),31.5)}
    if(P(c[2]))fbwFit(g,c[2][0],16.989958,21.641243,'Medium',col(c[2][1]),31.5)}
  /* --- B: vertical, C: lateral --- */
  [['c2',49.921795,27.918,'m35.756 1.8143h27.918v6.0476h-27.918z',33.124,40.777474],['c3',84.856567,31.025,'m99.87 1.8143v6.0476h-31.025l1e-6 -6.0476z',36.279,84.234184]].forEach(([k,x,bw,bp,cw,x2])=>{
    const c=F[k]||[];if(P(c[0])){fbwFit(g,c[0][0],x,ROW[0],'Medium',col(c[0][1]),bw-2);if(box[k])fbwS(g,bp,'w')}
    if(P(c[1]))fbwFit(g,c[1][0],x,13.629653,'MediumSmaller',col(c[1][1]),cw-1.5);
    if(P(c[2]))fbwFit(g,c[2][0],x,ROW[2],'Medium',col(c[2][1]),cw-1.5)});
  /* shared mode across B and C (LAND, FLARE, ROLL OUT, FINAL APP) */
  if(F.land){fbwFit(g,F.land,67.9795,6.8893085,'Medium','g',35.174-2);if(box.land)fbwS(g,'m50.178 1.8143h35.174v6.0476h-35.174z','w')}
  /* --- D: approach capability and minimum --- */
  (F.c4||[]).forEach((ln,j)=>{if(P(ln))fbwFit(g,ln[0],118.45866,[7.125926,14.289783,20.75][j],'Medium',col(ln[1]),31.2-1.5)});
  /* --- E: AP / FD / A/THR, each line boxed for 10 s when it changes (20.81 wide boxes) --- */
  (F.c5||[]).forEach((ln,j)=>{if(!P(ln))return;fbwFit(g,ln[0],145.61546,[6.9559975,14.417698,21.641243][j],'Medium',col(ln[1]),20.81-2);
    if(box['c5_'+j])fbwS(g,['m156.13 1.8143v6.0476h-20.81v-6.0476z','m156.13 9.0715v6.0476h-20.81v-6.0476z','m135.32 16.329h20.81v6.0476h-20.81z'][j],'w')});
  if(F.msg)fbwFit(g,F.msg,51.5,21.627102,'Medium','w',100)}
/* the ECAM font must be loaded before texts are measured: redraw the PFD once it is */
if(typeof document!=='undefined'&&document.fonts)document.fonts.load('6px Ecam').then(()=>{if(typeof drawPFD2D==='function')drawPFD2D()}).catch(()=>{});
