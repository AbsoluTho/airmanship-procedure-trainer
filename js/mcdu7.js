'use strict';
/* MCDU pages taken from FlyByWire A32NX (fbw-a32nx/src/systems/instruments/src/MCDU/legacy_pages, GPL-3.0 like this app):
   their screen templates copied line for line and drawn by fbwT below, their key logic redone on this app's state.
   - nav: IRS STATUS (IRS MONITOR), POSITION FROZEN (POSITION MONITOR FREEZE), SELECTED NAVAIDS, DUPLICATE NAMES;
   - ATSU: menu, DATALINK STATUS, COMM MENU; AOC: INIT/PRES, WX REQUEST (live METAR/TAF from CheckWX with the app's key), ATIS,
     FREE TEXT, RECEIVED / SENT MESSAGES; ATC (CPDLC): CONNECTION, NOTIFICATION, STATUS, MAX UPLINK DELAY, FLIGHT / USUAL /
     GROUND REQ, LAT, VERT, SPEED, PROCEDURE, CONTACT, OCEANIC, DEPART, FREE TEXT, REPORTS, POSITION REPORT, EMERGENCY,
     MSG RECORD, MONITORED MSG, D-ATIS (from the METAR);
   - CFDS: menu, AVIONICS STATUS, SYSTEM REPORT / TEST, INST, EIS menu, tests and DISPLAY TEST; AIDS.
   There is no network and no DCDU here: the ATC centre is simulated (it answers requests after a few seconds), and DCDU* sends. */

/* ---------- FBW setTemplate renderer: rows [title, (label, line) x 6], each [left, right, centre]; [color]x, {small} {big}
   {green} ... {end}, '{' / '}' as the arrows ← → ---------- */
const MCC={white:'w',green:'g',cyan:'b',amber:'a',magenta:'m',yellow:'y',inop:'i',red:'a',grey:'i'};
function mcSegs(str,s0,c0){str=String(str??'');let col=c0;const m=str.match(/\[color\](\w+)\s*$/);if(m){col=MCC[m[1]]||c0;str=str.slice(0,m.index)}
  str=str.replace(/\[s-text\]/g,'{small}').replace(/\[b-text\]/g,'{big}').replace(/\[color\]\w+/g,'');
  const out=[],st=[{c:col,s:s0}],re=/\{(small|big|end|white|green|cyan|amber|magenta|yellow|inop|red|grey|sp)\}/g;let i=0,x;
  const add=t=>{if(!t)return;t=t.replace(/\xa0/g,' ').replace(/\{/g,'←').replace(/\}/g,'→');const k=st[st.length-1];out.push([t,k.c,k.s])};
  while((x=re.exec(str))){add(str.slice(i,x.index));i=re.lastIndex;const k=st[st.length-1],t=x[1];
    if(t==='end'){if(st.length>1)st.pop()}else if(t==='sp')out.push([' ',k.c,k.s]);else if(t==='small')st.push({c:k.c,s:'S'});else if(t==='big')st.push({c:k.c,s:'L'});else st.push({c:MCC[t]||k.c,s:k.s})}
  add(str.slice(i));return out}
function mcT(rows){const len=a=>a.reduce((n,p)=>n+p[0].length,0);
  rows.forEach((r,i)=>{if(!r)return;const row=i+1,sz=i===0?'L':(i%2?'S':'L');
    if(i===0){csegs(1,mcSegs(r[0],'L','w'));if(r[1]&&r[2])rput(1,r[1]+'/'+r[2]+' ','w','S');return}
    const[L,Rt,C]=r;if(L)segs(row,0,mcSegs(L,sz,'w'));
    if(C){const t=mcSegs(C,sz,'w');segs(row,Math.max(0,Math.floor((COLS-len(t))/2)),t)}
    if(Rt){const t=mcSegs(Rt,sz,'w');segs(row,COLS-len(t),t)}})}
const zNow=()=>{const d=new Date();return String(d.getUTCHours()).padStart(2,'0')+String(d.getUTCMinutes()).padStart(2,'0')};
const mcWrap=(t,w=24)=>{const o=[];for(const para of String(t).split('\n')){let l='';for(const wd of para.split(/\s+/).filter(Boolean)){if(!l)l=wd;else if((l+' '+wd).length<=w)l+=' '+wd;else{o.push(l);l=wd}while(l.length>w){o.push(l.slice(0,w));l=l.slice(w)}}o.push(l)}return o};
const spv=()=>S.sp,isClr=()=>S.sp==='CLR';
function noMsg(){return err('NOT ALLOWED')}
FM_PAGES_SKIP.push('ATSUDL','COMMMENU','AOCMENU','AOCINIT','AOCINIT2','AOCWX','AOCATIS','AOCFREE','AOCRCVD','AOCSENT','AOCMSG','AOCSENTMSG',
  'ATCMENU','ATCCONN','ATCNOTIF','ATCSTAT','ATCDELAY','ATCFLTREQ','ATCUSUAL','ATCGND','ATCLAT','ATCLAT2','ATCVERT','ATCVERT2','ATCSPD','ATCPROC',
  'ATCCONTACT','ATCOCEAN','ATCDEPART','ATCTEXT','ATCTEXT2','ATCREPORTS','ATCPOSREP','ATCEMER','ATCEMER2','ATCREC','ATCMON','ATCMSG','ATCATIS','ATCATISR',
  'ATCATISAUTO','CFDS2','CFDSAVS','CFDSAVS2','CFDSTEST','CFDSTEST2','CFDSINST','CFDSEIS','CFDSEIST','CFDSEISD');

/* =================================== NAV ======================================== */
/* IRS STATUS (CDUIRSStatus): position, true track and GS, true and magnetic heading, wind, GPIRS; FREEZE holds the page */
P.IRSSTAT={render(){const i=S.irsIx||1,fz=S.irsFz,a=fz?fz.a:acState(),al=(typeof irsDone==='function'?irsDone():(Date.now()-S.irsT0)/1000>=ALIGN_S),w=FL.wind||{dir:0,spd:0},v=!!al;
  const tt=((a.hdg+a.vr)%360+360)%360,trk=FL.trkT!=null?FL.trkT:tt,gs=flying()?Math.round(FL.gs||0):0;
  mcT([[`IRS${i} ${fz?'FROZEN {small}AT{end} '+fz.t:''}`],['POSITION'],[v?fmtLL(a.pos)+'[color]green':'--°--.--/---°--.--[color]white'],
    ['TTRK','GS'],[v?trk.toFixed(1)+'[color]green':'---.-[color]white',v?gs+'[color]green':'---[color]white'],
    ['THDG','MHDG'],[v?tt.toFixed(1)+'[color]green':'---.-[color]white',v?(((a.hdg%360)+360)%360).toFixed(1)+'[color]green':'---.-[color]white'],
    ['WIND','GPIRS ACCUR'],[v&&flying()?Math.round(w.dir)+'°/'+Math.round(w.spd)+'[color]green':'---°/--[color]white','200FT[color]green'],
    ['GPIRS POSITION'],[fmtLL(a.pos)+'[color]green'],['',''],[fz?'{UNFREEZE[color]cyan':'{FREEZE[color]cyan','NEXT IRS>']])},
 lsk(s,n){const k=s+n;if(k==='L6'){S.irsFz=S.irsFz?null:{a:JSON.parse(JSON.stringify(acState())),t:zNow()};return}
  if(k==='R6'){S.irsIx=(S.irsIx||1)%3+1;S.irsFz=null;return}return noMsg()}};
/* IRS MONITOR: <IRS1, <IRS2, <IRS3 open IRS STATUS */
P.IRSMON.lsk=function(s,n){if(s==='L'&&n>=1&&n<=3){S.irsIx=n;S.irsFz=null;return go('IRSSTAT')}return noMsg()};

/* POSITION MONITOR: FREEZE -> POSITION FROZEN (CDUPosFrozen), NAVAIDS> -> SELECTED NAVAIDS */
P.POSMON.lsk=function(s,n){const k=s+n;if(k==='L6'){S.posFz={l:fmtLL(acState().pos).replace(/°/g,''),t:zNow()};return go('POSFRZ')}if(k==='R6'){S.selNavFrom='POSMON';return go('SELNAV')}return noMsg()};
P.POSFRZ={render(){const f=S.posFz||{l:fmtLL(acState().pos).replace(/°/g,''),t:zNow()};
  mcT([[`POSITION FROZEN AT ${f.t}`],[''],['{small}FMS1{end}',f.l+'[color]green'],['      3IRS/GPS'],['{small}FMS2{end}',f.l+'[color]green'],['      3IRS/GPS'],
    ['{small}GPIRS{end}',f.l+'[color]green'],[''],['{small}MIX IRS{end}',f.l+'[color]green'],['  IRS1','IRS3 ',' IRS2'],
    ['{small}NAV 0.0{end}[color]green','{small}NAV 0.0{end}[color]green','{small}NAV 0.0{end}[color]green'],['','SEL '],['{UNFREEZE[color]cyan','NAVAIDS>']])},
 lsk(s,n){const k=s+n;if(k==='L6')return go('POSMON');if(k==='R6'){S.selNavFrom='POSFRZ';return go('SELNAV')}return noMsg()}};

/* SELECTED NAVAIDS (CDUSelectedNavaids): the tuned VOR1, VOR2 and LS (AUTO or MAN), and up to 4 navaids deselected from the
   automatic tuning (entered on the right; CLR puts one back) */
const NAVTYPE=t=>/VOR.*DME|VORDME/.test(t||'')?'VORDME':/TAC/.test(t||'')?(/VOR/.test(t)?'VORTAC':'TACAN'):/DME/.test(t||'')?'DME':/VOR/.test(t||'')?'VOR':'VOR';
function selNavList(){const r=S.rad||{},o=[];
  for(const n of[1,2]){const man=r['vor'+n];let id=null,fq=null,auto=true;
    if(man&&man.id){id=man.id;fq=man.freq;auto=false}else{const st=typeof navStation==='function'?(()=>{const sv=EFIS['nav'+n];EFIS['nav'+n]='VOR';const x=navStation(n);EFIS['nav'+n]=sv;return x})():null;if(st){id=st.id;fq=st.freq}}
    if(id)o.push({type:NAVTYPE((DB.nav[id]||{}).type),mode:auto?'AUTO':'MAN',id,freq:fq??(DB.nav[id]||{}).freq??0})}
  const p=S.active,ap=p&&p.appr&&(APPRS[destId()]||{})[p.appr],ls=r.ls||(ap&&/^(ILS|LOC)/.test(p.appr)?{id:ap.nav,freq:ap.freq,auto:true}:null);
  if(ls&&ls.freq)o.push({type:'ILSDME',mode:ls.auto?'AUTO':'MAN',id:ls.id||'',freq:ls.freq});return o}
P.SELNAV={render(){const L=selNavList(),d=S.deselNav||(S.deselNav=[]),t=[[' SELECTED NAVAIDS'],['','DESELECT'],['','',''],[''],[''],[''],[''],[''],[''],
    [' RADIONAV SELECTED[color]cyan'],['{DESELECT[color]inop'],[' GPS SELECTED[color]cyan'],['{DESELECT[color]inop','RETURN>']];
  L.forEach((x,i)=>{t[2*i+1][0]=' '+x.type.padEnd(9,' ')+x.mode;t[2*i+2][0]=`{cyan}{${x.id.padEnd(6,' ')}{end}{small}{green}${(+x.freq).toFixed(2)}{end}{end}`});
  d.forEach((id,i)=>{t[2*i+2][1]=`{cyan}${id}{end}`});if(d.length<4)t[2*d.length+2][1]='{cyan}[  ]{small}*{end}{end}';mcT(t)},
 lsk(s,n){const k=s+n,v=spv(),d=S.deselNav||(S.deselNav=[]),L=selNavList();
  if(k==='R6')return go(S.selNavFrom||'POSMON');
  if(s==='L'&&n<=L.length){if(v)return noMsg();const x=L[n-1];if(DB.nav[x.id]){S.lookup=S.lookup||{};S.lookup.nav=x.id;return go('NAVPG')}return}
  if(s==='R'&&n<=4){if(isClr()){if(d[n-1]){d.splice(n-1,1);return ok()}return noMsg()}
    if(!v)return;if(!/^[A-Z0-9]{1,4}$/.test(v))return err('FORMAT ERROR');if(!DB.nav[v])return err('NOT IN DATABASE');
    if(n<=d.length)d[n-1]=v;else if(n===d.length+1)d.push(v);else return noMsg();return ok()}return noMsg()}};

/* DUPLICATE NAMES (A320_Neo_CDU_SelectWptPage): an ident found at more than one place (waypoint, navaid, airport, more than 1 NM
   apart): nearest first, 5 a page, DIST, FREQ and LAT/LONG; the choice is passed back to the page that asked */
function dupFixes(id){const o=[],ac=acState().pos,add=(pos,freq,kind)=>{if(pos&&!o.some(x=>gc(x.pos,pos)<1))o.push({id,pos,freq,kind,d:gc(ac,pos)})};
  if(DB.wpt[id])add(DB.wpt[id],null,'wpt');if(DB.nav[id])add(DB.nav[id].pos,DB.nav[id].freq,'nav');if(DB.apt[id])add(DB.apt[id].pos,null,'apt');
  if(typeof OA_APT!=='undefined'&&OA_APT[id])add(OA_APT[id].pos,null,'apt');return o.sort((a,b)=>a.d-b.d)}
function selectWpt(id,cb){const L=dupFixes(id);if(L.length<2)return cb(L[0]||null);S.dupl={L,cb,pg:0,back:S.page};go('SELWPT')}
P.SELWPT={render(){const q=S.dupl;if(!q)return;const t=[['DUPLICATE NAMES',String(q.pg+1),String(Math.ceil(q.L.length/5))],['','FREQ','LAT/LONG']];
  for(let i=0;i<5;i++){const w=q.L[i+5*q.pg],lr=[''],dr=[''];if(w){const la=Math.abs(w.pos[0]).toFixed(0).padStart(2,'0')+(w.pos[0]>=0?'N':'S'),lo=Math.abs(w.pos[1]).toFixed(0).padStart(3,'0')+(w.pos[1]>=0?'E':'W');
      dr[0]='*'+w.id+'[color]cyan';dr[1]=(w.freq?(+w.freq).toFixed(2):'')+'[color]green';dr[2]=la+'/'+lo+'[color]green';t.push(dr);t.push(i<4?['{green}'+Math.min(9999,Math.round(q.L[i+1+5*q.pg]?q.L[i+1+5*q.pg].d:0))+'{end}NM']:[''])}
    else{t.push(dr);t.push(lr)}}
  /* the distance goes above each line */
  for(let i=0;i<5;i++){const w=q.L[i+5*q.pg];t[2*i+1]=[w?'{green}'+Math.min(9999,Math.round(w.d))+'{end}NM':'',i===0?'FREQ':'',i===0?'LAT/LONG':'']}
  t[11]=[''];t[12]=['<RETURN'];mcT(t)},
 lsk(s,n){const q=S.dupl;if(!q)return;if(s+n==='L6')return go(q.back);const w=q.L[n-1+5*q.pg];if(n<=5&&w){go(q.back);q.cb(w)}},
 arrow(d){const q=S.dupl;if(q)q.pg=Math.max(0,Math.min(Math.ceil(q.L.length/5)-1,q.pg+d))}};

/* =================================== ATSU / AOC ======================================== */
const DL=()=>S.dl||(S.dl={aocIn:[],aocOut:[],atc:{cur:'',next:'',notif:'',notifState:0,rec:[],delay:null,autoPos:false},wx:null,atisA:null,ft:null,times:{}});
let dlId=1;
function dlNotify(t,pages){msg2(t,false,pages?()=>pages.includes(S.page):null)}
P.ATSU={render(){mcT([['ATSU DATALINK'],[''],['<ATC MENU'],[''],['','AOC MENU>'],[''],[''],[''],[''],['','DATALINK '],['','STATUS>'],[''],['','COMM MENU>']])},
 lsk(s,n){const k=s+n;if(k==='L1')return go('ATCMENU');if(k==='R2')return go('AOCMENU');if(k==='R5')return go('ATSUDL');if(k==='R6')return go('COMMMENU');return noMsg()}};
P.ATSUDL={render(){const st=navigator.onLine===false?'NOT AVAIL':'AVAIL';
  mcT([['DATALINK STATUS'],[''],[`VHF3 : ${st}`],['       DLK'],['SATCOM : NOT INSTALLED'],[''],['HF : NOT INSTALLED'],[''],[''],[''],[''],[''],['<RETURN','PRINT*[color]cyan']])},
 lsk(s,n){if(s+n==='L6')return go('ATSU');if(s+n==='R6')return err('PRINTER NOT AVAIL');return noMsg()}};
P.COMMMENU={render(){mcT([['COMM MENU'],[' VHF3[color]inop','COMM [color]inop'],['<DATA MODE[color]inop','CONFIG>[color]inop'],[''],[''],[''],[''],[''],['','MAINTENANCE>[color]inop'],[''],[''],
  [' ATC MENU','AUTO PRINT [color]inop'],['<RETURN','SET ON [color]inop']])},lsk(s,n){if(s+n==='L6')return go('ATSU');return noMsg()}};

P.AOCMENU={render(){mcT([['AOC MENU'],[''],['<INIT/PRES','FREE TEXT>'],['',''],['<WX REQUEST'],['','RECEIVED '],['<ATIS','MESSAGES>'],['','SENT '],['','MESSAGES>'],[''],['','DIVERSION>[color]inop'],[' ATSU DLK'],['<RETURN','MISC>[color]inop']])},
 lsk(s,n){const k=s+n;return go({L1:'AOCINIT',L2:'AOCWX',L3:'AOCATIS',L6:'ATSU',R1:'AOCFREE',R3:'AOCRCVD',R4:'AOCSENT'}[k]||S.page)}};

/* AOC INIT/REVIEW (CDUAocInit): flight number, GMT, DEP/DEST, FOB, ETE; page 2 OUT/OFF/ON/IN times kept by the watcher below */
const fobT=()=>{const f=flying()?FL.fob:(S.fuel&&S.fuel.block);return f!=null?(Math.floor(f*10+1e-6)/10).toFixed(1):'---.-'};
P.AOCINIT={render(){const i=I(),pr=typeof predict==='function'?predict():null,ete=pr&&pr.trip?String(Math.floor(pr.trip.time/60)).padStart(2,'0')+String(Math.round(pr.trip.time%60)).padStart(2,'0'):'----';
  mcT([['{small}AOC{end} INIT/REVIEW','1','2'],[' FMC FLT NO','GMT '],[(i.flt||'--------')+'[color]green',zNow()+'[color]green'],[' DEP'],[(orig()||'----')+'[color]green'],[' DEST'],[(destId()||'----')+'[color]green','CREW DETAILS>[color]inop'],
    [' FOB'],['   '+fobT()+'[color]green'],[' ETE'],[ete+'[color]green',flying()?'':'INIT DATA REQ*[color]cyan'],['','ADVISORY '],['<AOC MENU']])},
 lsk(s,n){const k=s+n;if(k==='L6')return go('AOCMENU');if(k==='R5'&&!flying()){dlAocIn('INIT','AOC','FLT '+(I().flt||'----')+' '+(orig()||'')+'/'+(destId()||'')+'\nINIT DATA ON FMS');return ok()}return noMsg()},
 arrow(){go('AOCINIT2')}};
P.AOCINIT2={render(){const t=DL().times,f=x=>x||'----',blk=t.out&&t.in?dlDur(t.out,t.in):'----',flt=t.off&&t.on?dlDur(t.off,t.on):'----';
  mcT([['{small}AOC{end} INIT/REVIEW','2','2'],[' OUT','OFF ','DOORS'],[f(t.out)+'[color]green',f(t.off)+'[color]green','----[color]green'],[' ON','IN ','GMT'],[f(t.on)+'[color]green',f(t.in)+'[color]green',zNow()+'[color]green'],
    [' BLK TIME','FLT TIME '],[blk+'[color]green',flt+'[color]green'],[' FUEL REM','LDG PILOT '],['   '+fobT()+'[color]green','-------'],['',''],['*AUTOLAND <{small}N{end}>[color]cyan'],['','ADVISORY '],['<AOC MENU']])},
 lsk(s,n){if(s+n==='L6')return go('AOCMENU');return noMsg()},arrow(){go('AOCINIT')}};
function dlDur(a,b){const m=x=>+x.slice(0,2)*60+ +x.slice(2,4);let d=m(b)-m(a);if(d<0)d+=1440;return String(Math.floor(d/60)).padStart(2,'0')+String(d%60).padStart(2,'0')}
/* OUT (moving off the stand), OFF (airborne), ON (touchdown), IN (stopped after landing) */
setInterval(()=>{if(typeof FL==='undefined'||!FL.active)return;const t=DL().times,gs=FL.gs||0;
  if(!t.out&&FL.ground&&gs>3&&!t.off)t.out=zNow();if(!t.off&&!FL.ground)t.off=zNow();if(t.off&&!t.on&&FL.ground)t.on=zNow();if(t.on&&!t.in&&FL.ground&&gs<1)t.in=zNow()},1000);

/* AOC WEATHER REQUEST (CDUAocRequestsWeather): METAR or TAF for up to 4 airports (FROM, TO, ALTN managed in cyan), live from
   CheckWX with the app's key; the report arrives in AOC RCVD MSGS */
function dlAocIn(type,from,text,extra){const m={id:dlId++,type,from,t:zNow(),text,lines:mcWrap(text),read:false,...(extra||{})};DL().aocIn.unshift(m);dlNotify('AOC MSG RECEIVED',['AOCRCVD','AOCMSG']);return m}
function dlAocOut(type,to,text){const m={id:dlId++,type,to,t:zNow(),text,lines:mcWrap(text)};DL().aocOut.unshift(m);return m}
async function dlFetchWx(kind,icaos){const key=wxKey();if(!key)throw new Error('NO KEY');
  const r=await fetch('https://api.checkwx.com/v2/'+kind+'/'+icaos.join(',')+'?x-api-key='+encodeURIComponent(key));const j=await r.json();return(j&&j.data)||[]}
P.AOCWX={render(){const d=DL(),w=d.wx||(d.wx={type:0,ap:[orig()||'',destId()||'',I().altn||'',''],man:[false,false,false,false],st:''});
  const ap=w.ap.map((a,i)=>a?a+(w.man[i]?'[color]green':'[color]cyan'):'[ ][color]green'),send=w.ap.some(Boolean)&&w.st!=='SENDING'?'SEND*[color]cyan':'SEND [color]cyan';
  mcT([['AOC WEATHER REQUEST'],[' WX TYPE','AIRPORTS '],[`↓${['METAR','TAF'][w.type]}[color]cyan`,ap[0]],[''],['',ap[1]],[''],['',ap[2]],[''],['',ap[3]],[''],[''],['AOC MENU',`${w.st} `],['<RETURN',send]])},
 lsk(s,n){const k=s+n,w=DL().wx,v=spv();if(!w)return;
  if(k==='L1'){w.type=(w.type+1)%2;return}if(k==='L6')return go('AOCMENU');
  if(s==='R'&&n<=4){if(isClr()){w.ap[n-1]='';return ok()}if(!v)return;if(!/^[A-Z0-9]{4}$/.test(v))return err('FORMAT ERROR');w.ap[n-1]=v;w.man[n-1]=true;return ok()}
  if(k==='R6'){const ic=w.ap.filter(Boolean);if(!ic.length)return err('NO AIRPORT SPECIFIED');if(w.st==='SENDING')return;
    if(!wxKey())return err('NO CHECKWX KEY');w.st='SENDING';const kind=['metar','taf'][w.type],lbl=['METAR','TAF'][w.type];
    setTimeout(()=>{w.st='SENT';render()},700);
    dlFetchWx(kind,ic).then(L=>{const txt=ic.map(id=>{const raw=L.find(x=>typeof x==='string'&&x.trim().split(/\s+/).includes(id));
        if(raw&&kind==='metar'&&WX.metar)WX.metar[id]=metarParse(raw);return lbl+' '+id+'\n'+(raw?raw.replace(/^(METAR|SPECI|TAF)\s+/,'').trim():'NO REPORT AVAILABLE')}).join('\n\n');
      dlAocIn('WEATHER','AOC',txt,{wx:true});w.st='';render()}).catch(()=>{w.st='FAILED';err('COM UNAVAILABLE');render()});return}
  return noMsg()}};

/* AOC ATIS REQUEST (CDUAocRequestsAtis): ARRIVAL / DEPARTURE / ENROUTE, MCDU or PRINTER; the ATIS is made from the airport's METAR */
function atisLetter(id){const h=new Date().getUTCHours();return String.fromCharCode(65+((h+id.charCodeAt(0)+id.charCodeAt(3))%26))}
function atisRwy(id,m){const a=DB.apt[id]||(typeof OA_APT!=='undefined'?OA_APT[id]:null);if(!a||!a.rwy)return null;const wd=m&&m.wind&&m.wind.dir!=null?m.wind.dir:null;
  const L=Object.entries(a.rwy).map(([r,x])=>({r,x,h:wd==null?0:Math.cos((((x.crs??+r.slice(0,2)*10)-wd)+540)%360-180)*Math.PI/180}));L.sort((p,q)=>q.h-p.h);return L[0]}
function atisText(id,type,m){const pl=S.active,r0=atisRwy(id,m),r=!(m&&m.wind&&m.wind.dir!=null)&&pl&&type!=='DEP'&&id===destId()&&pl.appr?{r:(pl.appr.match(/\d{2}[LRC]?/)||[])[0]||(r0&&r0.r)}:!(m&&m.wind&&m.wind.dir!=null)&&pl&&type==='DEP'&&id===orig()&&pl.rwy?{r:pl.rwy}:r0,ap=Object.keys((APPRS&&APPRS[id])||{}),rw=r?r.r:null,ap1=rw?ap.find(k=>/^ILS/.test(k)&&k.includes(rw))||ap.find(k=>k.includes(rw)):null;
  const w=m&&m.wind?(m.wind.vrb?'VRB':String(m.wind.dir).padStart(3,'0'))+'/'+m.wind.spd+(m.wind.gust?'G'+m.wind.gust:'')+'KT':'NOT AVBL';
  return `${id} ${type} ATIS ${atisLetter(id)} ${m&&m.time?m.time:zNow()+'Z'}\n`+(type==='DEP'?`DEP RWY ${rw||'---'}\n`:`EXPECT ${ap1?ap1.replace(/^(ILS|VOR|LOC|RNAV|RNP)/,'$1 APCH '):'APCH'} RWY ${rw||'---'}\n`)+
    `WIND ${w} VIS ${m&&m.vis?m.vis.toUpperCase().replace(' OR MORE','+'):'---'}\n`+(m&&m.wx&&m.wx.length?m.wx.join(' ')+'\n':'')+(m&&m.clouds&&m.clouds.length?m.clouds.join(' ').toUpperCase()+'\n':'')+
    `T ${m&&m.temp!=null?m.temp:'--'} DP ${m&&m.dew!=null?m.dew:'--'} QNH ${m&&m.qnh?m.qnh:'----'}\nACK INFO ${atisLetter(id)} ON FIRST CONTACT`}
async function atisGet(id){let m=WX.metar&&WX.metar[id];if(wxKey()){try{const L=await dlFetchWx('metar',[id]);const raw=L.find(x=>typeof x==='string'&&x.includes(id));if(raw){m=metarParse(raw);WX.metar[id]=m}}catch(e){}}return m||null}
P.AOCATIS={render(){const d=DL(),a=d.atisA||(d.atisA={type:flying()?'ARR':'DEP',sel:flying()?(destId()||''):(orig()||''),man:false,fmt:1,st:''});
  const ar=a.type==='ARR'?'ARRIVAL[color]cyan':'{ARRIVAL[color]cyan',dp=a.type==='DEP'?'DEPARTURE[color]cyan':'{DEPARTURE[color]cyan',en=a.type==='ENR'?'ENROUTE[color]cyan':'ENROUTE}[color]cyan';
  const send=a.sel&&a.st!=='SENDING'?'SEND*[color]cyan':'SEND [color]cyan';
  mcT([['AOC ATIS REQUEST'],[' AIRPORT','↓FORMAT FOR '],[(a.sel?(a.man?a.sel:'{small}'+a.sel+'{end}'):'[ ]')+'[color]cyan',a.fmt?'MCDU*[color]cyan':'PRINTER*[color]cyan'],['','','-------SELECT ONE-------'],
    [ar,en],[''],[dp],[''],[''],[''],[''],[' RETURN TO',`${a.st} `],['<AOC MENU',send]])},
 lsk(s,n){const k=s+n,a=DL().atisA,v=spv();if(!a)return;
  if(k==='L1'){if(isClr()){a.sel='';return ok()}if(!v)return;if(!/^[A-Z0-9]{4}$/.test(v))return err('FORMAT ERROR');a.sel=v;a.man=true;return ok()}
  if(k==='L2'){a.type='ARR';if(!a.man)a.sel=destId()||'';return}if(k==='L3'){a.type='DEP';if(!a.man)a.sel=orig()||'';return}if(k==='R2'){a.type='ENR';return}
  if(k==='R1'){a.fmt=(a.fmt+1)%2;return}if(k==='L6')return go('AOCMENU');
  if(k==='R6'){if(!a.sel)return err('NO AIRPORT SPECIFIED');a.st='SENDING';const id=a.sel,ty=a.type==='DEP'?'DEP':'ARR';
    setTimeout(()=>{a.st='SENT';render()},600);atisGet(id).then(m=>{dlAocIn('ATIS',id,atisText(id,ty,m),{atis:id});a.st='';render()});return}
  return noMsg()}};

/* AOC FREE TEXT (CDUAocFreeText): TO, network, 4 lines; SEND logs it in SENT MESSAGES, the company acknowledges */
P.AOCFREE={render(){const d=DL(),f=d.ft||(d.ft={to:'',l:['','','',''],net:0,st:''}),ok2=f.to&&f.l.some(Boolean)&&f.st!=='SENDING';
  const L=i=>[`${f.l[i]!==''?f.l[i]:'['}[color]cyan`,`${f.l[i]!==''?'':']'}[color]cyan`];
  mcT([['AOC FREE TEXT'],[' TO','NETWORK '],[f.to?f.to+'[color]cyan':'________[color]amber',`↓${['ALLSPACE','FREE'][f.net]}[color]cyan`],[''],L(0),[''],L(1),[''],L(2),[''],L(3),[' RETURN TO',`${f.st} `],['<AOC MENU',(ok2?'SEND*':'SEND')+'[color]cyan']])},
 lsk(s,n){const k=s+n,f=DL().ft,v=spv();if(!f)return;if(k==='L6')return go('AOCMENU');if(k==='R1'){f.net=(f.net+1)%2;return}
  if(k==='L1'){if(isClr()){f.to='';return ok()}if(!v)return;if(!/^[A-Z0-9]{1,8}$/.test(v))return err('FORMAT ERROR');f.to=v;return ok()}
  if(s==='L'&&n>=2&&n<=5){if(isClr()){f.l[n-2]='';return ok()}if(!v)return;f.l[n-2]=v;return ok()}
  if(k==='R6'){if(!(f.to&&f.l.some(Boolean)))return noMsg();const txt=f.l.filter(Boolean).join('\n');f.st='SENDING';
    setTimeout(()=>{dlAocOut('FREETEXT',f.to,txt);const to=f.to;f.st='SENT';d2(()=>dlAocIn('FREETEXT',to,'MSG RCVD. THANK YOU'),6000);render()},800);return}return noMsg()}};
const d2=(fn,ms)=>setTimeout(()=>{fn();if(typeof render==='function')render()},ms);
const dlType=m=>({WEATHER:'WEATHER',ATIS:'ATIS',FREETEXT:'FREE TEXT',INIT:'INIT DATA'}[m.type]||m.type);
function msgList(title,L,pg,openPg,back,outgoing){const t=[[title]];for(let i=0;i<5;i++){const m=L[i+5*pg];
    t.push(m?[`${m.t} ${outgoing?'TO':'FROM'} ${outgoing?m.to:m.from}[color]green`,!outgoing&&!m.read?'NEW[color]green':'']:['']);t.push(m?['<'+dlType(m)]:[i===0?'NO MESSAGES':''])}
  t.push([' AOC MENU']);t.push(['<RETURN']);mcT(t)}
P.AOCRCVD={render(){const L=DL().aocIn,pg=S.aocPg||0;msgList('AOC RCVD MSGS',L,pg)},
 lsk(s,n){const L=DL().aocIn,pg=S.aocPg||0;if(s+n==='L6')return go('AOCMENU');const m=L[n-1+5*pg];if(s==='L'&&m){if(isClr()){L.splice(L.indexOf(m),1);return ok()}S.aocMsg={L:'aocIn',i:L.indexOf(m),off:0};return go('AOCMSG')}},
 arrow(d){S.aocPg=Math.max(0,Math.min(Math.floor((DL().aocIn.length-1)/5),(S.aocPg||0)+d))}};
P.AOCSENT={render(){msgList('AOC SENT MSGS',DL().aocOut,S.aocSPg||0,null,null,true)},
 lsk(s,n){const L=DL().aocOut,pg=S.aocSPg||0;if(s+n==='L6')return go('AOCMENU');const m=L[n-1+5*pg];if(s==='L'&&m){if(isClr()){L.splice(L.indexOf(m),1);return ok()}S.aocMsg={L:'aocOut',i:L.indexOf(m),off:0};return go('AOCMSG')}},
 arrow(d){S.aocSPg=Math.max(0,Math.min(Math.floor((DL().aocOut.length-1)/5),(S.aocSPg||0)+d))}};
/* AOC MSG DISPLAY (CDUAocRequestsMessage): 9 lines alternating small / large, ↑↓ scroll, ← → the other messages */
P.AOCMSG={render(){const q=S.aocMsg,L=DL()[q.L],m=L[q.i];if(!m)return go(q.L==='aocIn'?'AOCRCVD':'AOCSENT');if(q.L==='aocIn')m.read=true;
  const ln=m.lines,o=q.off,g=j=>ln[o+j]||'';const out=q.L==='aocOut';
  mcT([[out?'AOC SENT MSG':'AOC MSG DISPLAY'],[`${m.t} ${out?'TO':'FROM'} ${out?m.to:m.from}[color]green`,`${q.i+1}/${L.length}${L.length>1?' {}':''}`],
    [`{small}${g(0)}{end}`],[g(1)],[`{small}${g(2)}{end}`],[g(3)],[`{small}${g(4)}{end}`],[g(5)],[`{small}${g(6)}{end}`],[g(7)],[`{small}${g(8)}{end}`],[out?' SENT MSGS':' RCVD MSGS'],['<RETURN','PRINT*[color]cyan']])},
 lsk(s,n){const q=S.aocMsg;if(s+n==='L6')return go(q.L==='aocIn'?'AOCRCVD':'AOCSENT');if(s+n==='R6')return err('PRINTER NOT AVAIL');return noMsg()},
 arrow(d){const q=S.aocMsg,L=DL()[q.L];q.i=Math.max(0,Math.min(L.length-1,q.i+d));q.off=0},
 slew(d){const q=S.aocMsg,m=DL()[q.L][q.i];if(!m)return;q.off=Math.max(0,Math.min(Math.max(0,m.lines.length-9),q.off-d))}};

/* =================================== ATC (CPDLC) ======================================== */
/* the simulated centre: logon in a few seconds, then every request is answered (most approved, some UNABLE) */
const ATCC=()=>DL().atc;
function atcRec(dir,text,extra){const m={id:dlId++,dir,t:zNow(),text,lines:mcWrap(text),st:dir==='UP'?'OPEN':'SENT',...(extra||{})};ATCC().rec.unshift(m);return m}
function atcUp(text,resp){const m=atcRec('UP',text,{resp:resp||'WU'});if(m.resp==='N')m.st='CLOSED';dlNotify('ATC MSG',['ATCREC','ATCMSG']);return m}
function atcSend(req,lines,answer){const a=ATCC();if(!a.cur)return err('NO ATC CONNECTION'),false;const txt=lines.filter(Boolean).join('\n');atcRec('DN',txt);
  d2(()=>{const r=answer();if(r)atcUp(r[0],r[1])},4000+Math.random()*6000);ok();return true}
const yes=()=>Math.random()<0.8;
const flTxt=v=>/^FL/.test(v)?v:v;
function altIn(v){if(/^FL\d{2,3}$/.test(v))return'FL'+v.slice(2).padStart(3,'0');if(/^\d{2,3}$/.test(v)&&+v<=410)return'FL'+v.padStart(3,'0');if(/^\d{4,5}$/.test(v))return v+'FT';return null}
function spdIn(v){if(/^\d{2,3}$/.test(v)&&+v>=70&&+v<=350)return v+'KT';if(/^\.?\d{2}$/.test(v)||/^M?\.\d{2}$/.test(v))return'M.'+v.replace(/^M?\.?/,'');return null}
const fieldTxt=(v,ph)=>v?v+'[color]cyan':(ph||'[   ]')+'[color]cyan';
/* the request pages share: ALL FIELDS ERASE, ADD TEXT, XFR TO DCDU (here it sends) */
function reqFoot(t,can,back){t[9]=[' ALL FIELDS'];t[10]=[can?'*ERASE':' ERASE',can?'ADD TEXT>':'ADD TEXT '];t[11]=[' '+back,'XFR TO [color]cyan'];t[12]=['<RETURN',can?'DCDU*[color]cyan':'DCDU [color]cyan'];return t}
function reqPage(o){return{render(){const d=S[o.key]||(S[o.key]=o.init());mcT(reqFoot(o.rows(d),o.can(d),o.backT))},
  lsk(s,n){const k=s+n,d=S[o.key]||(S[o.key]=o.init()),v=spv();if(k==='L6')return go(o.back);
    if(k==='L5'){if(!o.can(d))return;S[o.key]=o.init();return ok()}if(k==='R5'){if(!o.can(d))return;S.atcTextFrom={key:o.key,page:S.page,lines:o.msg(d)};return go('ATCTEXT')}
    if(k==='R6'){if(!o.can(d))return;if(atcSend(o.key,o.msg(d),()=>o.answer(d)))S[o.key]=o.init();return}
    const f=o.fields[k];if(!f)return noMsg();if(isClr()){d[f.k]=f.tog?false:null;return ok()}if(f.tog){if(v)return noMsg();if(f.excl)f.excl.forEach(x=>d[x]=x==='climb'||x==='descend'?d[x]:false);d[f.k]=!d[f.k];return}
    if(!v)return;const x=f.parse(v);if(x==null)return err('FORMAT ERROR');d[f.k]=x;if(f.clear)f.clear.forEach(c=>d[c]=null);return ok()},arrow:o.arrow}}

P.ATCMENU={render(){const a=ATCC();mcT([['ATC MENU'],[''],['<FLIGHT REQ',a.cur?'USUAL REQ>':''],[''],['<GROUND REQ','D-ATIS>'],[''],['<MSG RECORD','REPORTS>'],[''],[a.cur?'<MONITORED MSG':'',''],[''],['<CONNECTION'],[' ATSU DLK'],['<RETURN','EMER MENU>[color]amber']])},
 lsk(s,n){const k=s+n,a=ATCC();const t={L1:'ATCFLTREQ',L2:'ATCGND',L3:'ATCREC',L5:'ATCCONN',L6:'ATSU',R2:'ATCATIS',R3:'ATCREPORTS',R6:'ATCEMER'}[k];if(t)return go(t);
  if(k==='R1'&&a.cur)return go('ATCUSUAL');if(k==='L4'&&a.cur)return go('ATCMON');return noMsg()}};
P.ATCCONN={render(){mcT([[' CONNECTION'],[''],['<NOTIFICATION'],[''],[''],[' CONNECTION'],['<STATUS'],[''],[''],['','MAX UPLINK '],['','DELAY>'],[' ATC MENU'],['<RETURN']])},
 lsk(s,n){return go({L1:'ATCNOTIF',L3:'ATCSTAT',R5:'ATCDELAY',L6:'ATCMENU'}[s+n]||S.page)}};
/* NOTIFICATION (CDUAtcConnectionNotification): ATC FLT NBR from INIT, the centre (4 letters), NOTIFY*; the centre connects in ~5 s */
P.ATCNOTIF={render(){const a=ATCC(),fl=I().flt,st=a.notifState;
  const ctr=a.notif?a.notif+'[color]cyan':'____[color]amber',btn=a.notif&&st===0?'NOTIFY*[color]cyan':st===1?'NOTIFYING[color]green':'';
  mcT([['NOTIFICATION'],[' ATC FLT NBR'],[fl?fl+'[color]green':'--------[color]white'],[' ATC CENTER',st===2?'NOTIFIED ':''],[ctr,btn,'---------'],[''],[''],[''],
    [st===2?`NOTIFIED TO ${a.notif} AT ${a.notifT}[color]green`:''],[st===2&&!a.cur?'WAITING FOR CONNECTION[color]green':''],[''],[' CONNECTION','CONNECTION '],['<RETURN','STATUS>']])},
 lsk(s,n){const k=s+n,a=ATCC(),v=spv();if(k==='L6')return go('ATCCONN');if(k==='R6')return go('ATCSTAT');
  if(k==='L2'){if(isClr()){a.notif='';a.notifState=0;return ok()}if(!v)return;if(!/^[A-Z0-9]{4}$/.test(v))return err('FORMAT ERROR');if(!I().flt)return err('FLT NBR MISSING');a.notif=v;a.notifState=0;return ok()}
  if(k==='R2'&&a.notif&&a.notifState===0){a.notifState=1;d2(()=>{a.notifState=2;a.notifT=zNow();d2(()=>{if(a.notifState!==2)return;if(a.cur)a.next=a.notif;else a.cur=a.notif;atcUp('CONNECTED TO '+a.notif+'\nCURRENT ATC UNIT '+a.notif,'N')},4000)},2500);return}
  return noMsg()}};
P.ATCSTAT={render(){const a=ATCC();mcT([['CONNECTION STATUS'],[' ACTIVE ATC'],[a.cur?a.cur+'[color]green':'----'],[' NEXT ATC',a.cur?(a.discConf?'CONFIRM ':'ALL ATC '):''],
  [a.next?a.next+'[color]green':'----',a.cur?(a.discConf?'DISCONNECT*[color]amber':'DISCONNECT*[color]cyan'):''],[''],[''],['-----ADS-C: ARMED------'],[' SET OFF[color]inop'],[''],['','ADS-C DETAIL>[color]inop'],[' CONNECTION',''],['<RETURN','NOTIFICATION>']])},
 lsk(s,n){const k=s+n,a=ATCC();if(k==='L6')return go('ATCCONN');if(k==='R6')return go('ATCNOTIF');
  if(k==='R2'){if(!a.cur)return err('NO ACTIVE ATC');if(!a.discConf){a.discConf=true;return}a.discConf=false;atcRec('DN','LOGOFF');a.cur='';a.next='';a.notif='';a.notifState=0;return}return noMsg()}};
P.ATCDELAY={render(){const a=ATCC();mcT([['MAX UPLINK DELAY'],[''],[''],['MODIFY ONLY ON DEMAND OF'],[`ACTIVE ATC : {green}${a.cur||'----'}{end}`],[''],[''],[' MAX UPLINK DELAY'],[a.delay?a.delay+' S[color]cyan':'NONE[color]cyan'],[''],[''],[' ATC MENU'],['<RETURN']])},
 lsk(s,n){const k=s+n,a=ATCC(),v=spv();if(k==='L6')return go('ATCMENU');if(k==='L4'){if(!a.cur)return err('NO ACTIVE ATC');if(isClr()){a.delay=null;return ok()}
  if(!/^[0-9]{3}S?$/.test(v||''))return err('FORMAT ERROR');const x=+v.replace('S','');if(x<5||x>999)return err('ENTRY OUT OF RANGE');a.delay=x;return ok()}return noMsg()}};

P.ATCFLTREQ={render(){mcT([['FLIGHT REQ'],[''],['<LATERAL','VERTICAL>'],[''],['<SPEED','CONTACT>'],[''],['<PROCEDURE','OCEANIC>'],[''],['<FREE TEXT'],[''],['','CLEARANCE>'],[' ATC MENU'],['<RETURN']])},
 lsk(s,n){return go({L1:'ATCLAT',R1:'ATCVERT',L2:'ATCSPD',R2:'ATCCONTACT',L3:'ATCPROC',R3:'ATCOCEAN',L4:'ATCTEXT',R5:'ATCGND',L6:'ATCMENU'}[s+n]||S.page)}};

/* the requests: text as FANS-A downlinks, and the centre's answer */
P.ATCVERT=reqPage({key:'rqVert',back:'ATCFLTREQ',backT:'FLIGHT REQ',init:()=>({climb:null,descend:null,alt:null,reqDes:false,blkLo:null,blkHi:null,crz:null}),
  can:d=>!!(d.climb||d.descend||d.alt||d.reqDes||d.blkLo||d.crz),
  rows:d=>[['ATC VERT REQ','1','2'],[' CLB TO','DES TO '],[fieldTxt(d.climb),fieldTxt(d.descend)],[' ALT',d.reqDes?'REQUEST [color]cyan':'REQUEST '],[fieldTxt(d.alt),d.reqDes?'DESCENT [color]cyan':'DESCENT{cyan}}{end}'],
    [' BLOCK ALT/ALT'],[d.blkLo?d.blkLo+'/'+d.blkHi+'[color]cyan':'[   ]/[   ][color]cyan'],[' CRUISE CLB TO'],[fieldTxt(d.crz)],[''],[''],[''],['']],
  fields:{L1:{k:'climb',parse:altIn,clear:['descend']},R1:{k:'descend',parse:altIn,clear:['climb']},L2:{k:'alt',parse:altIn},R2:{k:'reqDes',tog:true},
    L3:{k:'blkLo',parse:v=>{const m=v.split('/');const a=altIn(m[0]||''),b=altIn(m[1]||'');if(!a||!b)return null;S.rqVert.blkHi=b;return a}},L4:{k:'crz',parse:altIn}},
  msg:d=>[d.climb&&'REQUEST CLIMB TO '+d.climb,d.descend&&'REQUEST DESCENT TO '+d.descend,d.alt&&'REQUEST '+d.alt,d.reqDes&&'REQUEST DESCENT',d.blkLo&&'REQUEST BLOCK '+d.blkLo+' TO '+d.blkHi,d.crz&&'REQUEST CRUISE CLIMB TO '+d.crz],
  answer:d=>{const x=d.climb||d.descend||d.alt||d.crz;if(!yes())return['UNABLE DUE TRAFFIC','R'];if(d.reqDes&&!x)return['WHEN READY DESCEND TO FL'+String(Math.max(100,Math.floor((FL.alt-4000)/1000)*10)).padStart(3,'0'),'WU'];
    if(d.blkLo)return['MAINTAIN BLOCK '+d.blkLo+' TO '+d.blkHi,'WU'];return[(d.climb||d.crz?'CLIMB TO AND MAINTAIN ':d.descend?'DESCEND TO AND MAINTAIN ':'MAINTAIN ')+x,'WU']},
  arrow:()=>go('ATCVERT2')});
P.ATCVERT2=reqPage({key:'rqVert2',back:'ATCFLTREQ',backT:'FLIGHT REQ',init:()=>({whenHigher:false,whenLower:false,dueWx:false,dueAc:false}),
  can:d=>!!(d.whenHigher||d.whenLower),
  rows:d=>[['ATC VERT REQ','2','2'],[' WHEN CAN WE EXPECT'],[(d.whenHigher?'*':'{')+'HIGHER ALT[color]cyan'],[' WHEN CAN WE EXPECT'],[(d.whenLower?'*':'{')+'LOWER ALT[color]cyan'],
    [''],[d.dueWx?'*DUE TO WEATHER[color]cyan':'{DUE TO WEATHER[color]cyan'],[''],[d.dueAc?'*DUE TO A/C PERFORMANCE[color]cyan':'{DUE TO A/C PERFORMANCE[color]cyan'],[''],[''],[''],['']],
  fields:{L1:{k:'whenHigher',tog:true},L2:{k:'whenLower',tog:true},L3:{k:'dueWx',tog:true},L4:{k:'dueAc',tog:true}},
  msg:d=>[d.whenHigher&&'WHEN CAN WE EXPECT HIGHER ALT',d.whenLower&&'WHEN CAN WE EXPECT LOWER ALT',d.dueWx&&'DUE TO WEATHER',d.dueAc&&'DUE TO AIRCRAFT PERFORMANCE'],
  answer:d=>['EXPECT '+(d.whenHigher?'HIGHER':'LOWER')+' ALT AT '+String((new Date().getUTCHours()*100+new Date().getUTCMinutes()+15)%2400).padStart(4,'0')+'Z','R'],
  arrow:()=>go('ATCVERT')});
P.ATCLAT=reqPage({key:'rqLat',back:'ATCFLTREQ',backT:'FLIGHT REQ',init:()=>({dir:null,hdg:null,off:null,trk:null,wx:null}),
  can:d=>!!(d.dir||d.hdg||d.off||d.trk||d.wx),
  rows:d=>[['ATC LAT REQ','1','2'],[' DIR TO[color]white'],[fieldTxt(d.dir,'[     ]')],[' HDG','OFFSET '],[fieldTxt(d.hdg),`{cyan}${d.off||'[  ]'}{end}`],[' GND TRK','WX DEV '],[fieldTxt(d.trk),fieldTxt(d.wx,'[  ]')],[''],[''],[''],[''],[''],['']],
  fields:{L1:{k:'dir',parse:v=>/^[A-Z0-9]{2,7}$/.test(v)?v:null},L2:{k:'hdg',parse:v=>/^\d{1,3}$/.test(v)&&+v<=360?String(+v).padStart(3,'0'):null},
    R2:{k:'off',parse:v=>/^[LR]\d{1,3}$/.test(v)?v[0]+String(+v.slice(1))+'NM':(/^\d{1,3}[LR]$/.test(v)?v.slice(-1)+String(+v.slice(0,-1))+'NM':null)},
    L3:{k:'trk',parse:v=>/^\d{1,3}$/.test(v)&&+v<=360?String(+v).padStart(3,'0'):null},R3:{k:'wx',parse:v=>/^[LR]\d{1,3}$/.test(v)?v[0]+String(+v.slice(1))+'NM':null}},
  msg:d=>[d.dir&&'REQUEST DIRECT TO '+d.dir,d.hdg&&'REQUEST HEADING '+d.hdg,d.off&&'REQUEST OFFSET '+d.off.slice(1)+' '+(d.off[0]==='L'?'LEFT':'RIGHT')+' OF ROUTE',d.trk&&'REQUEST GROUND TRACK '+d.trk,d.wx&&'REQUEST WEATHER DEVIATION UP TO '+d.wx.slice(1)+' '+(d.wx[0]==='L'?'LEFT':'RIGHT')+' OF ROUTE'],
  answer:d=>!yes()?['UNABLE','R']:d.dir?['PROCEED DIRECT TO '+d.dir,'WU']:d.hdg?['FLY HEADING '+d.hdg,'WU']:d.off?['OFFSET '+d.off.slice(1)+' '+(d.off[0]==='L'?'LEFT':'RIGHT')+' OF ROUTE','WU']:d.trk?['FLY GROUND TRACK '+d.trk,'WU']:['DEVIATION UP TO '+d.wx.slice(1)+' '+(d.wx[0]==='L'?'LEFT':'RIGHT')+' OF ROUTE AUTHORIZED','WU'],
  arrow:()=>go('ATCLAT2')});
P.ATCLAT2=reqPage({key:'rqLat2',back:'ATCFLTREQ',backT:'FLIGHT REQ',init:()=>({backOn:false,dueWx:false}),can:d=>!!d.backOn,
  rows:d=>[['ATC LAT REQ','2','2'],[''],[d.backOn?'*WHEN CAN WE EXPECT BACK ON ROUTE[color]cyan':'{WHEN CAN WE EXPECT[color]cyan'],[d.backOn?'':'  BACK ON ROUTE[color]cyan'],[''],[''],[d.dueWx?'*DUE TO WEATHER[color]cyan':'{DUE TO WEATHER[color]cyan'],[''],[''],[''],[''],[''],['']],
  fields:{L1:{k:'backOn',tog:true},L3:{k:'dueWx',tog:true}},msg:d=>['WHEN CAN WE EXPECT BACK ON ROUTE',d.dueWx&&'DUE TO WEATHER'],answer:()=>['EXPECT BACK ON ROUTE BY NEXT WAYPOINT','R'],arrow:()=>go('ATCLAT')});
P.ATCSPD=reqPage({key:'rqSpd',back:'ATCFLTREQ',backT:'FLIGHT REQ',init:()=>({spd:null,when:null}),can:d=>!!(d.spd||d.when),
  rows:d=>[['ATC SPEED REQ'],[' SPEED[color]white'],[fieldTxt(d.spd)],[' WHEN CAN WE EXPECT SPD'],[fieldTxt(d.when)],[''],[''],[''],[''],[''],[''],[''],['']],
  fields:{L1:{k:'spd',parse:spdIn},L2:{k:'when',parse:spdIn}},msg:d=>[d.spd&&'REQUEST '+d.spd,d.when&&'WHEN CAN WE EXPECT '+d.when],
  answer:d=>d.spd?(yes()?['MAINTAIN '+d.spd,'WU']:['UNABLE DUE TRAFFIC','R']):['EXPECT '+d.when+' AT NEXT WAYPOINT','R']});
P.ATCPROC=reqPage({key:'rqProc',back:'ATCFLTREQ',backT:'FLIGHT REQ',init:()=>({sid:null,sidT:null,star:null,starT:null}),can:d=>!!(d.sid||d.star),
  rows:d=>[['PROCEDURE REQ'],[' SID--------------TRANS '],[fieldTxt(d.sid,'[     ]'),fieldTxt(d.sidT,'[     ]')],[' STAR---------------VIA '],[fieldTxt(d.star,'[     ]'),fieldTxt(d.starT,'[     ]')],[''],[''],[''],[''],[''],[''],[''],['']],
  fields:{L1:{k:'sid',parse:v=>/^[A-Z0-9]{2,7}$/.test(v)?v:null},R1:{k:'sidT',parse:v=>/^[A-Z0-9]{2,7}$/.test(v)?v:null},L2:{k:'star',parse:v=>/^[A-Z0-9]{2,7}$/.test(v)?v:null},R2:{k:'starT',parse:v=>/^[A-Z0-9]{2,7}$/.test(v)?v:null}},
  msg:d=>[d.sid&&'REQUEST '+d.sid+(d.sidT?' '+d.sidT:'')+' DEPARTURE',d.star&&'REQUEST '+d.star+(d.starT?' '+d.starT:'')+' ARRIVAL'],
  answer:d=>yes()?['CLEARED '+(d.sid?d.sid+' DEPARTURE':d.star+' ARRIVAL'),'WU']:['UNABLE','R']});
P.ATCCONTACT=reqPage({key:'rqCont',back:'ATCFLTREQ',backT:'FLIGHT REQ',init:()=>({voice:null}),can:d=>!!d.voice,
  rows:d=>[['CONTACT REQ'],[' VOICE CONTACT'],[fieldTxt(d.voice,'[   .  ]')],[''],[''],[''],[''],[''],[''],[''],[''],[''],['']],
  fields:{L1:{k:'voice',parse:v=>/^1[1-3]\d\.\d{1,3}$/.test(v)?(+v).toFixed(3):null}},msg:d=>['REQUEST VOICE CONTACT '+d.voice],answer:d=>['CONTACT '+(ATCC().cur||'ATC')+' '+d.voice,'WU']});
P.ATCUSUAL=reqPage({key:'rqUsual',back:'ATCMENU',backT:'ATC MENU',init:()=>({dir:null,spd:null,hdg:null,wx:null,climb:null,descend:null,dueWx:false,reqDes:false}),
  can:d=>!!(d.dir||d.spd||d.hdg||d.wx||d.climb||d.descend||d.reqDes),
  rows:d=>[['USUAL REQ'],[' DIR TO','SPEED '],[fieldTxt(d.dir,'[     ]'),fieldTxt(d.spd)],[' HDG','WX DEV '],[fieldTxt(d.hdg),fieldTxt(d.wx,'[  ]')],[' CLB TO','DES TO '],[fieldTxt(d.climb),fieldTxt(d.descend)],
    [d.dueWx?' DUE TO[color]cyan':' DUE TO',d.reqDes?'REQUEST [color]cyan':'REQUEST '],[d.dueWx?'WEATHER[color]cyan':'{WEATHER[color]cyan',d.reqDes?'DESCENT [color]cyan':'DESCENT}[color]cyan'],[''],[''],[''],['']],
  fields:{L1:{k:'dir',parse:v=>/^[A-Z0-9]{2,7}$/.test(v)?v:null},R1:{k:'spd',parse:spdIn},L2:{k:'hdg',parse:v=>/^\d{1,3}$/.test(v)&&+v<=360?String(+v).padStart(3,'0'):null},
    R2:{k:'wx',parse:v=>/^[LR]\d{1,3}$/.test(v)?v[0]+String(+v.slice(1))+'NM':null},L3:{k:'climb',parse:altIn,clear:['descend']},R3:{k:'descend',parse:altIn,clear:['climb']},L4:{k:'dueWx',tog:true},R4:{k:'reqDes',tog:true}},
  msg:d=>[d.dir&&'REQUEST DIRECT TO '+d.dir,d.spd&&'REQUEST '+d.spd,d.hdg&&'REQUEST HEADING '+d.hdg,d.wx&&'REQUEST WEATHER DEVIATION UP TO '+d.wx.slice(1)+' '+(d.wx[0]==='L'?'LEFT':'RIGHT')+' OF ROUTE',
    d.climb&&'REQUEST CLIMB TO '+d.climb,d.descend&&'REQUEST DESCENT TO '+d.descend,d.reqDes&&'REQUEST DESCENT',d.dueWx&&'DUE TO WEATHER'],
  answer:d=>!yes()?['UNABLE DUE TRAFFIC','R']:d.climb?['CLIMB TO AND MAINTAIN '+d.climb,'WU']:d.descend?['DESCEND TO AND MAINTAIN '+d.descend,'WU']:d.dir?['PROCEED DIRECT TO '+d.dir,'WU']:d.hdg?['FLY HEADING '+d.hdg,'WU']:d.spd?['MAINTAIN '+d.spd,'WU']:d.wx?['DEVIATION UP TO '+d.wx.slice(1)+' '+(d.wx[0]==='L'?'LEFT':'RIGHT')+' OF ROUTE AUTHORIZED','WU']:['WHEN READY DESCEND TO FL'+String(Math.max(100,Math.floor((FL.alt-4000)/1000)*10)).padStart(3,'0'),'WU']});
/* FREE TEXT (CDUAtcTextFansA): reason toggles and 4 free lines (page 2); with a request (ADD TEXT) the text goes with it */
P.ATCTEXT=reqPage({key:'rqText',back:'ATCFLTREQ',backT:'FLIGHT REQ',init:()=>({perf:false,disc:false,wx:false,turb:false,ice:false,ft:['','','','']}),
  can:d=>!!(d.perf||d.disc||d.wx||d.turb||d.ice||d.ft.some(Boolean)||S.atcTextFrom),
  rows:d=>{const tg=(x,a,b)=>x?['*'+a+'[color]cyan',b+'[color]cyan']:['{'+a+'[color]cyan',' '+b+'[color]cyan'];const p=tg(d.perf,'DUE TO A/C','PERFORMANCE'),c=tg(d.disc,'AT PILOTS','DISCRETION'),
      w=d.wx?['DUE TO*[color]cyan','WEATHER [color]cyan']:['DUE TO}[color]cyan','WEATHER [color]cyan'],t=d.turb?['DUE TO*[color]cyan','TURBULENCE [color]cyan']:['DUE TO}[color]cyan','TURBULENCE [color]cyan'],ic=d.ice?['DUE TO*[color]cyan','ICING [color]cyan']:['DUE TO}[color]cyan','ICING [color]cyan'];
    return[['FREE TEXT','1','2'],[' '+p[0].replace(/\[color\]cyan/,'')+'[color]cyan',w[0]],[p[1],w[1]],[' '+c[0].replace(/\[color\]cyan/,'')+'[color]cyan',t[0]],[c[1],t[1]],['',ic[0]],['',ic[1]],['-------FREE TEXT--------'],[d.ft[0]?d.ft[0]+'[color]cyan':'[                      ][color]cyan'],[''],[''],[''],['']]},
  fields:{L1:{k:'perf',tog:true},L2:{k:'disc',tog:true},R1:{k:'wx',tog:true},R2:{k:'turb',tog:true},R3:{k:'ice',tog:true},L4:{k:'ft0',parse:v=>{S.rqText.ft[0]=v;return true}}},
  msg:d=>[...(S.atcTextFrom?S.atcTextFrom.lines:[]),d.perf&&'DUE TO AIRCRAFT PERFORMANCE',d.disc&&'AT PILOTS DISCRETION',d.wx&&'DUE TO WEATHER',d.turb&&'DUE TO TURBULENCE',d.ice&&'DUE TO ICING',...d.ft],
  answer:()=>{const f=S.atcTextFrom;S.atcTextFrom=null;return f?['ROGER','R']:['ROGER','R']},arrow:()=>go('ATCTEXT2')});
P.ATCTEXT2={render(){const d=S.rqText||(S.rqText=P.ATCTEXT.lsk&&{perf:false,disc:false,wx:false,turb:false,ice:false,ft:['','','','']});
  mcT([['FREE TEXT','2','2'],[''],[d.ft[1]?d.ft[1]+'[color]cyan':'[                      ][color]cyan'],[''],[d.ft[2]?d.ft[2]+'[color]cyan':'[                      ][color]cyan'],[''],[d.ft[3]?d.ft[3]+'[color]cyan':'[                      ][color]cyan'],[''],[''],[''],[''],[' FLIGHT REQ'],['<RETURN']])},
 lsk(s,n){const d=S.rqText,v=spv();if(s+n==='L6')return go('ATCFLTREQ');if(s==='L'&&n<=3){if(isClr()){d.ft[n]='';return ok()}if(!v)return;d.ft[n]=v;return ok()}return noMsg()},arrow(){go('ATCTEXT')}};
/* GROUND REQ (CDUAtcClearanceReq) -> DEPART REQ (CDUAtcDepartReq); OCEANIC REQ */
P.ATCGND={render(){mcT([['GROUND REQ'],[''],['<DEPART REQ'],[''],[''],[''],[''],[''],[''],[''],[''],[' ATC MENU'],['<RETURN']])},lsk(s,n){return go({L1:'ATCDEPART',L6:'ATCMENU'}[s+n]||S.page)}};
P.ATCDEPART=reqPage({key:'rqDep',back:'ATCGND',backT:'GROUND REQ',init:()=>({stn:null,gate:null,atis:null,ft:''}),can:d=>!!(I().flt&&orig()&&destId()&&d.stn&&d.atis),
  rows:d=>[['DEPART REQ'],[' ATC FLT NBR','A/C TYPE '],[(I().flt||'--------')+'[color]green','{cyan}A20N{end}'],[' FROM/TO','STATION '],[(orig()||'----')+'/'+(destId()||'----')+'[color]green',d.stn?d.stn+'[color]cyan':'____[color]amber'],
    [' GATE','ATIS CODE '],[fieldTxt(d.gate,'[  ]'),d.atis?d.atis+'[color]cyan':'_[color]amber'],['-------FREE TEXT--------'],[d.ft?d.ft+'[color]cyan':'[                      ][color]cyan'],[''],[''],[''],['']],
  fields:{R2:{k:'stn',parse:v=>/^[A-Z0-9]{4}$/.test(v)?v:null},L3:{k:'gate',parse:v=>/^[A-Z0-9]{1,4}$/.test(v)?v:null},R3:{k:'atis',parse:v=>/^[A-Z]$/.test(v)?v:null},L4:{k:'ft',parse:v=>v}},
  msg:d=>['REQUEST DEPARTURE CLEARANCE',(I().flt||'')+' A20N '+orig()+'/'+destId(),d.gate&&'GATE '+d.gate,'ATIS '+d.atis,d.ft],
  answer:d=>{const p=S.active,sid=p&&p.sid?p.sid:'RADAR VECTORS';return['CLEARED TO '+destId()+' VIA '+sid+'\nCLIMB 6000FT SQUAWK '+String(1000+Math.floor(Math.random()*6000)).replace(/[89]/g,'7'),'WU']}});
P.ATCOCEAN=reqPage({key:'rqOcean',back:'ATCFLTREQ',backT:'FLIGHT REQ',init:()=>({stn:null,entry:null,time:null,mach:null,fl:null,ft:''}),can:d=>!!(d.stn&&d.entry&&d.time&&d.mach&&d.fl),
  rows:d=>[['OCEANIC REQ'],[' ATC FLT NBR','OCEAN ATC '],[(I().flt||'--------')+'[color]green',d.stn?d.stn+'[color]cyan':'____[color]amber'],[' ENTRY-POINT','AT TIME '],[d.entry?d.entry+'[color]cyan':'_______[color]amber',d.time?d.time+'[color]cyan':'____Z[color]amber'],
    [' REQ MACH','REQ FL '],[d.mach?d.mach+'[color]cyan':'___[color]amber',d.fl?d.fl+'[color]cyan':'_____[color]amber'],['-------FREE TEXT--------'],[d.ft?d.ft+'[color]cyan':'[                      ][color]cyan'],[''],[''],[''],['']],
  fields:{R1:{k:'stn',parse:v=>/^[A-Z0-9]{4}$/.test(v)?v:null},L2:{k:'entry',parse:v=>/^[A-Z0-9]{2,7}$/.test(v)?v:null},R2:{k:'time',parse:v=>/^\d{4}Z?$/.test(v)?v.slice(0,4)+'Z':null},
    L3:{k:'mach',parse:v=>/^\.?\d{2}$/.test(v)?'M.'+v.replace('.',''):null},R3:{k:'fl',parse:altIn},L4:{k:'ft',parse:v=>v}},
  msg:d=>['REQUEST OCEANIC CLEARANCE',(I().flt||'')+' ENTRY '+d.entry+' AT '+d.time,d.mach+' '+d.fl,d.ft],answer:d=>['CLEARED VIA FLIGHT PLANNED ROUTE\n'+d.mach+' '+d.fl,'WU']});
/* REPORTS (CDUAtcReports) and POSITION REPORT (last, present, next) */
P.ATCREPORTS=reqPage({key:'rqRep',back:'ATCMENU',backT:'ATC MENU',init:()=>({back:false,dev:null}),can:d=>!!(d.back||d.dev),
  rows:d=>[['REPORTS'],[''],[d.back?'*BACK ON ROUTE[color]cyan':'{BACK ON ROUTE[color]cyan'],[' DEVIATING'],[fieldTxt(d.dev,'[  ]')],[''],['<MANUAL POS REPORT'],[` AUTO POS REPORT: ${ATCC().autoPos?'ON':'OFF'}`],[`{cyan}*SET ${ATCC().autoPos?'OFF':'ON'}{end}`],[''],[''],[''],['']],
  fields:{L1:{k:'back',tog:true},L2:{k:'dev',parse:v=>/^[LR]\d{1,3}$/.test(v)?v[0]+String(+v.slice(1))+'NM':null}},
  msg:d=>[d.back&&'BACK ON ROUTE',d.dev&&'DEVIATING '+d.dev.slice(1)+' '+(d.dev[0]==='L'?'LEFT':'RIGHT')+' OF ROUTE'],answer:()=>['ROGER','R']});
{const r0=P.ATCREPORTS.lsk;P.ATCREPORTS.lsk=function(s,n){if(s+n==='L3')return go('ATCPOSREP');if(s+n==='L4'){ATCC().autoPos=!ATCC().autoPos;return}return r0.call(this,s,n)}}
function posRep(){const p=S.active,fi=FL.fromIx,l=p&&p.legs[fi],nx=p&&p.legs.slice(fi+1).find(x=>x.k==='wpt'),n2=nx&&p.legs.slice(p.legs.indexOf(nx)+1).find(x=>x.k==='wpt'),fa=v=>v>=Math.max(TA[orig()]||13000,1)?'FL'+String(Math.round(v/100)).padStart(3,'0'):Math.round(v)+'FT';
  return{ovhd:l&&l.id||'----',ovT:zNow()+'Z',alt:flying()?fa(FL.alt):'-----',to:nx&&nx.id||'----',toT:zNow()+'Z',next:n2&&n2.id||'----'}}
P.ATCPOSREP={render(){const r=posRep(),a=ATCC();mcT([['POSITION REPORT','1','1'],[' OVHD-----------UTC/ALT'],[`{cyan}${r.ovhd}{end}`,`{cyan}${r.ovT}/${r.alt}`],[' PPOS-----------UTC/ALT'],[(()=>{const p=acState().pos,f=(v,w,a,b)=>String(Math.floor(Math.abs(v))).padStart(w,'0')+String(Math.floor((Math.abs(v)%1)*60)).padStart(2,'0')+(v>=0?a:b);return f(p[0],2,'N','S')+f(p[1],3,'E','W')})()+'[color]green',zNow()+'Z/'+r.alt+'[color]green'],
  [' TO-----------------UTC'],[`{cyan}${r.to}{end}`,`{cyan}${r.toT}{end}`],[' NEXT'],[`{cyan}${r.next}{end}`],[' ALL FIELDS'],[' ERASE','ADD TEXT>'],[' ATC REPORTS','XFR TO [color]cyan'],['<RETURN',a.cur?'DCDU*[color]cyan':'DCDU [color]cyan']])},
 lsk(s,n){const k=s+n;if(k==='L6')return go('ATCREPORTS');if(k==='R6'){const r=posRep();atcSend('pos',['POSITION '+r.ovhd+' AT '+r.ovT+' '+r.alt,'ESTIMATING '+r.to+' AT '+r.toT,'NEXT '+r.next],()=>null);return}return noMsg()}};
/* EMERGENCY (CDUAtcEmergencyFansA): MAYDAY / PAN, descending to, souls and endurance, CANCEL EMERGENCY */
P.ATCEMER=reqPage({key:'rqEm',back:'ATCMENU',backT:'ATC MENU',init:()=>({mayday:false,pan:false,desc:null,pob:null,end:null,cancel:false}),can:d=>!!(d.mayday||d.pan||d.cancel),
  rows:d=>[['EMERGENCY[color]amber','1','2'],['','EMERG ADS-C:OFF '],[d.mayday?'*MAYDAY[color]amber':'{MAYDAY[color]amber','SET ON*[color]inop'],['','DESCENDING TO '],[d.pan?'*PANPAN[color]amber':'{PANPAN[color]amber',fieldTxt(d.desc)],
    [' POB','ENDURANCE '],[fieldTxt(d.pob,'[ ]'),fieldTxt(d.end,'[  ]')],[''],['',d.cancel?'CANCEL EMERGENCY*[color]cyan':'CANCEL EMERGENCY}[color]cyan'],[''],[''],[''],['']],
  fields:{L1:{k:'mayday',tog:true,excl:['pan','cancel']},L2:{k:'pan',tog:true,excl:['mayday','cancel']},R2:{k:'desc',parse:altIn},L3:{k:'pob',parse:v=>/^\d{1,3}$/.test(v)?v:null},R3:{k:'end',parse:v=>/^\d{1,2}H?\d{0,2}$/.test(v)?v:null},R4:{k:'cancel',tog:true,excl:['mayday','pan']}},
  msg:d=>d.cancel?['CANCEL EMERGENCY']:[d.mayday?'MAYDAY MAYDAY MAYDAY':'PAN PAN PAN',d.desc&&'DESCENDING TO '+d.desc,(d.pob||d.end)&&((d.end?d.end+' OF FUEL REMAINING ':'')+(d.pob?'AND '+d.pob+' SOULS ON BOARD':''))],
  answer:d=>[d.cancel?'ROGER':'ROGER MAYDAY\nCLEARED AS REQUIRED','R'],arrow:()=>go('ATCEMER2')});
P.ATCEMER2={render(){mcT([['EMERGENCY[color]amber','2','2'],[''],['{DIVERTING[color]cyan'],[''],['{OFFSETTING[color]cyan'],[''],[''],[''],[''],[''],[''],[' ATC MENU'],['<RETURN']])},lsk(s,n){if(s+n==='L6')return go('ATCMENU');return noMsg()},arrow(){go('ATCEMER')}};
/* MSG RECORD (CDUAtcMessagesRecord) and the message display; an uplink is answered WILCO / UNABLE (ROGER) here, as there is no DCDU */
P.ATCREC={render(){const L=ATCC().rec,pg=S.atcRecPg||0,t=[['MSG RECORD']];for(let i=0;i<4;i++){const m=L[i+4*pg];
    t.push(m?[`${m.t}Z ${m.dir==='UP'?'FROM '+(ATCC().cur||'ATC'):'TO '+(ATCC().cur||'ATC')}[color]green`,`{big}${m.dir==='UP'?(m.st==='OPEN'?'OPEN[color]amber':m.st):m.st}{end}`]:['']);t.push(m?['<'+m.lines[0].slice(0,22)]:[i===0?'NO MESSAGES':''])}
  t.push([L.length?' ERASE':'']);t.push([L.length?'*ALL MESSAGES[color]cyan':'']);t.push([' ATC MENU','MSG RECORD [color]inop']);t.push(['<RETURN','PRINT*[color]inop']);mcT(t)},
 lsk(s,n){const L=ATCC().rec,pg=S.atcRecPg||0;if(s+n==='L6')return go('ATCMENU');if(s+n==='L5'){if(!L.length)return;if(!S.recEraseConf){S.recEraseConf=true;return err('CONFIRM ERASE')}S.recEraseConf=false;L.length=0;return ok()}
  const m=L[n-1+4*pg];if(s==='L'&&m){if(isClr()){L.splice(L.indexOf(m),1);return ok()}S.atcMsg=m.id;return go('ATCMSG')}},
 arrow(d){S.atcRecPg=Math.max(0,Math.min(Math.floor((ATCC().rec.length-1)/4),(S.atcRecPg||0)+d))}};
P.ATCMSG={render(){const m=ATCC().rec.find(x=>x.id===S.atcMsg);if(!m)return go('ATCREC');const ln=m.lines,o=S.atcMsgOff||0,g=j=>ln[o+j]||'',open=m.dir==='UP'&&m.st==='OPEN'&&m.resp!=='N';
  mcT([['ATC MSG'],[`${m.t}Z ${m.dir==='UP'?'FROM':'TO'} ${ATCC().cur||'ATC'}[color]green`,m.st],[g(0)],[''],[g(1)],[''],[g(2)],[''],[g(3)],[''],
    [open?(m.resp==='WU'?'*UNABLE[color]cyan':''):'',open?(m.resp==='WU'?'WILCO*[color]cyan':'ROGER*[color]cyan'):''],[' MSG RECORD'],['<RETURN','PRINT*[color]inop']])},
 lsk(s,n){const m=ATCC().rec.find(x=>x.id===S.atcMsg);if(s+n==='L6')return go('ATCREC');if(!m||m.dir!=='UP'||m.st!=='OPEN')return noMsg();
  if(s+n==='R5'){m.st=m.resp==='WU'?'WILCO':'ROGER';atcRec('DN',m.st);return}if(s+n==='L5'&&m.resp==='WU'){m.st='UNABLE';atcRec('DN','UNABLE');return}return noMsg()},
 slew(d){const m=ATCC().rec.find(x=>x.id===S.atcMsg);if(m)S.atcMsgOff=Math.max(0,Math.min(Math.max(0,m.lines.length-4),(S.atcMsgOff||0)-d))}};
P.ATCMON={render(){mcT([['MONITORED MSG'],[''],['NO MONITORED MESSAGE'],[''],[''],[''],[''],[''],[''],[''],[''],[' ATC MENU'],['<RETURN']])},lsk(s,n){if(s+n==='L6')return go('ATCMENU');return noMsg()}};
/* D-ATIS (CDUAtcAtisMenu): DEP (FROM), ARR (TO and ALTN) and one more; REQUEST builds the ATIS from the live METAR; AUTO UPDATE */
P.ATCATIS={render(){const d=DL(),A=d.atisM||(d.atisM=[{icao:orig()||'',type:'DEP'},{icao:destId()||'',type:'ARR'},{icao:I().altn||'',type:'ARR'},{icao:'',type:'ARR'}]),R=d.atisR||(d.atisR={}),t=[['ATIS MENU']];
  A.forEach(a=>{const r=a.icao&&R[a.icao+a.type];t.push([` ${a.icao?a.icao+'/'+a.type:'[ ]/'+a.type}`,r?r.st==='SENT'?'SENT ':'':'']);t.push([a.icao?`<${a.icao}/${a.type}${r&&r.text?' '+r.letter:''}`:'[  ][color]cyan',a.icao?(r&&r.st==='SENT'?'':'REQUEST*[color]cyan'):''])});
  t.push(['','ATIS ']);t.push(['','AUTO UPDATE>']);t.push([' ATC MENU']);t.push(['<RETURN','PRINT*[color]inop']);t.splice(9,0);mcT(t.slice(0,13))},
 lsk(s,n){const d=DL(),A=d.atisM,R=d.atisR||(d.atisR={}),v=spv(),k=s+n;if(k==='L6')return go('ATCMENU');if(k==='R5')return go('ATCATISAUTO');
  if(n<=4&&A){const a=A[n-1];if(s==='L'){if(isClr()){a.icao='';return ok()}if(v){if(!/^[A-Z0-9]{4}$/.test(v))return err('FORMAT ERROR');a.icao=v;return ok()}const r=R[a.icao+a.type];if(r&&r.text){S.atisView=a.icao+a.type;S.atisOff=0;return go('ATCATISR')}return}
   if(s==='R'&&a.icao){const key=a.icao+a.type;R[key]={st:'SENT'};atisGet(a.icao).then(m=>{R[key]={st:'',text:atisText(a.icao,a.type,m),letter:atisLetter(a.icao),t:zNow()};dlNotify('ATIS '+a.icao+' RECEIVED',['ATCATIS','ATCATISR']);render()});return}}return noMsg()}};
P.ATCATISR={render(){const r=(DL().atisR||{})[S.atisView];if(!r)return go('ATCATIS');const ln=mcWrap(r.text),o=S.atisOff||0,g=j=>ln[o+j]||'',id=S.atisView.slice(0,4),ty=S.atisView.slice(4);
  mcT([[`${id}/${ty} ATIS`],[`{big}${id} ${ty}{end}`,`{big}${r.letter} ${r.t}Z{end}`],[`{small}${g(0)}{end}`],[g(1)],[`{small}${g(2)}{end}`],[g(3)],[`{small}${g(4)}{end}`],[g(5)],[`{small}${g(6)}{end}`],[g(7)],[''],[' ATIS MENU'],['<RETURN','{cyan}PRINT*{end}']])},
 lsk(s,n){if(s+n==='L6')return go('ATCATIS');if(s+n==='R6')return err('PRINTER NOT AVAIL');return noMsg()},
 slew(d){const r=(DL().atisR||{})[S.atisView];if(r)S.atisOff=Math.max(0,Math.min(Math.max(0,mcWrap(r.text).length-8),(S.atisOff||0)-d))}};
P.ATCATISAUTO={render(){const d=DL(),au=d.atisAuto||(d.atisAuto={}),de=destId(),al=I().altn;
  mcT([['ATIS AUTO UPDATE'],[''],[''],['','{cyan}SET {end}'],[de?de+'/ARR':'----/ARR',de?(au[de]?'OFF*[color]cyan':'ON*[color]cyan'):'',de?(au[de]?'{green}ON{end}':'{green}OFF{end}'):''],['','{cyan}SET {end}'],
    [al?al+'/ARR':'----/ARR',al?(au[al]?'OFF*[color]cyan':'ON*[color]cyan'):'',al?(au[al]?'{green}ON{end}':'{green}OFF{end}'):''],[''],[''],[''],[''],[' ATIS MENU'],['<RETURN']])},
 lsk(s,n){const d=DL(),au=d.atisAuto||(d.atisAuto={});if(s+n==='L6')return go('ATCATIS');const id=s+n==='R2'?destId():s+n==='R3'?I().altn:null;if(id){au[id]=!au[id];return}return noMsg()}};
/* ATIS auto update: a new ATIS letter (each UTC hour) is fetched and announced */
setInterval(()=>{const d=S.dl;if(!d||!d.atisAuto)return;for(const id in d.atisAuto){if(!d.atisAuto[id])continue;const key=id+'ARR',R=d.atisR||(d.atisR={}),r=R[key];
  if(!r||r.letter!==atisLetter(id)){R[key]={st:'SENT'};atisGet(id).then(m=>{R[key]={st:'',text:atisText(id,'ARR',m),letter:atisLetter(id),t:zNow()};dlNotify('ATIS '+id+' UPDATED',['ATCATIS','ATCATISR'])})}}},60000);

/* =================================== CFDS / AIDS ======================================== */
P.CFDS={render(){mcT([['CFDS','1','2'],[''],['<LAST LEG REPORT[color]inop'],[''],['<LAST LEG ECAM REPORT[color]inop'],[''],['<PREVIOUS LEGS REPORT[color]inop'],[''],['<AVIONICS STATUS'],[''],['<SYSTEM REPORT / TEST'],['','','POST'],['*SEND[color]cyan','PRINT*[color]inop','FLT REP']])},
 lsk(s,n){const k=s+n;if(k==='L4')return go('CFDSAVS');if(k==='L5')return go('CFDSTEST');if(k==='L6')return err('NOT AVAILABLE');return noMsg()},arrow(){go('CFDS2')}};
P.CFDS2={render(){mcT([['CFDS','2','2'],[''],['<GMT/DATE INIT[color]inop'],[''],[''],[''],[''],[''],['<PFR FILTER PROGRAM[color]inop'],[''],['<PASSWORD CHANGE[color]inop'],[''],['','RETURN>']])},
 lsk(s,n){if(s+n==='R6')return go('MENU');return noMsg()},arrow(){go('CFDS')}};
P.CFDSAVS={render(){mcT([['AVIONICS STATUS','1','2'],[''],['NO GPCU DATA'],[''],['ADF 1 (CLASS 3)'],[''],['FMGC'],[''],['VHF'],[''],['AIDS'],[''],['<RETURN[color]cyan','PRINT*[color]inop']])},
 lsk(s,n){if(s+n==='L6')return go('CFDS');return noMsg()},arrow(){go('CFDSAVS2')}};
P.CFDSAVS2={render(){mcT([['AVIONICS STATUS','2','2'],[''],['NO ILS DATA'],[''],['DMC (CLASS 3)'],[''],[''],[''],[''],[''],[''],[''],['<RETURN[color]cyan','PRINT*[color]inop']])},
 lsk(s,n){if(s+n==='L6')return go('CFDS');return noMsg()},arrow(){go('CFDSAVS')}};
P.CFDSTEST={render(){mcT([['SYSTEM REPORT / TEST   }'],[''],['<AIRCOND[color]inop','F/CTL>[color]inop'],[''],['<AFS[color]inop','FUEL>[color]inop'],[''],['<COM[color]inop','ICE&RAIN>[color]inop'],[''],['<ELEC[color]inop','INST>'],[''],['<FIRE PROT[color]inop','L/G>[color]inop'],[''],['<RETURN[color]cyan','NAV>[color]inop']])},
 lsk(s,n){if(s+n==='R4')return go('CFDSINST');if(s+n==='L6')return go('CFDS');return noMsg()},arrow(){go('CFDSTEST2')}};
P.CFDSTEST2={render(){mcT([['SYSTEM REPORT / TEST   }'],[''],['<PNEU[color]inop','ENG>[color]inop'],[''],['<APU[color]inop','TOILET>[color]inop'],[''],['<INFO SYS[color]inop','INERTING>[color]inop'],[''],[''],[''],[''],[''],['<RETURN[color]cyan']])},
 lsk(s,n){if(s+n==='L6')return go('CFDS');return noMsg()},arrow(){go('CFDSTEST')}};
P.CFDSINST={render(){mcT([['SYSTEM REPORT / TEST'],['','','INST'],['{inop}<ECAM 1{end}','{inop}CFDIU>{end}'],[''],['{inop}<ECAM 2{end}','EIS 1>'],[''],['{inop}<DFDRS{end}','EIS 2>'],[''],['','EIS 3>'],[''],[''],[''],['<RETURN[color]cyan']])},
 lsk(s,n){const k=s+n;if(k==='R2'||k==='R3'||k==='R4'){S.eisIx=n-1;return go('CFDSEIS')}if(k==='L6')return go('CFDSTEST');return noMsg()}};
const eisTitle=()=>`EIS ${S.eisIx||1} (DMC ${S.eisIx||1})`;
P.CFDSEIS={render(){mcT([[eisTitle()],[''],['<LAST LEG REPORT[color]inop'],[''],['<PREVIOUS LEGS REPORT[color]inop'],[''],['<LRU IDENTIFICATION[color]inop'],[''],['<ENGINES[color]inop','TEST>'],[''],['<DUMP BITE MEMORY[color]inop'],[''],['<RETURN[color]cyan']])},
 lsk(s,n){if(s+n==='R4')return go('CFDSEIST');if(s+n==='L6')return go('CFDSINST');return noMsg()}};
P.CFDSEIST={render(){mcT([[eisTitle()],['','','TEST'],[''],[''],['<SYSTEM TEST[color]inop'],[''],['<DISPLAY TEST'],[''],['<I/P TEST[color]inop'],[''],['<SYSTEM TEST RESULT[color]inop'],[''],['<RETURN[color]cyan']])},
 lsk(s,n){if(s+n==='L3'){S.dmcTest=S.eisIx||1;S.dmcTestT=Date.now();return go('CFDSEISD')}if(s+n==='L6')return go('CFDSEIS');return noMsg()}};
P.CFDSEISD={render(){mcT([[eisTitle()],[''],[''],[''],[''],[''],['','','DISPLAY TEST'],[''],['','','IN'],[''],['','','PROGRESS '],[''],['<RETURN[color]cyan']])},
 lsk(s,n){if(s+n==='L6'){S.dmcTest=null;return go('CFDSEIST')}return noMsg()}};
P.AIDS={render(){mcT([['AIDS'],['CALL-UP[color]inop'],['<PARAM[color]inop','LOAD STATUS>[color]inop'],[''],['<PROGRAMMING[color]inop'],['','LIST OF[color]inop'],['<SAR[color]inop','PREV REP>[color]inop'],['','STORED[color]inop'],['','REPORTS>[color]inop'],
  ['ASSIGNMENT[color]inop','MAN REQST[color]inop'],['<REMOTE PRINT[color]inop','REPORTS>[color]inop'],['','POST[color]cyan'],['DAR = RUNNING[color]green','STOP*[color]cyan']])},
 lsk(s,n){if(s+n==='R6')return err('NOT YET IMPLEMENTED');return noMsg()}};

/* the ATC COMM key opens the ATC MENU; leaving a page with a test pattern ends it */
{const p0=press;press=function(k){if(k==='ATC'){if(!FM_PAGES_SKIP.includes(S.page))S.fmPage=S.page;go('ATCMENU');return render()}const r=p0(k);if(S.dmcTest&&S.page!=='CFDSEISD')S.dmcTest=null;return r};window.__press=press}
window.__dl=()=>S.dl;

/* =================================== DATA: EQUI-TIME POINT, ROUTES ======================================== */
/* EQUI-TIME POINT (A320 FMS DATA page 1): two airports (FROM and TO by default) with their wind, each one's bearing, distance and UTC
   from the present position; the point on the active route where flying to either takes the same time (TAS with the wind
   component toward each), given as the waypoint before it and the distance past it, with the distance and UTC to reach it */
function etpCalc(){const e=S.etp||(S.etp={a:[null,null],w:[null,null]}),A=[e.a[0]||orig(),e.a[1]||destId()],P=FL.path||((S.active&&typeof buildPath==='function')?buildPath(S.active):null);
  const ac=acState().pos,tas=flying()?Math.max(250,FL.tas||0):Math.max(250,(typeof mgd!=='undefined'&&mgd.crzTas)?mgd.crzTas():450),now=Date.now();
  const pos=A.map(id=>id&&(DB.apt[id]||(typeof OA_APT!=='undefined'&&OA_APT[id]))?(DB.apt[id]||OA_APT[id]).pos:null);
  const gsTo=(p,i)=>{const w=e.w[i]||(flying()&&FL.wind?FL.wind:{dir:0,spd:0}),b=brg(p,pos[i]),hw=w.spd*Math.cos((w.dir-b)*D2R);return Math.max(100,tas-hw)};
  const ut=min=>{const d=new Date(now+min*60000);return String(d.getUTCHours()).padStart(2,'0')+String(d.getUTCMinutes()).padStart(2,'0')};
  const row=i=>pos[i]?{id:A[i],brg:Math.round((brg(ac,pos[i])-acState().vr+360)%360)||360,d:Math.round(gc(ac,pos[i])),utc:ut(gc(ac,pos[i])/gsTo(ac,i)*60)}:{id:A[i]};
  const r={A,rows:[row(0),row(1)],etp:null,e};
  if(P&&pos[0]&&pos[1]){const s0=flying()?FL.s:0,f=s=>{const p=posAt(P,s).pos;return gc(p,pos[0])/gsTo(p,0)-gc(p,pos[1])/gsTo(p,1)};let a=s0,b=P.sThr||P.len;
    if(f(a)*f(b)<=0){for(let k=0;k<40;k++){const m=(a+b)/2;if(f(a)*f(m)<=0)b=m;else a=m}const sE=(a+b)/2,pE=posAt(P,sE).pos,pts=P.pts.filter(q=>q.ix!=null&&q.s<=sE),ref=pts[pts.length-1],lg=ref&&S.active.legs[ref.ix];
      r.etp={pos:pE,ref:lg&&lg.id?lg.id:'PPOS',past:ref?Math.round(sE-ref.s):Math.round(sE-s0),brg:Math.round((brg(pE,pos[0])-acState().vr+360)%360)||360,d:Math.round(gc(pE,pos[0])),dist:Math.round(sE-s0),utc:ut((sE-s0)/tas*60),passed:sE<s0}}}
  return r}
P.ETP={render(){const r=etpCalc(),e=r.e,R=r.rows,wd=i=>e.w[i]?String(Math.round(e.w[i].dir)).padStart(3,'0')+'°/'+String(Math.round(e.w[i].spd)).padStart(3,'0'):'---°/---';
  const ln=(x,i)=>x.d!=null?[`${(x.id||'[    ]')+(e.a[i]?'':'')}[color]cyan`,`{green}${String(x.brg).padStart(3,'0')}° ${String(x.d).padStart(4)} ${x.utc}{end}`]:[x.id?x.id+'[color]cyan':'[    ][color]cyan',''];
  mcT([['EQUI-TIME POINT'],[' TO','BRG  DIST  UTC '],ln(R[0],0),[' TO','BRG  DIST  UTC '],ln(R[1],1),[' TRUE WIND','TRUE WIND '],[wd(0)+'[color]cyan',wd(1)+'[color]cyan'],
    [r.etp?` ETP TO ${R[0].id}`:''],[r.etp?`{green}${String(r.etp.brg).padStart(3,'0')}°/${r.etp.d}{end}`:''],[' ETP LOCATION','DIST  UTC '],
    [r.etp?`{green}${r.etp.ref}/+${r.etp.past}{end}`:'----/---',r.etp?`{green}${r.etp.dist} ${r.etp.utc}{end}`:'---- ----'],[r.etp?' '+fmtLL(r.etp.pos).replace(/°/g,''):''],['<RETURN']])},
 lsk(s,n){const k=s+n,e=S.etp||(S.etp={a:[null,null],w:[null,null]}),v=spv();if(k==='L6')return go('DATA');
  if(k==='L1'||k==='L2'){const i=k==='L1'?0:1;if(isClr()){e.a[i]=null;return ok()}if(!v)return;if(!/^[A-Z0-9]{4}$/.test(v))return err('FORMAT ERROR');if(!DB.apt[v]&&!(typeof OA_APT!=='undefined'&&OA_APT[v]))return err('NOT IN DATA BASE');e.a[i]=v;return ok()}
  if(k==='L3'||k==='R3'){const i=k==='L3'?0:1;if(isClr()){e.w[i]=null;return ok()}const m=(v||'').match(/^(\d{1,3})\/(\d{1,3})$/);if(!m)return err('FORMAT ERROR');if(+m[1]>360)return err('ENTRY OUT OF RANGE');e.w[i]={dir:+m[1],spd:+m[2]};return ok()}
  return noMsg()}};
/* ROUTES (DATA page 2): the active F-PLN first, then the stored (pilot) and company routes of the city pair, each as the route
   summary: runway and SID, airways and their last fix, STAR, approach and VIA, alternate; ← → the next route, ↑↓ scroll */
function rteList(){const o=[];if(S.active&&idxK(S.active,'dest')>0)o.push({name:'ACTIVE F-PLN',r:routeOf(S.active)});
  for(const[name,r]of Object.entries(STORED.rtes||{}))o.push({name,r});
  const all=typeof allRtes==='function'?allRtes():{};for(const[name,r]of Object.entries(all)){if(!o.some(x=>x.name===name)&&(!S.active||r.from===orig()))o.push({name,r})}return o}
P.ROUTESDB={render(){const L=rteList(),i=Math.min(S.rdbI||0,Math.max(0,L.length-1));if(!L.length){mcT([['ROUTES'],[''],[''],[''],['','','NO ROUTE'],[''],[''],[''],[''],[''],[''],[''],['<RETURN']]);return}
  const x=L[i],r=x.r,lines=[];if(r.rwy||r.sid)lines.push(['RWY '+(r.rwy||'---'),r.sid||'']);routeLines(r).forEach(l=>{if(l[0]!==r.sid)lines.push(l)});
  const o=S.rdbO||0,t=[['ROUTES',String(i+1),String(L.length)],[' CO RTE','FROM/TO '],[x.name+'[color]green',r.from+'/'+r.to+'[color]green']];
  for(let j=0;j<9;j++){const l=lines[o+j];t.push(l?[`{small}{green}${(' '+l[0]).padEnd(10)}${l[1]||''}{end}{end}`]:[''])}
  t.length=12;t.push(['<RETURN']);mcT(t)},
 lsk(s,n){if(s+n==='L6')return go('DATA');return noMsg()},
 arrow(d){const n=rteList().length;if(n){S.rdbI=((S.rdbI||0)+(d>0?1:-1)+n)%n;S.rdbO=0}},
 slew(d){const L=rteList(),x=L[S.rdbI||0];if(!x)return;const n=routeLines(x.r).length+1;S.rdbO=Math.max(0,Math.min(Math.max(0,n-9),(S.rdbO||0)-d))}};
{const l0=P.DATA.lsk;P.DATA.lsk=function(s,n){const k=s+n;if(S.dataPg===1&&k==='L6')return go('ETP');if(S.dataPg===2&&k==='L4'){S.rdbI=0;S.rdbO=0;return go('ROUTESDB')}return l0.call(this,s,n)}}
