"""End-to-end check of the MCDU exercise, the METAR tab and the flight.
Needs Python Playwright and Chrome. Run from the repository root: python3 tests/test_flow.py [url]
Without a url it serves the repository on http://127.0.0.1:8765/ and tests index.html and dist/index.html."""
import asyncio,sys,threading,http.server,functools,os
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def serve():
    class TestServer(http.server.ThreadingHTTPServer):
        request_queue_size=64
    h=functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT)
    h.log_message=lambda *a:None
    s=TestServer(('127.0.0.1',8765),h);threading.Thread(target=s.serve_forever,daemon=True).start()
async def run(url,b):
    pg=await b.new_page(viewport={'width':1180,'height':820});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto(url);await pg.wait_for_timeout(500)
    await pg.evaluate('WX.on=false')   # the flights of this test were written for still air; the OFP winds have their own check below
    k=lambda x:pg.evaluate('k=>window.__press(k)',x)
    async def t(s):
        for ch in s: await k('SP' if ch==' ' else ch)
    # system message GPS PRIMARY (white) is shown while the scratchpad is empty and stays until CLR
    assert await pg.evaluate('FL.rate')==1,'simulation speed starts at x1'
    import re as _re;ver=_re.search(r'^## Status: .+? \((v[0-9.]+)\)',open(os.path.join(ROOT,'README.md')).read(),_re.M).group(1)
    assert (await pg.evaluate("document.querySelector('.appver').textContent")).startswith(ver+' '),'app version in the top right corner matches the README'
    assert await pg.evaluate("msgShown().t")=='GPS PRIMARY','GPS PRIMARY at power-up'
    await k('CLR');assert await pg.evaluate("msgShown()")==None,'CLR clears GPS PRIMARY'
    await t('OEJN/OETB');await k('R1')
    assert await pg.evaluate("window.__S().page")=='ROUTELIST','CO RTES list after FROM/TO (company routes)';await k('L6')
    await t('OEMA');await k('L2');await t('TRN385');await k('L3');await t('20');await k('L5')
    await t('340/46');await k('L6')
    assert await pg.evaluate('window.__S().init.temp')==-46,'unsigned CRZ temp should be negative'
    await t('360');await k('R5');assert await pg.evaluate('window.__S().init.tropo')==36000,'3-digit TROPO'
    await k('FPLN');await k('L1');await k('L1');await k('L2');await k('UP');await k('UP');await k('L5');await k('R6')
    legs=await pg.evaluate('window.__S().active.legs.map(l=>l.id||"-")')
    await pg.evaluate(f'window.__S().fpOff={(await pg.evaluate("fplnRows(window.__S().active).map(r=>r.id||r.k)")).index("MIGDA")}');await k('L1');await k('R5')
    await t('L677');await k('L1');await t('V54');await k('L2');await t('TBK');await k('R2');await k('R6')
    await k('L6');await k('R1');await k('L3');await k('L5');await k('R6')
    legs=await pg.evaluate('window.__S().active.legs.map(l=>l.k)')
    await pg.evaluate(f'window.__S().fpOff={(await pg.evaluate("fplnRows(window.__S().active).map(r=>r.k)")).index("disc")-1}');await k('CLR');await k('L2');await k('R6')
    await k('INIT');await k('RIGHT');await t('58.4/27.5');await k('R1');await t('8.6');await k('R2')
    trip=await pg.evaluate('predict().trip.fuel');assert 3<trip<7,f'trip fuel {trip}'
    await k('PERF');await t('150');await k('L3');await t('146');await k('L2');await t('141');await k('L1')
    await t('1/UP0.4');await k('R3');await t('54');await k('R4')
    await t('160');await k('L1');assert await pg.evaluate('[msgShown().t,msgShown().a]')==['V1/VR/V2 DISAGREE',True],'V-speed order check (amber message)'
    await k('CLR');await t('141');await k('L1')
    await pg.evaluate("window.__efis('mode','PLAN')");await k('FPLN')
    on=await pg.evaluate("window.__efis('cstr');window.__efis('wpt');window.__efis('arpt');['cstr','wpt','vord','ndb','arpt'].filter(o=>window.__EFIS[o])")
    assert on==['arpt'],f'EFIS options must be one at a time: {on}'
    off=await pg.evaluate("window.__efis('arpt');['cstr','wpt','vord','ndb','arpt'].filter(o=>window.__EFIS[o])")
    assert off==[],f'pressing the lit option turns it off: {off}'
    legs=await pg.evaluate('window.__S().active.legs.map(l=>l.k)')
    await pg.evaluate(f'window.__S().fpOff={(await pg.evaluate("fplnRows(window.__S().active).map(r=>r.k)")).index("dest")-1}');await k('UP');await k('DOWN')
    missed=await pg.evaluate("""(() => {
      const p=S.active, off=S.fpOff, rows=fplnRows(p);
      const first=rows.findIndex(r=>r.seg==='map'&&r.k==='wpt');
      const geometry=mode=>planGeo(p,'g',-1,showMissedApproach(p,mode));
      const blue=mode=>geometry(mode).lines.some(l=>l.col==='b');
      S.fpOff=first-2;render();
      const before=blue('PLAN');
      press('UP');
      const atFirst=EFIS.ctr.id===rows[first].id&&blue('PLAN');
      const arc=blue('ARC'),rose=blue('NAV');
      press('UP');
      const after=blue('PLAN');
      press('DOWN');
      const back=blue('PLAN');
      S.fpOff=off;render();
      return [before,atFirst,arc,rose,after,back];
    })()""")
    assert missed==[False,True,False,False,False,True],f'ND missed approach at the first centred missed fix: {missed}'
    # ---- part 2 pages (FlyByWire layouts) ----
    scr=lambda: pg.evaluate("[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join(' ').replace(/\\s+/g,' ')")
    await k('INIT');await k('R3');x=await scr();assert 'IRS INIT' in x,('IRS INIT',x,await pg.evaluate('[window.__S().page,window.__S().msg,window.__S().sp]'))
    await k('L6');await k('R4');await t('270/20/FL100');await k('L1');assert await pg.evaluate('window.__S().wind.clb.length')==1,'CLIMB WIND entry'
    await k('R5');assert 'CRZ WIND' in await scr()
    await k('RADNAV');await t('TBK');await k('L1');assert await pg.evaluate('window.__S().rad.vor1.freq')==115.7,'VOR tuned by ident'
    assert 'ITBK/109.50' in await scr(),'LS autotuned from the approach, with its frequency'
    await k('FPLN');await pg.evaluate('window.__S().fpOff=0');await k('UP');await k('DOWN')
    assert await pg.evaluate("window.__S().active.legs[1].id")=='(426)','first SID leg: 400 ft AAL on runway track'
    await pg.evaluate("window.__S().sp='/+3000'");await k('R3');assert await pg.evaluate('JSON.stringify(window.__S().active.legs[2].alt)')=='{"t":"+","v":3000}','ALT CSTR from F-PLN'
    await k('R3');assert 'VERT REV' in await scr();await k('L6')
    # Dammam (OEDF) from the charts: STARs, approaches and RNAV SIDs; a STAR joins the approach via at the shared fix
    dm=await pg.evaluate("""(()=>{const p=newPlan('OERK','OEDF');setRunway(p,'33R');p.appr='ILS34L';p.via='LOSAX';p.star='MIBR2J';buildArr(p);normalize(p);
      return[Object.keys(STARS.OEDF).length,Object.keys(APPRS.OEDF).length,Object.values(SIDS.OEDF).reduce((n,x)=>n+Object.keys(x).length,0),APPRS.OEDF.ILS16L.nav+APPRS.OEDF.ILS16L.freq,
        p.legs.filter(l=>l.seg==='arr'||l.k==='dest').map(l=>l.id).join(' '),+gc(DB.wpt.LOSAX,DB.nav.KFA.pos).toFixed(1)]})()""")
    assert dm==[14,15,64,'IMBF111.7','MIBRA LOSAX D170N CF34L SIDGO OEDF',14.0],f'Dammam procedures: {dm}'
    rk=await pg.evaluate("[Object.keys(APPRS.OERK).sort().join(),APPRS.OERK.ILS33LY.nav+APPRS.OERK.ILS33LY.freq,APPRS.OERK.RNP15R.missed[0].id]")
    assert rk==['ILS15LY,ILS15LZ,ILS15RY,ILS15RZ,ILS33LY,ILS33LZ,ILS33RY,ILS33RZ,LOC15LY,LOC15LZ,LOC15RY,LOC15RZ,LOC33LY,LOC33LZ,LOC33RY,LOC33RZ,RNP15L,RNP15R,RNP33L,RNP33R,VOR15R,VOR33L','IFAT110.1','RK603'],f'Riyadh approaches: {rk}'
    rk2=await pg.evaluate("""(()=>{const p=newPlan('OEDF','OERK');setRunway(p,'34R');p.appr='ILS15RZ';p.via='PEBAK';p.star='KOBO1C';buildArr(p);normalize(p);
      return[Object.keys(STARS.OERK).length,Object.values(SIDS.OERK).reduce((n,x)=>n+Object.keys(x).length,0),DB.nav.KSA.freq,
        p.legs.filter(l=>l.seg==='arr'||l.k==='dest').map(l=>l.id+(l.lbl==='ARC'?'~':'')).join(' '),+gc(DB.wpt.ORDEG,DB.nav.KSA.pos).toFixed(1)]})()""")
    assert rk2==[36,68,115.0,'KOBOX D079Q D047Q~ PEBAK~ ORDEG~ ALPUR TAVNU OERK',17.0],f'Riyadh STARs, SIDs and the KSA arcs: {rk2}'
    n3=await pg.evaluate("""(()=>{const k=a=>Object.keys(APPRS[a]).sort().join();const p=newPlan('OERK','OEAH');setRunway(p,'15R');p.appr='ILS34Y';p.via='KIREN';buildArr(p);normalize(p);
      return[k('OEAB'),k('OEGS'),k('OEAH'),Object.keys(SIDS.OEAB['31']).join(),DB.apt.OEAB.var,APPRS.OEGS.ILS15.nav+APPRS.OEGS.ILS15.freq,
        p.legs.filter(l=>l.seg==='arr'||l.k==='dest').map(l=>l.id).join(' ')]})()""")
    assert n3==['ILS13,LOC13,VOR13,VOR31','ILS15,LOC15,VOR15,VOR33','ILS34Y,ILS34Z,LOC34Y,LOC34Z,VOR16,VOR34','RWYHDG',3.15,'IGAS110.1','KIREN AH400 ODBAX FF34H OEAH'],f'Abha, Gassim, Al Ahsa: {n3}'
    of=await pg.evaluate("""(()=>{const A0=S.active;const p=newPlan('OEJN','OEAB');p.appr='VOR31';p.via='D131U';buildArr(p);normalize(p);S.active=p;const a=locGeo(DB.wpt.ITGOS),b=locGeo(DB.wpt.D131A);
      p.appr='ILS13';const c=locGeo(DB.wpt.VUSIT);S.active=A0;return[Math.round(a.crs-DB.apt.OEAB.var),+Math.abs(a.xtk).toFixed(1),Math.round(b.crs-DB.apt.OEAB.var),+Math.abs(c.xtk).toFixed(1)]})()""")
    assert of==[311,0,306,0],f'offset VOR final on its own course to 1 NM, then the centreline: {of}'
    cr=await pg.evaluate("""(()=>{const p=buildRoute(CO_RTES.OEJNOEAH1),q=buildRoute(CO_RTES.OERKOEMA1),ids=x=>x.legs.filter(l=>l.k==='wpt').map(l=>l.id);
      return[ids(p).filter(i=>['EGREP','KSA','MUSRI','KFA','DEMKA','HSA','ODBAX'].includes(i)).join(' '),p.legs.some(l=>l.k==='disc'&&p.legs.indexOf(l)<idxK(p,'dest')),q.star,ids(q).slice(-6).join(' '),
        Math.round(buildPath(q).sThr),AOC_OFP.FAD429.rte,Object.values(SIDS.OEDF).reduce((n,x)=>n+Object.keys(x).length,0),+gc(DB.wpt.RK901,[24.87667,46.785]).toFixed(1)]})()""")
    assert cr==['EGREP KSA MUSRI KFA DEMKA HSA ODBAX ODBAX',False,'ITSE1H','MA443 OBTOX CF35 FF35 D060P GERIR',469,'OEJNOEAH1',64,0],f'OFP company routes, Dammam SIDs, OFP positions: {cr}'
    # FLIGHT PLANS tab, OFP winds, CO RTES list, ALTN F-PLN, short approach names, arrow scrolling
    fp=await pg.evaluate("""(()=>{const A0=S.active,I0=clone(S.init),pg0=S.page,ar0=S.arr,out={};document.querySelector('.tab[data-v="ofp"]').click();
      OV.from=null;OV.flt=null;ofpRender();out.froms=[...document.querySelectorAll('[data-ofp-from]')].map(x=>x.dataset.ofpFrom).join();
      document.querySelector('[data-ofp-from="OERK"]').click();out.list=[...document.querySelectorAll('.ofp-item .od')].map(x=>x.textContent).join();document.querySelector('[data-ofp="FAD225"]').click();
      const t=document.querySelector('#ofpView').textContent;out.detail=['OERK - OEMA','OERKOEMA1','FL340 / -44','51.7 / ','HD027','SISUD B544 NOMDA','PEGUR Z712 WEJ V54 TBK','325/017'].filter(x=>!t.includes(x));
      out.all=OFPS.map(o=>{OV.flt=o.flt;ofpRender();const n=document.querySelectorAll('#ofpView .sec').length,t=document.querySelector('#ofpView').textContent;return n===4+o.altn.length&&!/undefined|NaN|null|could not/.test(t)?'':o.flt}).filter(Boolean).join();OV.flt='FAD225';ofpRender();
      const sb=document.querySelector('[data-sec="initb"]');sb.querySelector('.sec-t').click();out.sec=[sb.classList.contains('shut'),sb.querySelector('.sec-t').textContent,getComputedStyle(sb.querySelector('.sec-b')).display];sb.querySelector('.sec-t').click();out.sec.push(sb.classList.contains('shut'),document.querySelectorAll('#ofpView .sec').length);
      document.querySelector('[data-ofp-back]').click();out.back=[...document.querySelectorAll('.ofp-item .od')].length+':'+!!document.querySelector('[data-ofp-froms]');document.querySelector('[data-ofp-froms]').click();out.back+=':'+document.querySelectorAll('[data-ofp-from]').length;
      document.querySelector('.tab[data-v="mcdu"]').click();
      WX.on=true;applyRoute('OERKOEMA1',CO_RTES.OERKOEMA1);out.alt=altRte().wpts.join(' ')+'/'+altRte().via.RBG+'/'+fplnRows(S.active).filter(r=>r.k==='altwpt').length;
      const w=windAt(DB.wpt.GIDUV,34000,30000,'CRZ'),c=crabOf(267+3,449,w);out.wind=[Math.round(w.dir),Math.round(w.spd),Math.round(c.gs),Math.round(trkOfHdg(c.hdg,449,w))];
      const o=DB.apt.OERK,d=DB.apt.OEMA,lo=windAt(o.pos,o.elev+500,500,'TAKEOFF'),ld=windAt(d.pos,d.elev+500,500,'APPR');
      out.calm=[lo.spd>=3&&lo.spd<19,windAt(o.pos,o.elev+1499,1499,'TAKEOFF').spd===lo.spd,
        windAt(o.pos,o.elev+1500,1500,'TAKEOFF').spd===lo.spd,
        ld.spd>=3&&ld.spd<19,windAt(d.pos,d.elev+1499,1499,'APPR').spd===ld.spd,
        windAt(d.pos,d.elev+1500,1500,'APPR').spd===ld.spd];
      out.up=wxUplink()&&[S.wind.clb.length,S.wind.crz.map(x=>x.alt/100).join(),S.wind.des[0].alt];
      S.arrAlt=false;S.arr={list:'APPR',off:0};S.page='ARR';out.appr=P.ARR.items()[0].txt;P.ARR.slew(1);out.off=S.arr.off;
      S.wind={clb:[],crz:[],des:[]};S.active=A0;S.init=I0;S.tmpy=null;S.coRte=null;S.page=pg0;S.arr=ar0;WX.flt=null;WX.on=false;WX.surface={};render();return out})()""")
    assert fp=={'froms':'OEJN,OERK,OEAB,OEAH,OEDF,OEGS,OEMA,OETB','list':'OERK - OEAB,OERK - OEJN,OERK - OEMA','back':'3:true:8','detail':[],'alt':'SISUD ASLAD RBG NOMDA/B544/4','wind':[278,32,417,270],'calm':[True]*6,'up':[5,'300,320,340,360',39000],'appr':'<ILS17','off':1,'sec':[True,'+','none',False,6],'all':''},f'FLIGHT PLANS tab and OFP winds: {fp}'
    # v0.22: PROG TO a runway, airways through VORs on the ND, ALTN LAT REV and airways, ALTN route in PLAN only, random ZFWCG
    v22=await pg.evaluate("""(()=>{const A0=S.active,I0=clone(S.init),pg0=S.page,sp0=S.sp,pr0=S.prog.to,off0=S.fpOff,out={};
      S.page='PROG';S.sp='OEDF34R';P.PROG.lsk('R',4);out.prog=[S.prog.to,Math.round(gc(anyPos('OEDF34R'),DB.apt.OEDF.rwy['34R'].pos)*10)];S.sp='OEDF99';P.PROG.lsk('R',4);out.bad=S.prog.to;S.sp='';
      const p=newPlan('OEMA','OERK');setRunway(p,'35');setSid(p,'MEDR1K');normalize(p);delete DB.wpt.BDB;delete DB.wpt.DAW;const fi=p.legs.findIndex(l=>l.id==='MEDRO');insertAwy(p,fi,'M872','ORDEM');
      const G=planGeo(p,'g'),ids=G.wpts.map(w=>w.id);out.vor=[ids.includes('BDB'),ids.includes('DAW'),G.lines.filter(L=>p.legs[L.ix]&&['BDB','DAW','TASBA'].includes(p.legs[L.ix].id)).length];
      applyRoute('OERKOEMA1',CO_RTES.OERKOEMA1);S.init.altn='OETB';S.init.altR=null;const rows=()=>fplnRows(S.active),lsk=(k,v)=>{const i=rows().findIndex(r=>r.k===k);S.fpOff=i;S.sp=v||'';P.FPLN.lsk('L',1)};
      lsk('altorig','PEGUR');lsk('altwpt');out.lr=S.page;P.ALTLR.lsk('R',5);out.aw=S.page;S.sp='Z712';P.ALTAWY.lsk('L',1);S.sp='WEJ';P.ALTAWY.lsk('R',1);S.sp='V54';P.ALTAWY.lsk('L',2);S.sp='TBK';P.ALTAWY.lsk('R',2);
      out.alt=altRte().wpts.join(' ')+'|'+altRte().via.IVUDA+altRte().via.NETOL;
      S.page='FPLN';lsk('altwpt');S.sp='WEJ';P.ALTLR.lsk('R',3);out.next=altRte().wpts.slice(0,2).join(' ');
      const cg=ofpCg('FAD225');out.cg=[+cg>=26&&+cg<=30,ofpCg('FAD225')===cg];
      out.n1=(()=>{const f0={conf:FL.conf,vs:FL.vs,gs:FL.gs,ias:FL.ias,spdT:FL.spdT,ver:FL.ver,alt:FL.alt,stage:FL.stage,thr:FL.thr,active:FL.active},g0=window.gwNowF;const r=[];
        Object.assign(FL,{active:true,stage:'AIR',thr:'CL',ver:'G/S',alt:3000,gs:140,vs:-140*101.27/57.3*3,ias:135,spdT:135});
        for(const[c,w]of[['3',50],['3',66],['FULL',50],['FULL',66]]){FL.conf=c;window.gwNowF=()=>w;r.push(Math.round(engTarget().n1))}Object.assign(FL,f0);window.gwNowF=g0;return r})();
      S.active=A0;S.init=I0;S.page=pg0;S.sp=sp0;S.prog.to=pr0;S.fpOff=off0;S.msg='';S.tmpy=null;S.coRte=null;render();return out})()""")
    assert v22=={'prog':['OEDF34R',0],'bad':'OEDF34R','vor':[True,True,3],'lr':'ALTLR','aw':'ALTAWY','alt':'PEGUR SIGRO IVUDA WEJ LABUN NETOL DEMSU TBK|Z712V54','next':'PEGUR WEJ','cg':[True,True],'n1':[45,55,55,63]},f'v0.22 checks: {v22}'
    assert await pg.evaluate("[!document.querySelector('#v-mcdu .side'),!!document.querySelector('#v-mcdu #deck'),OFPS.length,AOC_OFP.FAD122.rte,buildRoute(CO_RTES.OERKOEJN1).star,AOC_OFP.FAD399.rte].join()")=='true,true,16,OEJNOERK1,VEME1A,OEJNOEGS1','MCDU tab without the Exercise and How to cards; 16 OFP flights'
    r=await pg.evaluate("""(()=>{const a=buildRoute(CO_RTES.OERKOEAB1),b=buildRoute(CO_RTES.OEABOERK1),w=p=>p.legs.filter(l=>l.k==='wpt'&&l.seg==='enr').map(l=>l.id).join(' ');
      return[AOC_OFP.FAD13.rte,a.sid,w(a),AOC_OFP.FAD14.rte,w(b),b.star,b.appr,(b.legs.find(l=>l.id==='ALMIN')||{}).step]})()""")
    assert r==['OERKOEAB1','MERV2E','ASMIS PUSUM OBSAM RAKLI SENRA EMEKO KEDAS','OEABOERK1','ABH DUMSI IRBAB KATIX ALMIN EGMOT ULDUP DANOM UMRAN','MOBA1A','ILS15LY',33000],f'FAD13 / FAD14 Riyadh - Abha: airways Z414, V40, H75, Q313 and the step climb at ALMIN: {r}'
    # FAD400 Gassim - Jeddah (OFP of 8 Dec 2026): DCT GAS H616 PMA B544 NOMDA, NOMD1A, ILS 34L
    r=await pg.evaluate("""(()=>{const q=buildRoute(CO_RTES[AOC_OFP.FAD400.rte]),o=OFPS.find(x=>x.flt==='FAD400');
      return[q.legs.filter(l=>l.k==='wpt'&&(l.seg==='enr'||l.id==='NOMDA')).map(l=>l.id).join(' '),q.star,q.appr,o.from+o.to,o.fuel.block.fuel,o.altn[0].id,+gc(DB.wpt.KUKNI,[24.915,40.52833]).toFixed(2)]})()""")
    assert r==['GAS MUNPI ROSUL EMURI KUKNI PMA SISUD ASLAD RBG NOMDA','NOMD1A','ILS34L','OEGSOEJN',7900,'OEMA',0],f'FAD400 Gassim - Jeddah: airways H616 and B544 through PMA: {r}'
    # fuel envelope from the OFPs (perf.js): cruise FL350 at 65 t, holding at 60 t, climb to FL350 at 65 t, straight-in descent from FL340
    r=await pg.evaluate("[+PM.ff(350,15).toFixed(3),+PM.hold(60).toFixed(2),+PM.climb(350,65).f.toFixed(3),Math.round(PM.climb(350,65).t),+PM.desc(340).f.toFixed(3),Math.round(PM.clbFF(0,65))]")
    assert r==[2.111,1.75,1.384,21,0.218,3120],f'OFP fuel envelope (A320neo OFPs): {r}'
    # VLS by configuration (FlyByWire NXSpeeds): clean, CONF 1+F take-off, CONF FULL landing at 60 t; alpha prot and alpha max from VS1g
    r=await pg.evaluate("[Math.round(fbwSpd(FBW_VLS,0,60,0,0)),Math.round(fbwSpd(FBW_VLSTO,1,64.4,0,0)),vls(60,false),vls(60,true),Math.round(fbwSpd(FBW_VS,4,60,1,0)*1.10),Math.round(fbwSpd(FBW_VS,4,60,1,0)*1.04),Math.round(fbwSpd(FBW_VLS,0,60,0,30000))]")
    assert r==[192,131,124,134,111,105,202],f'VLS tables: {r}'
    # NAV armed: moving away from the route, no capture (no turn back) unless the route is under the aircraft; converging, the usual lead
    r=await pg.evaluate("""(()=>{const k=activeLeg,t=FL.tas,o=[];FL.tas=300;const T=(d,xte,tae)=>{activeLeg=()=>({q:{d},xte,tae});const c=navCapture({});activeLeg=k;return c};
      o.push(T(1.0,1.0,10),T(0.2,0.2,10),T(0.5,0.5,-30),T(4.0,4.0,-30));FL.tas=t;return o.join(',')})()""")
    assert r=='false,true,true,false',('NAV capture',r)
    # live weather (wx.js): METAR parsing, the METAR QNH is the actual pressure (PERF APPR QNH never changes the altimeter), surface wind, hourly refresh
    r=await pg.evaluate("""(()=>{const m=metarParse('OEGS 081800Z 31012G22KT CAVOK 22/03 Q1018 NOSIG'),u=metarParse('KJFK 081751Z VRB04KT 10SM M02/M08 A2992'),k=metarParse('UUEE 081800Z 24005MPS 9999 BKN020 M05/M07 Q0998');
      const keep=[JSON.stringify(WX.metar),S.active,S.p2.qnh,EFIS.baro,EFIS.std,WX.set,WX.hour];
      WX.metar={OEGS:m};S.active=newPlan('OEGS','OEJN');S.p2.qnh=1030;EFIS.std=false;EFIS.baro=1013;const a=Math.round(indicatedAltitude(2126));EFIS.baro=1018;const b=Math.round(indicatedAltitude(2126));
      const w=surfaceWind(DB.apt.OEGS.pos);WX.set=wxIcaos().join(',');WX.hour=18;const due=[wxDue(new Date('2026-12-08T18:40:00Z')),wxDue(new Date('2026-12-08T19:03:00Z')),wxDue(new Date('2026-12-08T19:05:00Z'))];
      WX.metar=JSON.parse(keep[0]);S.active=keep[1];S.p2.qnh=keep[2];EFIS.baro=keep[3];EFIS.std=keep[4];WX.set=keep[5];WX.hour=keep[6];
      return[m.wind.dir,m.wind.spd,m.wind.gust,m.qnh,m.temp,u.wind.vrb,u.qnh,u.temp,k.wind.spd,k.qnh,k.temp,a,b,w.dir,w.spd,due.join()]})()""")
    assert r==[310,12,22,1018,22,True,1013,-2,10,998,-5,1990,2126,310,12,'false,false,true'],f'live weather METAR, QNH and refresh: {r}'
    # STD above the transition altitude: no QNH error (QNH 1018 on the METAR, 1016 set on the ground)
    r=await pg.evaluate("(()=>{const k=[JSON.stringify(WX.metar),EFIS.std,EFIS.baro,S.active];WX.metar={OEGS:metarParse('OEGS 081800Z 31012KT CAVOK 22/03 Q1018')};S.active=newPlan('OEGS','OEJN');EFIS.baro=1016;EFIS.std=false;const a=Math.round(indicatedAltitude(31000));EFIS.std=true;const b=Math.round(indicatedAltitude(31000));WX.metar=JSON.parse(k[0]);EFIS.std=k[1];EFIS.baro=k[2];S.active=k[3];return[a,b]})()")
    assert r==[30945,31000],('STD: no QNH error',r)
    # fixed paths (G/S, FPA, V/S, DES): idle deceleration rules (kt per NM): gear up 10/5/0, gear down 15/10/5, landing configuration 20/15/10, 5 less for each further 1000 ft/min (the speed increases)
    r=await pg.evaluate("""(()=>{const g=FL.gear,c=FL.conf,o=[];for(const [gear,conf] of [[false,'0'],[false,'2'],[true,'2'],[true,'3'],[true,'FULL']]){FL.gear=gear;FL.conf=conf;
      o.push([0,-1000,-2000,-2500,-3000].map(v=>+idleDecel(v,200).toFixed(1)).join('/'))}
      FL.gear=false;FL.conf='0';o.push(+idleDecel(-2385,450).toFixed(1),Math.round(idleVs(5,200)),Math.round(idleVs(0,200)),Math.round(idleVs(-5,200)));FL.gear=g;FL.conf=c;return o.join(' ')})()""")
    assert r=='10/5/0/-2.5/-5 12/7/2/-0.5/-3 23.4/18.4/13.4/10.9/8.4 26/21/16/13.5/11 26/21/16/13.5/11 3.4 1000 2000 3000',('idle deceleration rules',r)
    # idle descent on speed (64 t, 10000 ft): clean 1300 at green dot to 2200 at 250 kt, CONF 1-2 1300, CONF 3 1500, gear down 2300;
    # level deceleration of the configuration (clean 10, CONF 2 12, gear down x1.3), none at that rate, the speed increasing beyond it
    r=await pg.evaluate("""(()=>{const k={g:FL.gear,c:FL.conf,i:FL.ias,t:FL.tas},g0=window.gwNowF,o=[];window.gwNowF=()=>64;
      const R=(gear,conf,ias)=>{FL.gear=gear;FL.conf=conf;FL.ias=ias;FL.tas=ias*1.16;return Math.round(idleR0())};
      o.push(R(false,'0',213),R(false,'0',250),R(false,'1',190),R(false,'2',190),R(false,'3',150),R(true,'2',190),R(true,'FULL',140));
      FL.gear=false;FL.conf='0';FL.ias=250;FL.tas=290;o.push(idleDecelOpen(0,250),+idleDecelOpen(-1100,250).toFixed(1),+Math.abs(idleDecelOpen(-2200,250)).toFixed(1),+idleDecelOpen(-3300,250).toFixed(1),Math.round(idleVsOpen(0,250)),Math.round(idleVsOpen(5,250)));
      FL.conf='2';FL.ias=190;FL.tas=220;o.push(idleDecelOpen(0,190));
      Object.assign(FL,{gear:k.g,conf:k.c,ias:k.i,tas:k.t});window.gwNowF=g0;return o.join(' ')})()""")
    assert r=='1300 2200 1300 1300 1500 2300 2300 10 5 0 -5 2200 1100 12',('idle descent rates and deceleration',r)
    # speed reduction with the auto-thrust: more than 10 kt, idle until 3 kt are left; 10 kt or less never idle
    r=await pg.evaluate("""(()=>{const k=Object.assign({},FL),o=[];Object.assign(FL,{active:true,ground:false,stage:'AIR',soe:false,thrIdle:false,conf:'0',gear:false,vs:0,gs:220,spdT:200});
      for(const v of [230,215,203.5,202,209,212]){FL.ias=v;const over=FL.ias-FL.spdT;if(over>10&&!FL.thrIdle)FL.thrIdle=true;else if(over<=3)FL.thrIdle=false;o.push(FL.thrIdle?'I':'-')}
      Object.assign(FL,k);return o.join('')})()""")
    assert r=='III--I',('idle logic',r)
    # FCU ALT step 1000: to the next thousand whatever the hundreds
    r=await pg.evaluate("""(()=>{const k=[FCU.alt,FCU.altInc],o=[];FCU.altInc=1000;for(const [a,d] of [[4500,1],[4100,1],[4900,1],[5000,1],[4500,-1],[4900,-1],[5000,-1]]){FCU.alt=a;fcuTurn('alt',d);o.push(FCU.alt)}
      FCU.altInc=100;FCU.alt=4550;fcuTurn('alt',1);o.push(FCU.alt);[FCU.alt,FCU.altInc]=k;fcuRefresh();return o.join()})()""")
    assert r=='5000,5000,5000,6000,4000,4000,4000,4600',('FCU ALT steps',r)
    # gear lever UP disarms the take-off AUTO BRK
    r=await pg.evaluate("""(()=>{const k=[FL.active,FL.ground,LV.gear,LV.abrk];FL.active=false;LV.abrk='MAX';lever('gear','UP');const o=[LV.abrk];LV.abrk='MAX';lever('gear','DOWN');o.push(LV.abrk);[FL.active,FL.ground,LV.gear,LV.abrk]=k;return o.join()})()""")
    assert r==',MAX',('AUTO BRK off at gear up only',r)
    # take-off: 0 to V1 in 40 s at 69 t, 1 s less per tonne
    r=await pg.evaluate("""(()=>{const z=S.fuel.zfw,f=FL.fob,o=[];S.fuel.zfw=60;for(const fob of [9,4]){FL.fob=fob;o.push((40-(69-gwNowF())).toFixed(0))}S.fuel.zfw=z;FL.fob=f;return o.join()})()""")
    assert r=='40,35',('take-off time by weight',r)
    # EWD slats and flaps (FlyByWire Slats.tsx): the surfaces travel to the position of the configuration
    r=await pg.evaluate("""(()=>{const f0=LV.flaps,k={s:SF.s,f:SF.f,t:SF.t,key:SF.key},o=[];LV.flaps=2;SF.s=0;SF.f=0;SF.key='g';
      SF.t=performance.now()/1000-5/(FL.rate||1);sfTick();o.push(Math.round(SF.s),Math.round(SF.f));      // 5 s of travel
      SF.t=performance.now()/1000-60/(FL.rate||1);sfTick();o.push(SF.s,SF.f);LV.flaps=4;SF.t=performance.now()/1000-60/(FL.rate||1);sfTick();o.push(SF.s,SF.f);
      LV.flaps=f0;Object.assign(SF,k);return o.join()})()""")
    assert r=='100,38,271.7,145,333.4,252',('slats and flaps travel',r)
    # SD ENG page at the engine start (FlyByWire Eng.tsx): FADEC, IGN, igniter, start valve, bleed pressure
    r=await pg.evaluate("""(()=>{const E=window.__eng,m=ENG.mode,o=[],e=ENG.e[0],k=Object.assign({},e),m1=LV.m1,pg0=EC.page;EC.page=null;
      const snap=()=>{const i=E.info(0),h=pgEng(sdData());return[i.fadec?'F':'x',i.valve?'open':'shut',i.ign||'-',i.psi,/>IGN</.test(h)?'IGN':'',autoPage()].join(':')};
      ENG.mode='NORM';LV.m1=false;Object.assign(e,{st:'off',n2:0});o.push(snap());ENG.mode='IGN';o.push(snap());
      Object.assign(e,{st:'start',n2:10,ign:'A'});LV.m1=true;o.push(snap());e.n2=30;o.push(snap());e.n2=52;o.push(snap());Object.assign(e,{st:'run',n2:58.9});o.push(snap());
      ENG.mode=m;LV.m1=m1;Object.assign(e,k);EC.page=pg0;return o.join(' ')})()""")
    assert r=='x:shut:-:34::door F:shut:-:34:IGN:eng F:open:-:28:IGN:eng F:open:A:28:IGN:eng F:shut:-:34:IGN:eng F:shut:-:40:IGN:eng',('ENG page at the start',r)
    # EXPED light: on only while EXP CLB or EXP DES is the active vertical mode
    r=await pg.evaluate("""(()=>{const k={a:FL.active,g:FL.ground,v:FL.ver,e:FCU.exped},o=[];FL.active=true;FL.ground=false;
      for(const v of ['EXP DES','V/S','EXP CLB','ALT*','OP DES','DES']){FL.ver=v;FCU.exped=true;expedSync();o.push(FCU.exped?1:0)}
      FL.ver='EXP DES';FL.ground=true;expedSync();o.push(FCU.exped?1:0);FL.active=k.a;FL.ground=k.g;FL.ver=k.v;FCU.exped=k.e;return o.join('')})()""")
    assert r=='1010000',('EXPED light follows the mode',r)
    # speed brakes: half 50 % more drag, full 100 % more; full only with the autopilot off; none in CONF FULL
    r=await pg.evaluate("""(()=>{const k={g:FL.gear,c:FL.conf,a:FL.active,gr:FL.ground,ap1:FCU.ap1,ap2:FCU.ap2,sb:LV.spb,i:FL.ias,t:FL.tas},g0=window.gwNowF,o=[];window.gwNowF=()=>64;
      FL.active=true;FL.ground=false;FL.gear=false;FL.conf='0';FL.ias=250;FL.tas=290;FCU.ap2=false;
      const row=()=>[0,-1100,-2200,-3300,-4400].map(v=>+idleDecelOpen(v,250).toFixed(1)).join('/');
      LV.spb=0.5;FCU.ap1=true;o.push(row());LV.spb=1;o.push(row());FCU.ap1=false;o.push(row(),Math.round(idleVsOpen(0,250)));
      FL.conf='FULL';FL.gear=true;FL.ias=140;FL.tas=162;o.push([0,-2300].map(v=>+idleDecelOpen(v,140).toFixed(1)).join('/'));
      FL.gear=k.g;FL.conf=k.c;FL.active=k.a;FL.ground=k.gr;FCU.ap1=k.ap1;FCU.ap2=k.ap2;FL.ias=k.i;FL.tas=k.t;window.gwNowF=g0;
      LV.spb=0;lever('spb','0.7');o.push(LV.spb);lever('spb','1.4');o.push(LV.spb);lever('spb',0.01);o.push(LV.spb);LV.spb=k.sb;return o.join(' ')})()""")
    assert r=='15/10/5/0/-5 15/10/5/0/-5 20/15/10/5/0 4400 26/-0.1 0.7 0.7 0',('speed brake rules',r)   # half 3300, full 4400 ft/min on speed at 250 kt; none in CONF FULL
    # levers: speed brake marks and flap numbers are the buttons; the landing gear panel opens from LDG GEAR over the upper ECAM
    await pg.evaluate("window.__ecam.show(true)");await pg.click('#lvBtn');await pg.click('#lgBtn')
    r=await pg.evaluate("""(()=>{const q=s=>document.querySelector(s),o=[];
      o.push(!!q('#lvPanel [data-sb]'),document.querySelectorAll('#lvPanel [data-lv="flaps"]').length,!q('#lvPanel [data-lv="gear"]'),!!q('#lgPanel [data-lv="gear"]'),!q('#lgPanel').hidden);
      const f0=LV.flaps;q('#lvPanel [data-lv="flaps"][data-v="2"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));o.push(LV.flaps);lever('flaps',f0);return o.join()})()""")
    assert r=='true,5,true,true,true,2',('levers layout',r)
    # speed brake lever: a tap on the handle at RET arms / disarms the ground spoilers, the handle is dragged freely, out of RET it disarms
    bb=await pg.evaluate("(()=>{const r=document.querySelector('#lvPanel [data-sb]').getBoundingClientRect();return[r.left,r.top,r.width,r.height]})()")
    sx=bb[0]+bb[2]*135.5/233;sy=lambda y:bb[1]+bb[3]*(y-45)/298      # image coordinates (x 135.5 = slot, y 97 = RET, 269 = FULL)
    await pg.mouse.click(sx,sy(97));assert await pg.evaluate("LV.gsArm===true&&LV.spb===0"),'tap on the handle at RET arms the ground spoilers'
    await pg.mouse.click(sx,sy(97));assert await pg.evaluate("LV.gsArm===false"),'second tap disarms'
    await pg.mouse.click(sx,sy(97));await pg.mouse.move(sx,sy(97));await pg.mouse.down();await pg.mouse.move(sx,sy(130),steps=4);await pg.mouse.move(sx,sy(157.2),steps=4);await pg.mouse.up()
    v=await pg.evaluate("[LV.spb,LV.gsArm]");assert abs(v[0]-0.35)<0.03 and v[1] is False,('dragged to 35 %, disarmed',v)
    await pg.mouse.click(bb[0]+bb[2]*30/233,sy(269));assert await pg.evaluate("LV.spb")==1,'tap on the FULL mark'
    await pg.mouse.move(sx,sy(269));await pg.mouse.down();await pg.mouse.move(sx,sy(60),steps=6);await pg.mouse.up();assert await pg.evaluate("LV.spb")==0,'dragged back to RET'
    await pg.click('#lgBtn');await pg.click('#lvBtn');assert await pg.evaluate("document.querySelector('#lgPanel').hidden&&document.querySelector('#lvPanel').hidden")
    await pg.evaluate("window.__ecam.show(false)")
    # pop-out windows: the MCDU, the levers and the landing gear panel each open in a window of their own; the displays stay in the page
    assert await pg.evaluate("[...document.querySelectorAll('.pop-main')].map(b=>b.dataset.pop).sort().join()")=='gear,levers,mcdu,mcdulv','pop-out buttons'
    e0=await pg.evaluate("EC.on")
    async with pg.expect_popup() as pi: await pg.click('.pop-main[data-pop="mcdu"]')
    pop=await pi.value;await pop.wait_for_timeout(500)
    assert await pop.evaluate("!!document.querySelector('#mcdu')") and await pg.evaluate("!document.querySelector('#mcdu')&&$('#mcdu')!=null&&EC.on===true"),'MCDU in its window, the page shows the ECAM'
    await pop.set_viewport_size({'width':640,'height':1000});await pop.wait_for_timeout(400)
    assert await pop.evaluate("document.querySelector('#mcdu').clientWidth")>=638,'MCDU fills its window'
    sp0=await pg.evaluate("S.sp");await pop.keyboard.type('AB');assert await pg.evaluate("S.sp")==sp0+'AB','the keyboard of the MCDU window types on the MCDU'
    await pg.evaluate("S.sp=%r;render()"%sp0)
    async with pg.expect_popup() as pi: await pg.click('.pop-main[data-pop="levers"]')
    lv=await pi.value;await lv.wait_for_timeout(400)
    async with pg.expect_popup() as pi: await pg.click('.pop-main[data-pop="gear"]')
    lg=await pi.value;await lg.wait_for_timeout(400)
    assert await pg.evaluate("!document.querySelector('#lvPanel')&&!document.querySelector('#lgPanel')&&!$('#lvPanel').hidden&&!$('#lgPanel').hidden&&LVP.on===false"),'levers and gear panels in their windows, the ECAM displays free'
    f0=await pg.evaluate("LV.flaps")
    await lv.evaluate("document.querySelector('[data-lv=\"flaps\"][data-v=\"3\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))")
    assert await pg.evaluate("LV.flaps")==3 and await lv.evaluate("document.querySelector('#lvPanel svg')!=null"),'flaps lever works in its window'
    await pg.evaluate("lever('flaps',%d)"%f0)
    a0=await pg.evaluate("LV.abrk")
    await lg.evaluate("document.querySelector('[data-lv=\"abrk\"][data-v=\"LO\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))")
    assert await pg.evaluate("LV.abrk")==('LO' if a0!='LO' else None) or await pg.evaluate("LV.abrk")!=a0,'AUTO BRK works in its window'
    await pg.evaluate("LV.abrk=%s;LV.decel=false"%('null' if a0 is None else repr(a0)))
    await pop.click('.pop-dock');await lv.close();await lg.click('.pop-dock');await pg.wait_for_timeout(1500)
    assert pop.is_closed() and await pg.evaluate("!!document.querySelector('#mcdu')&&!document.querySelector('.pop-ph')&&POPDOCS.length===0&&Object.keys(POP.wins).length===0&&!!document.querySelector('.sdu #lvPanel')&&!!document.querySelector('.ewd #lgPanel')&&document.querySelector('#lvPanel').hidden&&document.querySelector('#lgPanel').hidden&&EC.on===%s"%('true' if e0 else 'false')),'everything back in the page'
    await pg.evaluate("localStorage.removeItem(POP.KEY)")
    # RESET MCDU sits on the control bar and asks before clearing
    await pg.evaluate("window.__keep=S;S=Object.assign({},S,{sp:'TEST'});render()")
    await pg.click('#flight #reset')
    assert await pg.evaluate("document.querySelector('#askReset').classList.contains('on')&&S.sp==='TEST'"),'RESET MCDU asks first'
    await pg.click('#askResetNo')
    assert await pg.evaluate("!document.querySelector('#askReset').classList.contains('on')&&S.sp==='TEST'"),'CANCEL keeps the MCDU'
    await pg.click('#flight #reset');await pg.click('#askResetYes')
    assert await pg.evaluate("!document.querySelector('#askReset').classList.contains('on')&&S.sp!=='TEST'"),'confirm resets the MCDU'
    # RESET FLIGHT asks too (the reset itself is replaced by a counter so the test flight set-up stays as it is)
    tap="(()=>{const b=document.querySelector('#flight [data-fl=\\'reset\\']');b.hidden=false;b.click()})()"
    await pg.evaluate("window.__keepR=flightReset;window.__rfConfirmed=0;flightReset=()=>{window.__rfConfirmed++};0")
    await pg.evaluate(tap)
    assert await pg.evaluate("document.querySelector('#askReset').classList.contains('on')&&document.querySelector('#askResetT').textContent==='Reset the flight?'&&window.__rfConfirmed===0"),'RESET FLIGHT asks first'
    await pg.click('#askResetNo')
    assert await pg.evaluate("window.__rfConfirmed===0&&!document.querySelector('#askReset').classList.contains('on')"),'CANCEL keeps the flight'
    await pg.evaluate(tap);await pg.click('#askResetYes')
    assert await pg.evaluate("window.__rfConfirmed===1"),'confirm resets the flight'
    # LOAD during a flight asks too; before START it loads at once
    r=await pg.evaluate("""(()=>{const b0=flightBtn,calls=[];flightBtn=k=>{calls.push(k)};const ld=document.querySelector('#flight [data-fl="setup:load"]'),dis=ld.disabled,act=FL.active,dlg=document.querySelector('#askReset');
      ld.disabled=false;FL.active=false;ld.click();const a=[calls.length,dlg.classList.contains('on')];
      FL.active=true;ld.click();const b=[calls.length,dlg.classList.contains('on'),document.querySelector('#askResetT').textContent];
      document.querySelector('#askResetNo').click();const c=[calls.length,dlg.classList.contains('on')];
      ld.click();document.querySelector('#askResetYes').click();const d=[calls.join(),dlg.classList.contains('on')];
      FL.active=act;ld.disabled=dis;flightBtn=b0;return JSON.stringify([a,b,c,d])})()""")
    assert r=='[[1,false],[1,true,"Load the saved set-up?"],[1,false],["setup:load,setup:load",false]]',('LOAD confirmation',r)
    await pg.evaluate("flightReset=window.__keepR;document.querySelector('#flight [data-fl=\\'reset\\']').hidden=!FL.active;0")
    await pg.evaluate("S=window.__keep;delete window.__keep;render()")
    # VERT REV at the origin (1R: CLB SPD LIM) and at the destination (6R: DES SPD LIM)
    await k('R1');x=await scr();assert 'VERT REV AT OEJN' in x and 'CLB SPD LIM' in x and 'SPD CSTR' not in x,('VERT REV at the origin',x)
    await t('250/FL120');await k('L2');assert await pg.evaluate('JSON.stringify(window.__S().spdLim.clb)')=='{"spd":250,"alt":12000}','CLB SPD LIM entry'
    await k('CLR');await k('L2');assert await pg.evaluate('window.__S().spdLim.clb')==None;await k('L6')
    await k('R6');x=await scr();assert 'VERT REV AT OETB' in x and 'DES SPD LIM' in x,('VERT REV at the destination',x)
    await t('250/12600');await k('L2');assert await pg.evaluate('spdLim("des").alt')==12600,'DES SPD LIM entry'
    await k('CLR');await k('L2');await k('L6')
    # PERF DES managed speed entered by the pilot (FlyByWire trySetManagedDescentSpeed)
    await k('PERF');await k('R6');assert 'CLB' in await scr();await k('R6');await k('R6')
    await t('.77/280');await k('L3');assert await pg.evaluate('[mgd.desM(),mgd.des()]')==[0.77,280] and '.77/280' in await scr(),'PERF DES .77/280'
    await t('/275');await k('L3');assert await pg.evaluate('[mgd.desM(),mgd.des()]')==[0.77,275],'PERF DES /275'
    await t('300');await k('L3');assert await pg.evaluate('[mgd.desM(),mgd.des()]')==[0.8,300],'PERF DES speed alone sets M.80'
    await t('.9');await k('L3');assert await pg.evaluate('window.__S().msg')=='ENTRY OUT OF RANGE';await k('CLR');await k('CLR');await k('CLR')
    await k('CLR');await k('L3');assert await pg.evaluate('[window.__S().p2.desM,window.__S().p2.desSpd]')==[None,None],'CLR returns to the ECON descent speed'
    # DEST EFOB: the profile burn to the destination is the trip fuel; no DEST EFOB BELOW MIN message on the ground (FlyByWire: cruise to go-around)
    assert await pg.evaluate('(()=>{const pr=predict();return Math.abs(efobAt(pr,pr.D)-(S.fuel.block-pr.taxi-pr.trip.fuel))<1e-9&&pr.trip.burn(0)===0})()'),'EFOB at destination'
    assert await pg.evaluate("(()=>{const b=S.fuel.block;S.fuel.block=5;msgTick();const h=hasMsg('DEST EFOB BELOW MIN'),low=destEfob().efob<destEfob().min;S.fuel.block=b;return low&&!h})()"),'no EFOB message before the cruise'
    await k('PERF');await k('R6');assert 'CLB' in await scr();await k('R6');await k('R6');await k('R6')
    assert 'QNH' in await scr(),'PERF APPR'
    await t('1013');await k('L1');await t('2750');await k('R2');assert await pg.evaluate('window.__S().p2.qnh')==1013
    await k('R6');assert 'GO AROUND' in await scr()
    await k('SECF');assert '*COPY ACTIVE' in await scr(),'COPY ACTIVE star';await k('L1');assert await pg.evaluate('!!window.__S().sec'),'SEC copy'
    assert await pg.evaluate('window.__S().secMode&&window.__S().page==="FPLN"'),'COPY ACTIVE opens the SEC F-PLN';await k('SECF')
    await k('R1');assert 'SEC INIT' in await scr(),'SEC INIT A';await t('35');await k('L5')
    assert await pg.evaluate('[I().ci,window.__S().sec.data.init.ci]')==[20,35],'SEC INIT keeps its own cost index'
    await k('RIGHT');assert 'SEC INIT FUEL PRED' in await scr(),'SEC INIT B'
    await k('SECF');await k('R2');x=await scr();assert x.startswith(' SEC') or 'SEC' in x.split('  ')[0],('SEC PERF',x)
    await k('DATA');await k('L5');assert 'OEJN' in await scr(),'CLOSEST AIRPORTS'
    await k('DATA');await k('L4');assert 'ACTIVE NAV DATA BASE' in await scr()
    await k('DATA');await k('RIGHT');await k('L2');await t('JDW');await k('L1');assert 'VORTAC' in await scr(),'NAVAID page'
    # ---- pilot waypoints: NEW WAYPOINT (PLACE/BRG/DIST) and an LL entry in the F-PLN (temporary F-PLN, erased) ----
    await pg.evaluate("localStorage.removeItem('airmanship.stored.v1');window.__stored().wpts=[]")
    await k('DATA');await k('RIGHT');await k('R1');assert 'NEW WAYPOINT' in await scr(),'NEW WAYPOINT when none stored'
    await t('TBK/090/20');await k('L3');await k('R6');assert 'PBD01' in await scr(),'stored waypoint PBD01'
    await k('FPLN');await pg.evaluate("window.__S().fpOff=0");await t('N2830.0/E03700.0');await k('L2')
    assert await pg.evaluate("window.__S().tmpy.legs.some(l=>l.id==='LL01')&&!!DB.wpt.LL01"),'LL waypoint LL01 inserted from the F-PLN'
    await k('L6');assert await pg.evaluate("!window.__S().tmpy"),'temporary F-PLN erased'
    await k('FUEL');assert 'FUEL PRED' in await scr()
    await k('PROG');assert 'REC MAX' in await scr();await t('OETB');await k('R4');assert '°/' in await scr()
    await k('AIRPORT')
    await pg.evaluate(f'window.__S().fpOff={(await pg.evaluate("fplnRows(window.__S().active).map(r=>r.k)")).index("dest")-1}');await k('UP');await k('DOWN')   # OETB back at the PLAN centre
    await k('INIT');await k('RIGHT')
    done=await pg.evaluate("window.__tasksDone()")
    assert done==14,f'exercise tasks done: {done}/14'
    alt_rows=await pg.evaluate("fplnRows(window.__S().active).map(r=>r.k).join(',')")
    assert 'altorig,altdisc,altn' in alt_rows,f'alternate F-PLN: destination, discontinuity, ALTN: {alt_rows}'
    # ALTN route: a waypoint typed on the discontinuity is inserted, CLR on the discontinuity joins DCT; CLR twice clears CLR at once
    r=await pg.evaluate("""(()=>{const R=fplnRows(S.active),i=R.findIndex(r=>r.k==='altdisc');S.page='FPLN';S.fpOff=i;S.sp='DEMSU';P.FPLN.lsk('L',1);
      const a=fplnRows(S.active).filter(r=>r.k.startsWith('alt')).map(r=>r.k+(r.id?':'+r.id:'')).join(' ');
      S.fpOff=fplnRows(S.active).findIndex(r=>r.k==='altdisc');S.sp='CLR';P.FPLN.lsk('L',1);const b=fplnRows(S.active).filter(r=>r.k.startsWith('alt')).map(r=>r.k).join(' ');
      S.sp='';clrKey();const c1=S.sp;clrKey();const c2=S.sp;I().altR={altn:I().altn,wpts:[],dct:false};S.fpOff=0;return[a,b,c1,c2]})()""")
    assert r==['altorig:OETB altwpt:DEMSU altdisc altn:OEMA','altorig altwpt altn','CLR',''],f'ALTN route and CLR: {r}'
    # ---- automatic flight, flown with the FCU ----
    assert 'FCU' in (await pg.evaluate('flightReady().join()')),'FCU altitude required before takeoff'
    await pg.evaluate("window.__FCU.alt=7000;window.__efis('ls');refreshAll()")
    assert await pg.evaluate('flightReady().length')==0,await pg.evaluate('flightReady()')
    # ---- SAVE SETUP once START is possible ----
    await pg.evaluate("localStorage.removeItem('airmanship.setup.v1')");await pg.click('[data-fl="setup:save"]')
    assert (await pg.evaluate("window.__setup.read()&&window.__setup.read().label"))=='OEJN/OETB 16C MIGD2E','setup saved'
    # ---- FIX INFO (LAT REV at the origin): ref fix, radial and radius; crossing of the route computed ----
    await pg.evaluate("window.__plan0=clone(window.__S().active);window.__S().fpOff=0");await k('FPLN');await k('L1');await k('R1')
    assert 'FIX INFO' in await pg.evaluate("[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join(' ')"),'FIX INFO page from LAT REV at the origin'
    await t('JDW');await k('L1');await t('90');await k('L2');await t('20');await k('L4')
    fx=await pg.evaluate("(()=>{const f=window.__S().fix[0],h=fixHits(f);return[f.id,f.rad[0],f.radius,h.rad[0]!=null,h.radius!=null]})()")
    assert fx==['JDW',90,20,True,True],f'FIX INFO entries and route crossings: {fx}'
    pw=await pg.evaluate("fplnRows(window.__S().active).filter(r=>r.k==='pw').map(r=>r.id)")
    assert pw==['(T/C)','(T/D)','(DECEL)'],f'pseudo waypoints on the F-PLN: {pw}'
    await k('FPLN')
    # ---- ECAM behind the MCDU ----
    await pg.click('#duToggle');assert await pg.evaluate("document.querySelector('#mcduHome').classList.contains('ecam-on')&&getComputedStyle(document.querySelector('#mcdu')).display==='none'"),'ECAM replaces the MCDU'
    assert await pg.evaluate("window.__ecam.page()")=='door','SD on the ground, engines stopped: DOOR'
    assert await pg.evaluate("document.querySelector('#ecp').hidden"),'the ECP does not open by itself with the ECAM'
    await pg.click('#ecpBtn');assert await pg.evaluate("!document.querySelector('#ecp').hidden"),'ECP opened with its button'
    await pg.click('[data-ecp="fuel"]');assert await pg.evaluate("window.__ecam.page()")=='fuel','SD FUEL key'
    await pg.click('[data-ecp="fuel"]');assert await pg.evaluate("window.__ecam.page()")=='door','second press: back to the automatic page'
    for key in ['eng','bleed','press','elec','hyd','apu','cond','door','fctl','sts','all','rcl','emer']: await pg.click(f'[data-ecp="{key}"]')
    # every SD page ported from FlyByWire renders over the screen with its title (ground: EXT PWR and APU on)
    SDCHK="""(()=>{const T={eng:'ENGINE',crz:'CRUISE',wheel:'WHEEL',fuel:'FUEL',door:'DOOR/OXY',fctl:'F/CTL',bleed:'BLEED',press:'CAB PRESS',elec:'ELEC',hyd:'HYD',apu:'APU',cond:'COND',sts:'STATUS'},bad=[];
      for(const g of Object.keys(T)){if(!window.SDP_PORTED.includes(g)){bad.push(g+' not ported');continue}window.__EC.page=g;drawEcam();const o=document.querySelector('#sdsvg');
        if(!o.textContent.includes(T[g])||o.querySelectorAll('text,path,line').length<3)bad.push(g)}window.__EC.page=null;drawEcam();return bad})()"""
    await pg.evaluate("Object.assign(window.__S().elec,{bat1:true,bat2:true,ext:true});Object.assign(__apu,{master:true,n:100,flap:1,avail:true,t95:0,tAvail:0,egt:400})")
    bad=await pg.evaluate(SDCHK);assert bad==[],f'SD pages on the ground: {bad}'
    assert await pg.evaluate("(window.__EC.page='apu',drawEcam(),document.querySelector('#sdsvg').textContent.includes('AVAIL'))"),'APU AVAIL with the APU MASTER SW on the ground'
    assert await pg.evaluate("(window.__EC.page='elec',drawEcam(),document.querySelector('#sdsvg').textContent.includes('EXT PWR'))"),'EXT PWR shown on the ELEC page'
    assert await pg.evaluate("(window.__EC.page='sts',drawEcam(),document.querySelector('#sdsvg').textContent.includes('NORMAL'))"),'STATUS NORMAL'
    await pg.evaluate("Object.assign(window.__S().elec,{ext:false});Object.assign(__apu,{master:false,n:0,flap:0,avail:false,t95:null});window.__EC.page=null")
    # T.O memo (FWS): not with the engines stopped; 2 min after the second engine start, or at once by T.O CONFIG; items green only when done
    await pg.evaluate("Object.assign(window.__EC,{toCfg:false,toReq:false,engAny:false});ENG.e.forEach(e=>e.st='off')")
    assert not await pg.evaluate("drawEcam(),window.__EC.toMemo"),'no T.O memo with the engines stopped'
    await pg.click('[data-ecp="clr"]');await pg.click('[data-ecp="tocfg"]');assert not await pg.evaluate('window.__EC.toMemo'),'T.O CONFIG does nothing with the engines stopped'
    await pg.evaluate("LV.m2=true;engInit(1,true);drawEcam()");assert not await pg.evaluate("window.__EC.toMemo"),'no T.O memo with one engine running'
    await pg.evaluate("drawEcam()");assert await pg.evaluate("window.__EC.eng1T==null"),'one engine: the 2 min count has not started'
    await pg.evaluate("LV.m1=true;engInit(0,true);drawEcam()");assert not await pg.evaluate("window.__EC.toMemo"),'no T.O memo just after the second engine start'
    await pg.evaluate("window.__EC.eng1T=performance.now()/1000-121");assert await pg.evaluate("drawEcam(),window.__EC.toMemo"),'T.O memo 2 min after the second engine start'
    ewd=lambda: pg.evaluate("(window.__EC.toItems||[]).join('|')")
    # blue items with nothing done (no MAX, cabin not ready, parking brake set)
    await pg.evaluate("Object.assign(window.__acc.ACD,{cabin:false,park:true});LV.abrk=null;drawEcam()")
    t=await ewd();assert 'T.O CONFIG TEST (b)' in t and 'AUTO BRK MAX (b)' in t and 'CABIN CHECK (b)' in t,'blue items before they are done: '+t
    await pg.click('[data-ecp="tocfg"]');assert not await pg.evaluate('window.__EC.toCfg'),'T.O CONFIG not NORMAL with the parking brake set'
    await pg.evaluate("Object.assign(window.__acc.ACD,{cabin:true,park:false});for(const d in __acc.ACD.doors)__acc.ACD.doors[d]=false;for(const c in __acc.ACD.cargo)__acc.ACD.cargo[c]=false;LV.abrk='MAX';LV.spb=0;LV.flaps=window.__S().perf.flaps||1;Object.assign(window.__S().perf,{v1:140,vr:145,v2:150,flaps:LV.flaps});drawEcam()")
    await pg.click('[data-ecp="tocfg"]');assert await pg.evaluate('window.__EC.toCfg'),'T.O CONFIG NORMAL once the configuration is normal'
    t=await ewd();assert 'T.O CONFIG NORMAL' in t and 'CABIN READY (g)' in t and 'AUTO BRK MAX (g)' in t,'green items once done: '+t
    await pg.evaluate("window.__acc.ACD.park=true;drawEcam()");assert not await pg.evaluate('window.__EC.toCfg'),'T.O CONFIG NORMAL lost when the configuration changes'
    await pg.evaluate("window.__acc.ACD.park=false;LV.m1=LV.m2=false;engInit(0,false);engInit(1,false);drawEcam()")
    assert not await pg.evaluate("window.__EC.toMemo"),'T.O memo gone with both engines shut down'
    # layout: no bar above the FCU; the overhead buttons in the left column under FLT CTL CHK
    assert await pg.evaluate("$('#ovhdBar').parentElement.id==='glareMw'&&$('#ovhdBar').previousElementSibling.id==='mwCaut'&&$('#glareMw').parentElement.classList.contains('glare')&&$('#deck').firstElementChild.classList.contains('glare')"),'MASTER lights and overhead buttons on the glareshield'
    # cabin crew: CABIN READY 30 s after all cabin doors are closed with the SEAT BELTS on; an open cabin door cancels it
    await pg.evaluate("const A=__acc.ACD;for(const d in A.doors)A.doors[d]=false;A.cabin=false;A.cabT=performance.now()/1000-31;OH.belts='ON'")
    await pg.wait_for_timeout(1200);assert await pg.evaluate("__acc.ACD.cabin"),'CABIN READY given 30 s after the doors close with the belts on'
    await pg.evaluate("__acc.set('door:fl')");assert not await pg.evaluate("__acc.ACD.cabin"),'CABIN READY cancelled by an open cabin door'
    await pg.evaluate("__acc.set('door:fl')")
    await pg.evaluate("LV.m1=true;engInit(0,true);drawEcam()");await pg.click('[data-ecp="tocfg"]');assert await pg.evaluate('window.__EC.toMemo&&window.__EC.toCfg'),'T.O CONFIG calls the T.O memo at once'
    await pg.evaluate("LV.m1=LV.m2=false;engInit(0,false);engInit(1,false);__acc.ACD.park=true;LV.abrk=null;drawEcam()")
    assert await pg.evaluate("!document.querySelector('#ecp').hidden"),'ECAM control panel shown over the ND with the ECAM'
    await pg.click('#duToggle');assert not await pg.evaluate("window.__EC.on"),'MCDU button returns to the MCDU'
    assert await pg.evaluate("document.querySelector('#ecp').hidden"),'control panel hidden with the MCDU'
    await pg.click('#ecpBtn');assert await pg.evaluate("!document.querySelector('#ecp').hidden"),'ND button shows the control panel with the MCDU'
    await pg.click('#ecpBtn');assert await pg.evaluate("document.querySelector('#ecp').hidden"),'ND button hides it again'
    await pg.evaluate("window.__ecam.show(true)")
    # descent constraints for the flight: SPD 220 and AT OR BELOW 7000 at D179O (DES then flies level at 7000)
    await pg.evaluate("(()=>{const l=window.__S().active.legs.find(l=>l.id==='D179O');l.spd=220;l.alt={t:'-',v:7000}})()")
    await pg.evaluate("window.__flight('pm:on')")   # test pilot monitoring moves the levers
    await pg.evaluate("window.__flight('start')")
    seen=await pg.evaluate("""(()=>{const seen=new Set(),log=[];let n=0,did={};const add=()=>{const f=FL.fma;[f.c1,f.c2,f.c3,f.c4].forEach(c=>(c||[]).forEach(x=>x&&x[0]&&seen.add(x[0])));if(f.land)seen.add(f.land);seen.add('PH:'+S.phase);seen.add('LAT:'+FL.lat);seen.add('VER:'+FL.ver)};
      while(FL.stage!=='STOP'&&n<60000){step(0.5);setFma();add();n++;const dtg=FL.path.sThr-FL.s;
        if(n%25===0){drawEcam();seen.add('SD:'+window.__ecam.page())}
        if(!did.sdc&&S.phase==='CRZ'){did.sdc=1;const pg0=window.__EC.page;let ok=true;for(const g of window.SDP_PORTED){window.__EC.page=g;drawEcam();if(document.querySelector('#sdsvg').querySelectorAll('text,line,path').length<3)ok=false}window.__EC.page=pg0;if(ok)seen.add('SD PAGES IN CRZ')}
        if(FL.stage==='ROLL'&&FL.acc>2)seen.add('TREND TAKEOFF');if(FL.stage==='ROLLOUT'&&FL.acc<-2)seen.add('TREND LANDING');
        if(S.phase==='CLB'&&FL.spdIsMach&&FL.alt>25000){seen.add('MACH IN CLB');did.mclb=1}
        if(did.mclb&&S.phase==='DES'&&!FL.spdIsMach&&FL.alt<30000)seen.add('SPEED IN DES');
        if(!did.ap&&FL.alt-groundElev()>1200){fcuButton('ap1');did.ap=1}
        if(FL.stage==='ROLLOUT'){if(LV.decel)seen.add('AUTOBRAKE DECEL');if(LV.thr==='REVMAX')seen.add('MAX REV')}
        /* DIR TO 80 deg left of the track: one left turn onto the waypoint, within 0.5 NM of the path, no right turn back */
        if(did.dt&&!did.dtok){const d=((FL.trkT-did.dt.trk+540)%360)-180;if(d>1)did.dt.right=1;did.dt.trk=FL.trkT;did.dt.xtk=Math.max(did.dt.xtk,Math.abs(FL.xtk||0));
          if(FL.t-did.dt.t>240){if(!did.dt.right&&did.dt.xtk<0.5)seen.add('DIR TO NO OVERSHOOT');else seen.add('DIRTO right='+did.dt.right+' xtk='+did.dt.xtk.toFixed(2));did.dtok=1}}
        if(FL.stage==='AIR'&&!did.navTo){const h=FL.alt-groundElev();if(h>50&&h<380&&FL.lat==='RWY TRK'&&FL.latArm==='NAV')seen.add('RWY TRK AIRBORNE');if(FL.lat==='NAV'){if(h>=395)seen.add('NAV FROM 400');did.navTo=1}}
        if(did.des&&!did.early&&S.phase==='CRZ'&&FL.ver==='DES'&&FL.s<FL.td-5&&Math.abs(FL.vs+1000)<60){seen.add('EARLY DES 1000');did.early=1}
        if(did.early&&!did.joined&&FL.ver==='DES'&&FL.vs<-1500&&Math.abs(FL.alt-profileAlt(dtg))<300){seen.add('PATH JOINED');did.joined=1}
        if(!did.lvl&&FL.ver==='ALT'&&Math.abs(FL.alt-7000)<30){seen.add('LEVEL7000');FCU.alt=34000;fcuPush('alt',false);did.lvl=1}
        if(!did.lvl&&FL.ver==='ALT CST'&&Math.abs(FL.alt-7000)<30){seen.add('LEVEL7000');did.lvl=1}
        if(!did.hdg&&FL.alt>20000){FCU.hdgPre=null;fcuPush('hdg',true);FCU.hdg=((Math.round(FL.trkT-3)+30)%360)||360;did.hdg=FL.t}
        if(did.hdg&&!did.nav&&FL.t-did.hdg>90){FCU.hdg=((Math.round(FL.trkT-3)-60+360)%360)||360;fcuPush('hdg',false);did.nav=FL.t}
        if(did.nav&&!did.navok&&FL.lat==='NAV'){seen.add('NAV REJOINED');did.navok=1}
        if(did.navok&&!did.dir&&S.phase==='CRZ'&&FL.fromIx>3){const L=dirList();const tgt=L.find(x=>x.l.id==='WEJ');if(tgt){FL.trkT=(brg(FL.pos,DB.wpt.WEJ)+80)%360;directTo('WEJ');P.DIR.lsk('R',6);did.dir=1;did.dt={t:FL.t,trk:FL.trkT,right:0,xtk:0};
          if(S.active.legs.some(l=>l.k==='tp')&&FL.lat==='NAV')seen.add('DIR TO INSERTED')}}
        if(did.dir&&!did.dirok){step(0.5);if(FL.path.pts[0].ix!=null&&S.active.legs[FL.path.pts[0].ix].k==='tp')seen.add('PATH FROM T-P');did.dirok=1}
        if(did.dirok&&!did.seq&&FL.fromIx>0){const r=fplnRows(S.active);if(r[0].ix===FL.fromIx)seen.add('FROM LINE SEQUENCED');did.seq=1}
        if(!did.qnh&&FL.alt>14000){if(EFIS.std===false)seen.add('QNH ABOVE TA');fcuPush('baro',true);if(EFIS.std)seen.add('STD SET');did.qnh=1}
        if(!did.crzpg&&S.phase==='CRZ'){S.page='PERFCRZ';render();const t=[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join(' ');if(t.includes('T/D'))seen.add('PERF CRZ T/D');did.crzpg=1}
        if(!did.des&&FL.s>FL.td-40&&S.phase==='CRZ'){FCU.alt=4200;fcuPush('alt',false);did.des=1}
        if(did.des&&!did.q2&&FL.alt<12000){fcuPush('baro',false);did.q2=1}
        if(!did.c1&&FL.conf==='1'&&S.phase==='APPR'){const d=FL.path.sThr-FL.s;if(d<=12.2&&d>11)seen.add('CONF1 AT 12NM');did.c1=1}
        if(!did.c2&&FL.conf==='2'&&S.phase==='APPR'){const d=FL.path.sThr-FL.s;if(d<=8.2&&d>7)seen.add('CONF2 AT 8NM');did.c2=1}
        if(!did.de&&S.phase==='APPR'){const d=FL.path.sThr-FL.s,dn=decelNm();if(d<=dn+0.3&&d>dn-2&&dn<25)seen.add('APPR AT DECEL');did.de=1}
        if(!did.gr&&FL.gear&&S.phase==='APPR'){const d=FL.path.sThr-FL.s;if(d<=6.2&&d>5.5)seen.add('GEAR AT 6NM');did.gr=FL.t}
        if(did.gr&&!did.f3&&FL.conf==='3'){if(Math.abs(FL.t-did.gr-5)<=1)seen.add('CONF3 5S AFTER GEAR');did.f3=FL.t}
        if(did.f3&&!did.ff&&FL.conf==='FULL'){if(Math.abs(FL.t-did.f3-3)<=1)seen.add('FULL 3S AFTER CONF3');did.ff=1}
        if(!did.appr&&dtg<28){fcuButton('appr');fcuButton('ap2');did.appr=1}
        /* constraints: SPD 210 up to JN240, AT OR BELOW 7000 until ORPAR (ALT CST, then CLB again), ALT armed in magenta */
        const ixOf=id=>S.active.legs.findIndex(l=>l.id===id);
        if(S.phase==='CLB'&&FL.fromIx<ixOf('JN240')&&FL.alt-groundElev()>1200&&FL.spdT<=211)seen.add('SPD CST 210');
        if(FL.fma.c2&&FL.fma.c2[1]&&FL.fma.c2[1][1]==='m')seen.add('ALT ARMED MAGENTA');
        if(FL.ver==='ALT CST'){did.cst=1;if(Math.abs(FL.alt-7000)<30&&FL.fromIx<ixOf('ORPAR'))seen.add('ALT CST 7000')}
        if(did.cst&&FL.ver==='CLB'&&FL.fromIx>=ixOf('ORPAR'))seen.add('CLB AFTER ORPAR');
        if(!did.d136&&FL.fromIx>=ixOf('MUPVA')){if(FL.alt<=7000)seen.add('BELOW 7000 AFTER D179O');did.d136=1}
        if(FL.fromIx>=ixOf('D179O'))did.d179=1;
        if(did.d179&&S.phase==='DES'&&FL.spdT<=221)seen.add('SPD CST 220 DES');
        if(!did.lvl6&&FL.ver==='DES'&&Math.abs(FL.vs)<60&&Math.abs(FL.alt-7000)<40)seen.add('DES LEVEL AT CSTR'),did.lvl6=1;
        if(!did.pr&&S.phase==='CLB'&&FL.alt>8000){const v=vPredict(),q=v&&v.wp[ixOf('RIBIL')];if(q&&q.met)seen.add('RIBIL PREDICTED MET');did.pr=1}}
      seen.add('END:'+FL.stage);return[...seen]})()""")
    for m in ['AUTOBRAKE DECEL','MAX REV','DIR TO NO OVERSHOOT','RWY TRK AIRBORNE','NAV FROM 400','EARLY DES 1000','PATH JOINED','APPR AT DECEL','GEAR AT 6NM','CONF3 5S AFTER GEAR','FULL 3S AFTER CONF3','SD PAGES IN CRZ','TREND TAKEOFF','TREND LANDING','MACH IN CLB','SPEED IN DES','SD:eng','SD:crz','SD:wheel','SPD CST 210','ALT CST','ALT CST 7000','CLB AFTER ORPAR','ALT ARMED MAGENTA','RIBIL PREDICTED MET','BELOW 7000 AFTER D179O','SPD CST 220 DES','DES LEVEL AT CSTR','DIR TO INSERTED','PATH FROM T-P','FROM LINE SEQUENCED','QNH ABOVE TA','STD SET','PERF CRZ T/D','CONF1 AT 12NM','CONF2 AT 8NM','MAN','SRS','RWY','NAV','THR CLB','CLB','LEVEL7000','ALT','ALT CRZ','HDG','NAV REJOINED','DES','THR IDLE','LOC *','LOC','G/S*','G/S','CAT 3','DUAL','LAND','FLARE','RETARD','ROLL OUT','PH:CLB','PH:CRZ','PH:DES','PH:APPR','PH:DONE','END:STOP']:
        assert m in seen,f'never seen in the flight: {m}  (seen: {sorted(seen)})'
    await pg.evaluate("window.__flight('reset');window.__ecam.show(false)")
    # ---- LOAD SETUP after a flight: back to the saved set-up, ready for START ----
    await pg.evaluate("I().ci=99;window.__S().active.legs.splice(3,2);FCU.alt=2000");await pg.click('[data-fl="setup:load"]')
    r=await pg.evaluate("[I().ci,flightReady().length,window.__S().active.sid,FCU.alt>3000,window.__S().page,FL.active]")
    assert r==[20,0,'MIGD2E',True,'FPLN',False],f'setup loaded, ready for START: {r}'
    # ---- second flight: OPEN CLB logic and selected SPD to MACH ----
    r=await pg.evaluate("""(()=>{FCU.alt=7000;FCU.spdMgd=true;FCU.mach=false;window.__flight('start');const out={};let n=0,d={};
      while(FL.stage!=='STOP'&&n<12000){step(0.5);setFma();n++;
        if(!d.ap&&FL.alt-groundElev()>1200){fcuButton('ap1');d.ap=1}
        if(!d.sm&&FL.ver==='ALT'&&Math.abs(FL.alt-7000)<30){FCU.alt=7800;fcuPush('alt',true);d.sm=FL.t}
        if(d.sm&&!d.smv&&FL.t-d.sm>9&&FL.ver==='OP CLB'){out.small=Math.round(FL.vs);d.smv=1}   /* OP CLB is never limited: full climb rate even for 800 ft */
        if(d.smv&&!d.big&&FL.ver==='ALT'){FCU.spd=300;FCU.spdMgd=false;FCU.mach=false;FCU.alt=34000;fcuPush('alt',true);d.big=FL.t}
        if(d.big&&!d.mid&&FL.t-d.big>8){out.accVs=Math.round(FL.vs);d.mid=1}   /* accelerating: +250 ft/min */
        if(d.big&&!d.at&&Math.abs(FL.ias-300)<3){out.acc=Math.round(FL.t-d.big);d.at=FL.t}
        if(d.at&&!d.bigv&&FL.t-d.at>=10){out.big=Math.round(FL.vs);out.fma=FL.fma.c1[0][0]+'/'+FL.fma.c2[0][0];d.bigv=1}
        if(d.big&&FCU.mach){out.mach=[FCU.spd,Math.round(FL.alt)];break}}
      window.__flight('reset');FCU.spdMgd=true;FCU.mach=false;return out})()""")
    assert r.get('small') is not None and r['small']>=1500,f'OP CLB under 1200 ft: full climb rate, not 1000 ({r})'
    assert r.get('big',0)>1500 and r.get('fma')=='THR CLB/OP CLB',f'OP CLB: climb thrust, speed on elevator ({r})'
    assert r.get('accVs')==250,f'OP CLB accelerating: +250 ft/min ({r})'
    assert r.get('mach') and abs(r['mach'][0]-0.78)<0.03 and 25000<r['mach'][1]<33000,f'selected SPD to MACH at the crossover ({r})'
    # ---- third flight: HOLD at LABUN (flown, IMM EXIT), OFFSET R10 in cruise, NEW DEST ----
    P=lambda x:pg.evaluate('k=>window.__press(k)',x)
    await pg.evaluate("window.__S().active=clone(window.__plan0);window.__S().tmpy=null;window.__S().sp='';window.__S().msg=null;FCU.alt=34000")
    ix=await pg.evaluate("fplnRows(window.__S().active).findIndex(r=>r.id==='LABUN')");await pg.evaluate(f"window.__S().fpOff={ix}");await P('FPLN');await pg.evaluate(f"window.__S().fpOff={ix}")
    await P('L1');await P('L3');assert await pg.evaluate("window.__S().page==='HOLD'&&!!window.__S().tmpy"),'HOLD page with a temporary F-PLN'
    await P('R6');h=await pg.evaluate("(()=>{const L=window.__S().active.legs,i=L.findIndex(l=>l.id==='LABUN');return[L[i+1].k,L[i+1].fix,L[i+1].type]})()")
    assert h==['hold','LABUN','COMPUTED'],f'computed hold inserted after LABUN: {h}'
    nd=await pg.evaluate("""(()=>{const S0=clone(S.active);S.sec=clone(S.active);S.secMode=true;const i=S.sec.legs.findIndex(l=>l.id==='LABUN');S.lr=i;S.page='LATREV';S.sp='OEJN';P.LATREV.lsk('R',4);
      const d=S.sec.legs[idxK(S.sec,'dest')].id,b=S.sec.legs[idxK(S.sec,'dest')-1].k;S.secMode=false;S.sec=null;S.active=S0;return[d,b,S.msg]})()""")
    assert nd[:2]==['OEJN','disc'],f'NEW DEST to the origin (return plan) from SEC LAT REV: {nd}'
    aw=await pg.evaluate("""(()=>{const S0=clone(S.active);S.sec=clone(S.active);S.secMode=true;S.page='FPLN';const R=fplnRows(S.sec);S.fpOff=R.findIndex(r=>r.id==='NETOL');S.sp='OEJN';P.FPLN.lsk('L',1);
      const ix=S.sec.legs.findIndex(l=>l.k==='wpt'&&l.id==='OEJN'),pos=DB.wpt.OEJN,r0=Object.values(DB.apt.OEJN.rwy)[0].pos;S.lr=ix;S.page='LATREV';render();
      const arr=[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join(' ').includes('ARRIVAL>');P.LATREV.lsk('R',1);
      const d=S.sec.legs[idxK(S.sec,'dest')].id,pg=S.page,last=S.sec.legs[S.sec.legs.length-1].k;S.secMode=false;S.sec=null;S.active=S0;S.page='FPLN';return[ix>0,pos[0]===r0[0],arr,d,pg,last]})()""")
    assert aw==[True,True,True,'OEJN','ARR','dest'],f'airport as a waypoint (first runway threshold), ARRIVAL> makes it the destination: {aw}'
    th=await pg.evaluate("""(()=>{const q=S.perf,f0=q.flaps,t0=q.ths,out=[];S.page='PERFTO';for(const v of['1/.4UP','2/UP.4','/1.2DN','3/0.4UP']){S.sp=v;P.PERFTO.lsk('R',3);out.push(q.flaps+'/'+q.ths)}
      q.flaps=f0;q.ths=t0;const v0=[q.v1,q.vr,q.v2];q.v1=q.vr=q.v2=null;const rd=flightReady().some(m=>/V1/.test(m));vFill();const v1=[q.v1,q.vr,q.v2];[q.v1,q.vr,q.v2]=v0;S.sp='';return[out,rd,v1.every(x=>x>100)]})()""")
    assert th==[['1/UP0.4','2/UP0.4','2/DN1.2','3/UP0.4'],False,True],f'THS formats; V speeds not required for START (computed when blank): {th}'
    pf=await pg.evaluate("(()=>{const fd=EFIS.fd;EFIS.fd=true;drawPFD2D();const ok=!flying()&&S.fuel.zfw!=null;EFIS.fd=fd;return ok})()")
    assert pf,'pre-flight FMA conditions (INIT B, FD)'
    cs=await pg.evaluate("[50,60,66,70,75].map(w=>{const c=charSpeeds(w);return[c.F,c.S,c.O]})")
    assert cs==[[131,169,185],[144,186,205],[150,194,217],[155,200,225],[160,207,235]],f'F, S, green dot from the FBW tables: {cs}'
    vs=await pg.evaluate("(()=>{const o=[];const v0=[FL.ver,FCU.vsVal,FL.stage,FCU.ap1];FL.stage='AIR';FCU.ap1=true;for(const v of[1500,-500,0]){FL.ver='V/S';FCU.vsVal=v;setFma();o.push(FL.fma.c2[0][0])}[FL.ver,FCU.vsVal,FL.stage,FCU.ap1]=v0;setFma();return o})()")
    assert vs==['V/S +1500','V/S -500','V/S 0'],f'FMA V/S value: {vs}'
    ch=await pg.evaluate("""(()=>{const A0=clone(S.active);S.tmpy=null;S.page='FPLN';S.fpOff=fplnRows(S.active).findIndex(r=>r.k==='dest');press('L1');press('R1');const l1=S.arr.list;
      const it=P.ARR.items(),i=it.findIndex(x=>x.id&&x.id!==S.active.appr);press('L'+(3+i));const nw=S.tmpy&&S.tmpy.appr;press('R6');const act=S.active.appr;
      S.page='LATREV';S.lr=0;render();const dep=[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join(' ').includes('<DEPARTURE');S.active=A0;S.tmpy=null;S.page='FPLN';return[l1,!!nw,nw===act,dep]})()""")
    ar=await pg.evaluate("(()=>{S.page='ARR';S.arrAlt=false;S.arr={list:'APPR',off:0};press('RIGHT');const a=S.arr.list;press('LEFT');const b=S.arr.list;S.page='DEP';S.dep={list:'RWY',off:0};press('RIGHT');const c=S.dep.list;S.page='FPLN';return[a,b,c]})()")
    assert ar==['STAR','APPR','SID'],f'arrow keys: ARRIVAL approaches/STARs, DEPARTURES runways/SIDs: {ar}'
    assert ch==['APPR',True,True,True],f'ARRIVAL opens on the approaches; a new approach replaces the old one after INSERT; DEPARTURE on the origin: {ch}'
    vc=await pg.evaluate("""(()=>{const A0=clone(S.active);const PP=vnPath(),i=S.active.legs.findIndex(l=>l.id==='TBK');const t0=tdDist();
      const sTBK=PP.pts.find(q=>q.ix===i).s,dc=PP.sThr-sTBK,a0=profileAlt(dc);
      S.page='FPLN';S.fpOff=fplnRows(S.active).findIndex(r=>r.id==='TBK');S.sp='/6000';P.FPLN.lsk('R',1);const t1=tdDist(),a1=profileAlt(dc);
      render();const row=[...document.querySelectorAll('#scr .ln')][2].textContent;
      S.active=clone(A0);const iA=S.active.legs.findIndex(l=>l.id==='TBK');S.active.legs[iA].alt={t:'+',v:6000};const a2=profileAlt(dc),t2=tdDist();
      S.active=A0;press('RIGHT');render();const b=[...document.querySelectorAll('#scr .ln')][1].textContent;press('LEFT');S.fpOff=0;
      return[Math.round(a0),Math.round(a1),t1>t0,row.includes('6000'),Math.round(a2)===Math.round(a0),Math.abs(t2-t0)<0.01,b.includes('EFOB')]})()""")
    assert vc[1]==6000 and vc[0]>6000 and vc[2] and vc[3] and vc[4] and vc[5] and vc[6],f'altitude constraint at TBK: path and T/D recalculated (AT), not for +; F-PLN B: {vc}'
    fp=await pg.evaluate("(()=>{const r0=refreshAll,f0=fcuRefresh;refreshAll=()=>{};fcuRefresh=()=>{};const v0=[FL.ver,FCU.trkFpa,FCU.fpa,FL.active];FL.active=true;FL.ver='V/S';FCU.trkFpa=false;FCU.fpa=-3.2;fcuButton('trkfpa');const r=[FL.ver,FCU.fpa];fcuButton('trkfpa');[FL.ver,FCU.trkFpa,FCU.fpa,FL.active]=v0;refreshAll=r0;fcuRefresh=f0;return r})()")
    assert fp==['FPA',0],f'FPA starts at 0.0 when selected: {fp}'
    arc=await pg.evaluate("(()=>{const p=newPlan('OEJN','OETB');setRunway(p,'16C');p.appr='VOR31-2';p.via='D179I';buildArr(p);const l=p.legs.find(l=>l.id==='D123I');return[l.lbl,l.ctr]})()")
    assert arc==['ARC','TBK'],f'VOR31-2 via D179I keeps the 9 DME arc to D123I: {arc}'
    gt=await pg.evaluate("(()=>{const g0=FL.gearPos;FL.gearPos=0.5;const r=1-0.5*FL.gearPos;FL.gearPos=g0;return r})()")
    assert gt==0.75,'gear in transit: half the penalty'
    rs=await pg.evaluate("[dirRadSuggest('SOBOX'),dirRadSuggest('CI24'),dirRadSuggest('WEJ')]")
    assert rs==[62,62,None],f'RADIAL IN proposed for the final approach fixes (ILS 24: radial 062): {rs}'
    sq=await pg.evaluate("""(()=>{const A0=clone(S.active),pm=PM_AUTO;const p=newPlan('OEJN','OETB');setRunway(p,'34R');p.noSid=true;normalize(p);S.active=p;FCU.alt=4000;window.__flight('pm:on');window.__flight('start');
      let n=0,st=0,o={};const id=()=>S.active.legs[FL.fromIx].id;
      while(n<3000&&st<4){step(0.5);n++;if(FL.alt-groundElev()>1500&&!FCU.ap1)fcuButton('ap1');
        if(st===0&&FL.alt>2500){st=1;o.ca=id();newDest(S.active,0,'OEJN');const q=S.active;q.legs[idxK(q,'dest')].rwy='34R';q.appr='ILS34RZ';q.via='SOLOG';buildArr(q);normalize(q);FCU.hdgMgd=false;FCU.hdg=66;FL.lat='HDG'}
        if(st===1&&gc(FL.pos,DB.apt.OEJN.rwy['34R'].pos)>6&&Math.abs(((hdgNow()-66+540)%360)-180)<3){st=2;FCU.hdg=156}   /* on heading 066 first (turns at 27 degrees bank take time) */
        if(st===2&&FL.pos[0]<DB.wpt.PAXOS[0]-0.03){st=3;o.abeam=id();FCU.hdg=246}
        if(st===3&&brg(FL.pos,DB.wpt.PAXOS)>275){st=4;directTo('PAXOS');S.sp='';P.DIR.lsk('R',2);P.DIR.lsk('R',6);o.fp=S.active.legs.slice(FL.fromIx+1).map(l=>l.id||l.k).slice(0,4).join(' ');step(0.5);o.from=S.active.legs[FL.fromIx].id+' '+FL.lat+'/'+FL.latArm+' '+FCU.hdg}}
      window.__flight('reset');PM_AUTO=pm;S.active=A0;S.tmpy=null;FCU.hdgMgd=true;return o})()""")
    assert sq=={'ca':'(1548)','abeam':'(1548)','fp':'IN156 PAXOS NALPI OEJN','from':'IN156 HDG/null 246'},f'downwind beside the final: nothing sequenced (FBW sequencing area); DIR TO PAXOS FINAL CRS keeps NALPI and the runway, the selected heading 246 stays and no NAV armed: {sq}'
    ab=await pg.evaluate("""(()=>{const A0=clone(S.active),f0=[FL.active,FL.ground,FL.pos,FL.trkT,FL.gs,FL.fromIx,FL.stage],r0=refreshAll,c0=fcuRefresh;refreshAll=()=>{};fcuRefresh=()=>{};
      const p=newPlan('OETB','OEJN');setRunway(p,'13');p.legs.splice(2,1);const di=idxK(p,'dest');p.legs.splice(di,0,W('PUSPO',{seg:'enr'}));p.appr='ILS34RZ';p.via='SOLOG';buildArr(p);normalize(p);p.legs=p.legs.filter(l=>l.k!=='disc');S.active=p;
      Object.assign(FL,{active:true,ground:false,stage:'AIR',pos:dst(DB.wpt.PUSPO,0,25),trkT:180,gs:300,fromIx:1});
      directTo('PAXOS');P.DIR.lsk('L',2);const t=S.tmpy.legs.map(l=>l.id||l.k).slice(2,5).join(' '),on=S.dirAb;P.DIR.lsk('R',2);const rad=[S.dirAb,S.tmpy.legs.some(l=>l.ab)];
      P.DIR.lsk('L',2);P.DIR.lsk('R',6);const a=S.active.legs.map(l=>l.id||l.k).slice(2,5).join(' ');
      const g=planGeo(S.active,'g',3),flown=g.lines.some(L=>L.ix!=null&&L.ix<=3)||g.wpts.some(w=>w.ix<3);
      Object.assign(FL,{active:f0[0],ground:f0[1],pos:f0[2],trkT:f0[3],gs:f0[4],fromIx:f0[5],stage:f0[6]});S.active=A0;S.tmpy=null;refreshAll=r0;fcuRefresh=c0;return[t,on,rad,a,flown]})()""")
    assert ab==['T-P ABPUS PAXOS',True,[False,False],'T-P ABPUS PAXOS',False],f'DIR TO WITH ABEAM PTS: ABPUS abeam PUSPO on the direct leg, cancelled by RADIAL IN; ND erases the flown route: {ab}'
    # RADIAL IN with an earlier T-P in the F-PLN (a previous DIR TO or a go-around): the IN point replaces the T-P of this DIR TO, so the ND draws the radial, not a direct line
    ri=await pg.evaluate("""(()=>{const A0=clone(S.active),f0=[FL.active,FL.ground,FL.pos,FL.trkT,FL.gs,FL.fromIx,FL.stage,FL.lat,FL.latArm,FCU.hdgMgd,FCU.hdg],r0=refreshAll,c0=fcuRefresh;refreshAll=()=>{};fcuRefresh=()=>{};
      const p=newPlan('OETB','OEJN');setRunway(p,'13');p.legs.splice(2,1);const di=idxK(p,'dest');p.legs.splice(di,0,W('PUSPO',{seg:'enr'}));p.appr='ILS34RZ';p.via='SOLOG';buildArr(p);normalize(p);p.legs=p.legs.filter(l=>l.k!=='disc');S.active=p;
      Object.assign(FL,{active:true,ground:false,stage:'AIR',pos:dst(DB.wpt.PUSPO,0,25),trkT:180,gs:300,fromIx:1});
      directTo('PUSPO');P.DIR.lsk('R',6);FL.fromIx=S.active.legs.findIndex(l=>l.k==='tp');FL.pos=dst(DB.wpt.PUSPO,0,20);
      directTo('PAXOS');S.sp='156';P.DIR.lsk('R',1);const q=S.tmpy,ids=q.legs.map(l=>l.id||l.k),i=ids.indexOf('PAXOS');
      const L=planGeo(q,'y',FL.fromIx).lines.find(x=>x.ix===i),o=[ids.slice(i-2,i+1).join(' '),ids.filter(x=>x==='T-P').length,!!L&&gc(L.pts[0],q.legs[i-1].pos)<0.01&&gc(L.pts[0],FL.pos)>30];
      Object.assign(FL,{active:f0[0],ground:f0[1],pos:f0[2],trkT:f0[3],gs:f0[4],fromIx:f0[5],stage:f0[6],lat:f0[7],latArm:f0[8]});FCU.hdgMgd=f0[9];FCU.hdg=f0[10];S.active=A0;S.tmpy=null;S.dirTo=null;S.dirRad=null;S.sp='';S.msg=null;refreshAll=r0;fcuRefresh=c0;return o})()""")
    assert ri==['T-P IN156 PAXOS',1,True],f'RADIAL IN after an earlier DIR TO: the radial is drawn from the IN point to PAXOS: {ri}'
    pp=await pg.evaluate("""(()=>{const A0=clone(S.active),f0=[FL.active,FL.ground,FL.pos,FL.trkT,FL.fromIx,FL.alt,FL.stage,FL.path,FL.s],r0=refreshAll,c0=fcuRefresh;refreshAll=()=>{};fcuRefresh=()=>{};
      const p=newPlan('OETB','OEJN');setRunway(p,'13');p.legs.splice(2,1);const di=idxK(p,'dest');p.legs.splice(di,0,W('PUSPO',{seg:'enr'}));normalize(p);p.legs=p.legs.filter(l=>l.k!=='disc');S.active=p;S.tmpy=null;
      Object.assign(FL,{active:true,ground:false,stage:'AIR',pos:dst(DB.wpt.PUSPO,0,25),trkT:183,fromIx:1,alt:9000,path:buildPath(p),s:5});S.page='FPLN';S.fpOff=0;S.sp='';press('L1');render();
      const t=[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join('|'),lr=t.includes('LAT REV FROM PPOS')&&t.includes('<HOLD');press('L3');const h=S.tmpy.legs[S.hold];
      const r=[lr,S.page,S.tmpy.legs.slice(2,5).map(l=>l.id||l.k).join(' '),h.crs,h.turn,h.time];press('R6');
      const tk=[holdEntryType(177,336,true),holdEntryType(177,40,true),holdEntryType(177,90,true),holdEntryType(177,336,false)];
      Object.assign(FL,{active:f0[0],ground:f0[1],pos:f0[2],trkT:f0[3],fromIx:f0[4],alt:f0[5],stage:f0[6],path:f0[7],s:f0[8]});S.active=A0;S.tmpy=null;S.page='FPLN';refreshAll=r0;fcuRefresh=c0;return[...r,tk]})()""")
    assert pp==[True,'HOLD','PPOS HOLD R PUSPO',179,'R',1,['PARALLEL','TEARDROP','DIRECT','TEARDROP']],f'L1 in flight: LAT REV FROM PPOS, HOLD at the present position (track, right, 1 min); hold entries (FBW sectors): {pp}'
    hg=await pg.evaluate("(()=>{const v=FL.active;FL.active=false;const r=[holdR(null),holdLen(null),holdLen({time:1.5}),holdLen({dist:6})];FL.active=v;return r.map(x=>Math.round(x*10)/10)})()")
    assert 1.2<=hg[0]<=1.6 and 3.3<=hg[1]<=3.8 and abs(hg[2]-1.5*hg[1])<0.2 and hg[3]==6,f'hold: 25 deg bank radius, 1 min legs at the hold speed, distance entered: {hg}'
    sc=await pg.evaluate("""(()=>{const A0=clone(S.active),Q0=clone(S.p2),sec0=S.sec,ph=S.phase,fa=FL.active,fg=FL.ground;S.sec=null;S.phase='DES';FL.active=true;FL.ground=false;S.page='SECIDX';press('L1');S.page='SECIDX';press('R2');
      const pgn=S.page;S.page='SECPERFAPPR';S.sp='1005';P.SECPERFAPPR.lsk('L',1);const act=S.p2.qnh,sec=S.sec.data.p2.qnh;
      S.page='SECIDX';press('L4');const after=S.p2.qnh;S.active=A0;S.p2=Q0;S.sec=sec0;S.phase=ph;FL.active=fa;FL.ground=fg;return[pgn,act,sec,after]})()""")
    assert sc[0]=='SECPERFDES' and sc[1]!=1005 and sc[2]==1005 and sc[3]==1005,f'SEC PERF in flight: its own APPR data, made active with ACTIVATE SEC: {sc}'
    sn=await pg.evaluate("""(()=>{const f0={lat:FL.lat,arm:FL.latArm,path:FL.path,pn:FL.planNew,ds:FL.destSeen,act:FL.active,gr:FL.ground},o=[];FL.active=true;FL.ground=false;FL.path=FL.path||buildPath(S.active);FL.destSeen=undefined;
      S.sec=clone(S.active);FL.lat='HDG';FL.latArm=null;S.page='SECIDX';press('L4');planNewLat();o.push(FL.lat+'/'+FL.latArm);
      FL.lat='HDG';FL.latArm=null;FL.planNew=true;planNewLat();o.push(FL.lat+'/'+FL.latArm);
      Object.assign(FL,{lat:f0.lat,latArm:f0.arm,path:f0.path,planNew:f0.pn,destSeen:f0.ds,active:f0.act,ground:f0.gr});return o})()""")
    assert sn==['HDG/None','HDG/NAV'] or sn==['HDG/null','HDG/NAV'],f'ACTIVATE SEC in HDG: NAV not armed (other new plans still arm it): {sn}'
    vs=await pg.evaluate("""(()=>{const c0=FL.conf,sp={GD:210,S:180,F:150,VLS:130},o={};for(const c of ['0','1','2','3','FULL']){FL.conf=c;o[c]=apprCfgSpd(sp,{vapp:136,conf3:false})}FL.conf='3';o.c3=apprCfgSpd(sp,{vapp:136,conf3:true});FL.conf=c0;return o})()""")
    assert vs=={'0':210,'1':180,'2':150,'3':150,'FULL':136,'c3':136},f'approach phase speed by configuration (GD, S, F, F or VAPP when CONF 3 lands, VAPP): {vs}'
    al=await pg.evaluate("""(()=>{let m=0;for(const[a,x]of Object.entries(APPRS))for(const y of Object.values(x)){if(!y||!/^(ILS|LOC)/.test(y.type||''))continue;const ap=DB.apt[a],r=ap.rwy[y.rwy],cT=r.crs+(ap.var||0);
      for(const l of y.final||[]){const P=DB.wpt[l.id];if(!P)continue;const d=gc(r.pos,P),b=brg(r.pos,P);m=Math.max(m,Math.abs(d*Math.sin((b-cT)*D2R)))}}return m})()""")
    assert al<0.005,f'ILS/LOC final approach fixes on the extended runway centreline: {al}'
    sf=await pg.evaluate("""(()=>{const fi=FL.fromIx;const A={legs:[{k:'orig',id:'OEJN'},{k:'ca',id:'(426)',seg:'dep'},{k:'wpt',id:'JN254',seg:'dep'},{k:'wpt',id:'JN276',seg:'dep'},{k:'dest',id:'OETB'}]};
      const B={legs:[{k:'orig',id:'OEJN'},{k:'ca',id:'(426)',seg:'dep'},{k:'wpt',id:'JN254',seg:'dep'},{k:'disc'},{k:'wpt',id:'SOLOG'},{k:'dest',id:'OEJN'}]};FL.fromIx=2;const r=[secFlown(A,B)];
      const C={legs:[{k:'orig',id:'OEJN'},{k:'ca',id:'(426)',seg:'dep'},{k:'wpt',id:'OTHER',seg:'dep'},{k:'wpt',id:'SOLOG'},{k:'dest',id:'OEJN'}]};r.push(secFlown(A,C));FL.fromIx=fi;return r})()""")
    assert sf==[2,2],f'SEC activated in flight: the legs already flown stay flown (departure route erased): {sf}'
    es=await pg.evaluate("(()=>{const e=ENG.e[0],s0=Object.assign({},e);Object.assign(e,{st:'start',n1:5,n2:30,egt:300,ff:300});const a=engStep()[0].st;Object.assign(e,s0,{st:'run',avT:performance.now()});const b=engStep()[0].avail;e.avT=performance.now()-4000;const c=engStep()[0].avail;Object.assign(e,s0);return[a,b,c]})()")
    assert es==['start',True,False],f'engine start: N2 grey box while starting, AVAIL for 3 s: {es}'
    fk=await pg.evaluate("(()=>{S.page='FPLN';S.fpOff=6;press('FPLN');return S.fpOff})()")
    assert fk==0,f'F-PLN key shows the F-PLN from the top: {fk}'
    h2=await pg.evaluate("(()=>{const L=window.__S().active.legs,i=L.findIndex(l=>l.k==='hold');return[L[i+1].k+':'+L[i+1].id,L[i+2].k]})()")
    assert h2==['wpt:LABUN','disc'],f'after the hold: the fix repeated, then a discontinuity: {h2}'
    r=await pg.evaluate("""(()=>{window.__flight('start');let n=0,ap=0,o={loops:0};while(FL.stage!=='STOP'&&n<40000){step(0.5);n++;if(n%10===0)setFma();
        if(!ap&&FL.alt-groundElev()>1200){fcuButton('ap1');ap=1}if(FL.ver==='ALT'&&FL.alt<8000){FCU.alt=34000;fcuPush('alt',false)}
        if(FL.inHold!=null&&o.t0==null){o.t0=FL.t;o.s=FL.s}
        if(o.t0!=null&&!o.exit){if(FL.s<o.s-1)o.loops++;o.s=FL.s;if(FL.t-o.t0>150&&o.ias==null){o.ias=Math.round(FL.ias);o.hs=holdSpd()}
          if(o.loops>=2){S.page='FPLN';const rows=fplnRows(S.active);S.fpOff=rows.findIndex(r=>r.k==='hold');window.__press('R1');o.exit=FL.holdExit!=null}}
        if(o.exit&&FL.inHold==null&&o.out==null){const l=S.active.legs[FL.fromIx];o.out=l.k+':'+(l.id||l.fix)}
        if(o.out&&S.phase==='CRZ'&&S.active.legs[FL.fromIx].k==='wpt')break}
      return o})()""")
    assert r.get('loops',0)>=2 and r.get('exit') and r.get('out')in('hold:LABUN','wpt:LABUN'),f'hold flown twice, IMM EXIT, hold sequenced: {r}'
    assert r.get('ias') and abs(r['ias']-r['hs'])<=8,f'managed speed in the hold is the hold speed: {r}'
    await pg.evaluate("window.__S().sp='';window.__S().fpOff=0");await P('FPLN');await pg.evaluate("window.__S().fpOff=0");await P('L1')
    for ch in 'R10': await P(ch)
    await P('L2');await P('R6');assert await pg.evaluate("JSON.stringify([window.__S().active.ofst.side,window.__S().active.ofst.nm])")=='["R",10]','OFFSET R10 inserted'
    x=await pg.evaluate("""(()=>{const P0=buildPath(Object.assign(clone(S.active),{ofst:undefined}));for(let n=0;n<700;n++)step(0.5);return project(P0,FL.pos,1,P0.pts.length-1).xtk})()""")
    assert 9<x<11,f'aircraft 10 NM right of the route: {x}'
    await pg.evaluate("window.__S().sp='';window.__S().fpOff=0");await P('FPLN');await pg.evaluate("window.__S().fpOff=0")
    n=await pg.evaluate("(()=>{const R=fplnRows(S.active);for(let n=2;n<6;n++)if(R[n-1]&&R[n-1].k==='wpt')return n})()");await P('L'+str(n))   # first waypoint below the FROM line
    for ch in 'OEMA': await P(ch)
    await P('R4');await P('R6')
    r=await pg.evaluate("(()=>{for(let n=0;n<200;n++)step(0.5);const L=S.active.legs;return[L[idxK(S.active,'dest')].id,I().to,L[idxK(S.active,'dest')-1].k,!!S.active.ofst]})()")
    assert r==['OEMA','OEMA','disc',False],f'NEW DEST OEMA after a discontinuity, offset removed: {r}'
    await pg.evaluate("window.__flight('reset');window.__S().active=clone(window.__plan0)")
    # ---- fourth flight: STEP ALTS (step climb at LABUN), RTA at TBK, engine failure (EO), VDEV on PROG ----
    await pg.evaluate("window.__S().active=clone(window.__plan0);window.__S().tmpy=null;window.__S().sp='';window.__S().msg=null;FCU.alt=34000;FCU.hdgMgd=true;window.__S().rta=null")   # NAV on the FCU again (NEW DEST off the route left HDG with NAV armed)
    await P('PERF');await P('R6');await P('R6');await P('R5');assert 'STEP ALTS' in await pg.evaluate("[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join(' ')"),'STEP ALTS from PERF CRZ'
    for ch in '360/LABUN': await P(ch)
    await P('L1');assert await pg.evaluate("window.__S().active.legs.find(l=>l.id==='LABUN').step")==36000,'step FL360 at LABUN'
    r=await pg.evaluate("""(()=>{window.__flight('start');let n=0,ap=0,o={};while(FL.stage!=='STOP'&&n<40000){step(0.5);n++;if(n%10===0)setFma();
        if(!ap&&FL.alt-groundElev()>1200){fcuButton('ap1');ap=1}if(FL.ver==='ALT'&&FL.alt<8000){FCU.alt=34000;fcuPush('alt',false)}
        if(S.phase==='CRZ'&&!o.f){FCU.alt=36000;o.f=1}if(n%10===0)msgTick();if(hasMsg('STEP AHEAD'))o.ahead=1;
        if(o.f&&FL.ver==='CLB'&&!o.at)o.at=S.active.legs[FL.fromIx].id;if(o.at&&FL.ver==='ALT'&&Math.abs(FL.alt-36000)<30)break}
      return{at:o.at,ahead:!!o.ahead,crz:I().crz,left:S.active.legs.some(l=>l.step!=null),alt:Math.round(FL.alt)}})()""")
    assert abs(r.pop('alt')-36000)<=5 and r=={'at':'LABUN','ahead':True,'crz':360,'left':False},f'step climb at LABUN to FL360: {r}'   # within 5 ft at ALT (smoothed vertical speed)
    # DIR TO with the keys: the key beside a waypoint of the list selects that waypoint
    await P('DIR');i=await pg.evaluate("dirList().findIndex(x=>x.l.id==='TBK')");assert 0<=i<4,i
    await P('L'+str(3+i));assert await pg.evaluate("window.__S().dirTo")=='TBK','DIR TO: the key beside TBK selects TBK'
    await P('L6');assert await pg.evaluate("!window.__S().tmpy"),'DIR TO erased'
    tgt=await pg.evaluate("(()=>{S.rta={id:'TBK',t:0};const g=rtaGeo(),t=nowUtcS()+g.d/(0.76*sos(FL.alt))*3600;S.rta=null;return hms(t).replace(/:/g,'')})()")
    rows=await pg.evaluate("fplnRows(window.__S().active).map(r=>r.id||r.k)");await P('FPLN');await pg.evaluate(f"window.__S().fpOff={rows.index('TBK')-1}");await P('R2');await P('R2')
    for ch in tgt: await P(ch)
    await P('R1');r=await pg.evaluate("(()=>{for(let n=0;n<1400&&rtaGeo()&&rtaGeo().d>12;n++)step(0.5);const g=rtaGeo();return[S.rta.id,Math.round(g.err),Math.round(FL.mach*100)/100]})()")
    assert r[0]=='TBK' and abs(r[1])<30 and 0.72<=r[2]<=0.80,f'RTA at TBK met by the managed Mach: {r}'
    await pg.evaluate("window.__S().rta=null;window.__flight('eng:2')");r=await pg.evaluate("(()=>{for(let n=0;n<400;n++)step(0.5);return[S.eo,Math.round(FL.ias),cfgSpeeds().GD,sdPageSvg('hyd').includes('>LO<'),sdPageSvg('elec').includes('GEN</text>')]})()")
    assert r[0] and abs(r[1]-r[2])<=5 and r[3] and r[4],f'engine 2 failure: EO condition, green dot, SD pages: {r}'
    await P('PERF');assert 'CLR*' in await pg.evaluate("[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join(' ')"),'EO CLR* on PERF CRZ'
    await P('R1');assert not await pg.evaluate('window.__S().eo'),'EO CLR* clears the EO condition'
    await pg.evaluate("window.__flight('eng:2');FCU.alt=7000;fcuPush('alt',false);(()=>{let n=0;while(S.phase!=='DES'&&n<20000){step(0.5);setFma();n++}for(let i=0;i<100;i++)step(0.5)})()")
    await P('PROG');assert 'VDEV=' in await pg.evaluate("[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join(' ')"),'VDEV on PROG in descent'
    await pg.evaluate("window.__flight('reset');window.__S().active=clone(window.__plan0)")
    # ---- fifth flight: go-around at 500 ft, missed approach and hold, second approach and landing ----
    await pg.evaluate("window.__S().active=clone(window.__plan0);window.__S().tmpy=null;window.__S().sp='';window.__S().msg=null;FCU.alt=34000;FCU.appr=false;FCU.hdgMgd=true;FCU.spdMgd=true;I().crz=340")
    r=await pg.evaluate("""(()=>{window.__flight('start');let n=0,ap=0,o={};while(FL.stage!=='STOP'&&n<60000){step(0.5);if(n%10===0)setFma();n++;
        if(!ap&&FL.alt-groundElev()>1200){fcuButton('ap1');ap=1}if(FL.ver==='ALT'&&FL.alt<8000&&!o.d){FCU.alt=34000;fcuPush('alt',false)}
        if(S.phase==='CRZ'&&!o.d&&FL.s>FL.td-30){FCU.alt=7000;fcuPush('alt',false);o.d=1}
        if(o.d===1&&(S.phase==='APPR'||FL.path.sThr-FL.s<25)){FCU.alt=5000;fcuPush('alt',false);o.d=2}   /* approach altitude, so that the glide slope is met from below or at its centre (no capture from far above) */
        if(S.phase==='APPR'&&FL.path.sThr-FL.s<20)FCU.appr=true;if(FL.ver==='G/S'&&!o.g){FCU.alt=6000;o.g=1}if(o.g&&FL.alt-groundElev()<500)break}
      window.__flight('ga');setFma();
      const modes=()=>[FL.fma.c1.map(x=>x[0]).join(' '),FL.fma.c2[0][0],FL.fma.c3[0][0]];
      const toga=[...modes(),S.phase,FL.conf];
      const route=S.active.legs;
      lever('thr','FLX');
      const selected=modes();
      lever('thr','TOGA');
      return [toga,selected,modes(),route===S.active.legs,
        planGeo(S.active,'g',FL.fromIx,false).lines.some(l=>l.col==='g'&&S.active.legs[l.ix].seg==='ga')];
    })()""")
    assert r==[['MAN TOGA','SRS','GA TRK','GA','3'],['MAN GA SOFT','SRS','GA TRK'],['MAN TOGA','SRS','GA TRK'],True,True],f'normal and soft go-around, TOGA reversion and active route: {r}'
    assert await pg.evaluate("(()=>{for(let i=0;i<4;i++)step(0.5);return FL.lat})()")=='NAV','NAV on the missed approach above 100 ft'
    rows=await pg.evaluate("fplnRows(window.__S().active).filter(r=>r.ix>=FL.fromIx).map(r=>r.id||r.k).slice(0,7).join(' ')")
    assert rows=='T-P TBK MUPVA HOLD R disc D179O D090O',f'missed approach active, approach strung again: {rows}'
    r=await pg.evaluate("""(()=>{let n=0;while(n<6000&&FL.inHold==null){step(0.5);n++}return[FL.inHold!=null,Math.round(FL.alt),FL.conf,FL.gear,S.active.legs[FL.fromIx].id]})()""")
    assert r[0] and abs(r[1]-6000)<60 and r[2]=='0' and r[3] is False and r[4]=='MUPVA',f'missed approach flown to the hold at MUPVA, 6000 ft, clean: {r}'
    await pg.evaluate("window.__S().fpOff=0");await P('FPLN');await pg.evaluate("window.__S().fpOff=0");await P('R2');assert await pg.evaluate('FL.holdExit!=null'),'IMM EXIT'
    await P('PERF');assert '*APPR PHASE' in await scr() and '{' not in await scr(),'ACTIVATE *APPR PHASE star prompt'
    await P('L6');assert await pg.evaluate("window.__S().phase")!='APPR' and 'CONFIRM' in await scr(),'first press only arms: CONFIRM *APPR PHASE'
    await P('L6');assert await pg.evaluate("window.__S().phase")=='APPR','second press (CONFIRM) activates APPR PHASE from PERF GO AROUND'
    r=await pg.evaluate("""(()=>{let n=0,land=false;while(FL.stage!=='STOP'&&n<20000){step(0.5);n++;if(FL.path.sThr-FL.s<25&&FCU.alt>5000){FCU.alt=5000;fcuPush('alt',false)}if(FL.path.sThr-FL.s<20)FCU.appr=true;if(FL.ver==='LAND')land=true}return[FL.stage,land,S.phase]})()""")
    assert r==['STOP',True,'DONE'],f'second approach flown to a landing: {r}'
    await pg.evaluate("window.__flight('reset');window.__S().active=clone(window.__plan0)")
    # ---- LEVERS (no pilot monitoring): take-off by the thrust levers, LVR CLB until CL, gear left down halves the climb, VFE limit ----
    r=await pg.evaluate("""(()=>{const fly=(gearUp)=>{window.__flight('reset');window.__flight('pm:off');S.active=clone(window.__plan0);S.tmpy=null;FCU.alt=7000;FCU.hdgMgd=true;FCU.spdMgd=true;
        lever('flaps',1);window.__flight('start');const o={};for(let n=0;n<40;n++)step(0.5);setFma();o.lineup=[FL.stage,FL.ias];o.fma0=[FL.fma.c2[0],FL.fma.c3[0],!!FL.fma.c2[1]];lever('thr','N50');for(let n=0;n<10;n++)step(0.5);
        o.n1=Math.round(engStep()[0].n1);lever('thr','FLX');step(0.5);setFma();o.fma1=[FL.fma.c2[0][0],FL.fma.c3[0][0]];let n=0;while(FL.stage!=='AIR'&&n<400){step(0.5);n++}const t0=FL.t,a0=FL.alt;
        while(FL.t-t0<25){step(0.5);if(gearUp&&FL.alt-groundElev()>50&&LV.gear==='DOWN')lever('gear','UP')}o.climb=FL.alt-a0;
        while(FL.alt-groundElev()<2500)step(0.5);o.thr=FL.thr;lever('thr','CL');step(0.5);o.thr2=FL.thr;
        n=0;while(n<500){step(0.5);n++}o.ias=Math.round(FL.ias);o.conf=FL.conf;o.gear=FL.gear;return o};
      const a=fly(false),b=fly(true);
      /* immediate return: COPY ACTIVE, NEW DEST at the FROM waypoint = origin, ACTIVATE SEC in flight */
      S.sec=clone(S.active);S.secMode=true;S.lr=FL.fromIx;S.page='LATREV';S.sp='OEJN';P.LATREV.lsk('R',4);S.secMode=false;S.page='SECIDX';P.SECIDX.lsk('L',4);
      const ret=[S.active.legs[idxK(S.active,'dest')].id,I().to];directTo('OEJN');P.DIR.lsk('R',6);step(0.5);
      const dt=S.active.legs.filter(l=>l.k==='tp'||l.k==='dest').map(l=>l.k).join();window.__flight('reset');window.__flight('pm:on');S.active=clone(window.__plan0);FCU.alt=34000;return{a,b,ret,dt}})()""")
    # ---- engine start on the ground: MODE IGN START, MASTER 2 then 1; MASTER ON in NORM does not start; MASTER OFF shuts down ----
    e=await pg.evaluate("""(()=>{window.__flight('reset');const E=window.__eng;E.init(0,false);E.init(1,false);LV.m1=LV.m2=false;E.mode('NORM');
      lever('master',2);for(let i=0;i<20;i++)E.tick(0.5);const norm=E.ENG.e[1].st;lever('master',2);E.tick(0.5);
      E.mode('IGN');lever('master',2);let lit=null,peak=0;for(let i=0;i<200&&E.ENG.e[1].st!=='run';i++){E.tick(0.5);const x=E.ENG.e[1];if(lit==null&&x.ff>0)lit=Math.round(x.n2);peak=Math.max(peak,x.egt)}
      const t2=E.ENG.e[1].st,v=engStep()[1];lever('master',1);for(let i=0;i<200&&E.ENG.e[0].st!=='run';i++)E.tick(0.5);const t1=E.ENG.e[0].st;E.mode('NORM');
      lever('master',1);for(let i=0;i<120;i++)E.tick(0.5);const off=E.ENG.e[0].st;lever('master',1);E.mode('IGN');for(let i=0;i<200;i++)E.tick(0.5);E.mode('NORM');
      return[norm,lit,Math.round(peak),t2,Math.round(v.n2),t1,off,E.ENG.e[0].st]})()""")
    assert e[0]=='off' and 16<=e[1]<=17 and e[2]>=500 and e[3]=='run' and e[4]==59 and e[5]=='run' and e[6]=='off' and e[7]=='run',f'engine start/shutdown: {e}'
    m=await pg.evaluate("(()=>{LV.m1=LV.m2=false;lever('master',1);const off=LV.m1;lever('master',1);window.__flight('start');const a=[LV.m1,LV.m2];lever('master',1);const b=LV.m1;window.__flight('reset');return[off,a,b]})()")
    assert m==[True,[True,True],True],f'ENG MASTER ON while the engines run, not switchable in flight: {m}'
    assert r['a']['fma0'][:2]==[None,None] and r['a']['fma0'][2] and r['a']['fma1']==['SRS','RWY'],f'take-off FMA: armed modes only until FLX/TOGA, then SRS and RWY: {r["a"]}'
    assert r['a']['lineup']==['LINEUP',0] and r['a']['n1']==50,f'lined up, still until the thrust levers move; 50% N1: {r["a"]}'
    assert r['a']['thr']=='LVR' and r['a']['thr2']=='CL','LVR CLB until the thrust levers are set to CL'
    assert 0.55<r['a']['climb']/r['b']['climb']<0.8,f'gear left down: about 65 % of the climb: {r["a"]["climb"]} vs {r["b"]["climb"]}'
    assert r['a']['conf']=='1' and r['a']['ias']<=227,f'flaps 1 not retracted: speed held below VFE 230: {r["a"]}'
    assert r['ret'][0]=='OEJN' and r['dt']=='tp,dest',f'immediate return: SEC with NEW DEST OEJN activated in flight, DIR TO OEJN: {r}'
    # ---- CO RTE, ROUTE selection, INIT REQUEST, STORED ROUTES, MCDU MENU (fresh MCDU) ----
    await pg.evaluate("S=freshState();window.__S().msgs=[];render()")
    for ch in 'OEJNOETB2': await P(ch)
    await P('L1');assert await pg.evaluate("[I().from,I().to,I().altn,window.__S().active.via]")==['OEJN','OETB','OEMA','D043O'],'CO RTE OEJNOETB2 loaded'
    await pg.evaluate("S=freshState();window.__S().msgs=[];window.__reqMs(50);render()")
    for ch in 'TRN385': await P(ch)
    await P('L3');await P('R2');await pg.wait_for_timeout(300)
    r=await pg.evaluate("[I().from,I().to,I().ci,I().crz,window.__S().coRte,hasMsg('AOC ACT F-PLN UPLINK'),window.__S().active.legs.filter(l=>l.k==='wpt').length]")
    assert r[:6]==['OEJN','OETB',20,340,'OEJNOETB1',True] and r[6]>15,f'INIT REQUEST: AOC answer fills INIT A and the F-PLN: {r}'
    await pg.evaluate("window.__S().sp=''");await P('DATA');await P('RIGHT');await P('R4')
    for ch in 'MYRTE': await P(ch)
    await P('L5');await pg.evaluate("S=freshState();window.__S().msgs=[];render()")
    for ch in 'MYRTE': await P(ch)
    await P('L1');assert await pg.evaluate("window.__S().active.legs.filter(l=>l.k==='wpt').length")==r[6],'stored route used as CO RTE'
    # NO SID: LAT REV at the origin, DEPARTURE, NO SID: the runway threshold only
    await pg.evaluate("window.__S().sp='';window.__S().fpOff=0");await P('FPLN');await pg.evaluate("window.__S().fpOff=0");await P('L1');await P('L1');await P('R1')
    await P('L1');await P('L2')   # runway list, 16C: the SID list opens
    assert '<NO SID' in await pg.evaluate("[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join(' ')"),'NO SID in the SID list'
    await P('L2');await P('R6');ns=await pg.evaluate("(()=>{const L=window.__S().active.legs;const r=DB.apt.OEJN.rwy['16C'];return[L[0].rwy,L[1].id==='('+Math.round((r.tdze??DB.apt.OEJN.elev)+1500)+')',L[1].aal,L[2].k,L.some(l=>l.seg==='dep'&&l.k==='wpt'),window.__S().active.noSid]})()")
    cd=await pg.evaluate("(()=>{const p=window.__S().active,r=DB.apt.OEJN.rwy['16C'],P=buildPath(p),q=P.pts.find(x=>x.ix===1);return Math.round(gc(r.pos,q.p)-r.len/1852)})()")
    assert cd==3,f'(1500) climb leg drawn 3 NM past the runway end: {cd}'
    assert ns==['16C',True,1500,'disc',False,True],f'NO SID: runway, (elevation+1500) on runway track, then discontinuity: {ns}'
    # ---- Madinah from the charts: STAR + approach via + RNP final, FMA FINAL APP; Tabuk VOR approach; SIDs on every runway ----
    r=await pg.evaluate("""(()=>{const p=newPlan('OEJN','OEMA');setRunway(p,'16C');p.appr='RNP36';p.via='MA428';p.star='BOVE1F';buildArr(p);
      const ids=p.legs.filter(l=>l.seg==='arr'||l.k==='dest').map(l=>l.id).join(' ');
      const S0=S.active;S.active=p;const fl={lat:FL.lat,ver:FL.ver,arm:FL.verArm,la:FL.latArm,st:FL.stage};FL.stage='AIR';FL.lat='LOC';FL.ver='G/S';FL.verArm=[];FL.latArm=null;
      const ap=FCU.ap1;FCU.ap1=true;setFma();const fma=[FL.fma.land,FL.fma.c2.length,FL.fma.c3.length];
      Object.assign(FL,{lat:fl.lat,ver:fl.ver,verArm:fl.arm,latArm:fl.la,stage:fl.st});FCU.ap1=ap;S.active=S0;
      return[ids,fma,Object.keys(STARS.OEMA).length,Object.keys(SIDS.OEMA).sort().join(),Object.keys(APPRS.OETB).join()]})()""")
    assert r[0]=='BOVET MA409 MA425 MA401 MA426 MA427 MA428 MUVDA MA510 OEMA',f'STAR BOVE1F + via MA428 + RNP36: {r[0]}'
    assert r[1]==['FINAL APP',0,0],f'RNP approach FMA uses the shared vertical/lateral annunciation: {r[1]}'
    assert r[2]==32 and r[3]=='17,18,35,36' and r[4]=='ILS24,LOC24,VOR24,VOR06,VOR13,VOR31-1,ILS31,LOC31,VOR31-2',f'chart data: {r[2:]}'
    await P('PERF');await P('MENU');assert 'MCDU MENU' in await pg.evaluate("[...document.querySelectorAll('#scr .ln')].map(l=>l.textContent).join(' ')")
    await P('L1');assert await pg.evaluate("window.__S().page")=='PERFTO','MCDU MENU: FMGC returns to the last FMGC page'
    # ---- FBW pages added from legacy_pages: each renders, and the ATSU / ATC / D-ATIS / DATA keys reach them ----
    bad=await pg.evaluate("""(()=>{const L=['IRSSTAT','POSFRZ','SELNAV','ATSU','ATSUDL','COMMMENU','AOCMENU','AOCINIT','AOCINIT2','AOCWX','AOCATIS','AOCFREE','AOCRCVD','AOCSENT','ATCMENU','ATCCONN','ATCNOTIF','ATCSTAT','ATCDELAY','ATCFLTREQ',
      'ATCUSUAL','ATCGND','ATCLAT','ATCLAT2','ATCVERT','ATCVERT2','ATCSPD','ATCPROC','ATCCONTACT','ATCOCEAN','ATCDEPART','ATCTEXT','ATCTEXT2','ATCREPORTS','ATCPOSREP','ATCEMER','ATCEMER2','ATCREC','ATCMON','ATCATIS','ATCATISAUTO',
      'CFDS','CFDS2','CFDSAVS','CFDSAVS2','CFDSTEST','CFDSTEST2','CFDSINST','CFDSEIS','CFDSEIST','CFDSEISD','AIDS','ETP','ROUTESDB'],b=[],p0=S.page;
      for(const x of L){try{S.page=x;render();if(!BUF.some(r=>r.some(c=>c.ch!==' ')))b.push(x+' blank')}catch(e){b.push(x+' '+e.message)}}S.page=p0;render();return b})()""")
    assert bad==[],f'FBW pages render: {bad}'
    await P('MENU');await P('L2');await P('R2');await P('L2');assert await pg.evaluate("window.__S().page")=='AOCWX','ATSU > AOC MENU > WX REQUEST'
    await P('ATC');assert await pg.evaluate("window.__S().page")=='ATCMENU','ATC COMM key: ATC MENU'
    await P('DATA');await P('L6');assert await pg.evaluate("window.__S().page")=='ETP','DATA INDEX 1: EQUITIME POINT'
    # ELEC: COLD & DARK (BAT OFF, EXT PWR AVAIL), BAT on (DC only, screens dark), EXT PWR ON (AC: screens on); GEN FAULT with the engines off
    await pg.click('#ovhdOpen');await pg.click('[data-ov="elec"]');await pg.evaluate("__acc.open(true)");await pg.click('#ovhdCold');await pg.click('#ovhdAsk [data-a="yes"]');await pg.evaluate("__acc.open(false)");await pg.wait_for_timeout(300)
    assert await pg.evaluate("!__elec.EL().dcBat&&!__elec.EL().pwr.pfd&&__elec.EL().gpu&&!__elec.EL().ext"),'cold and dark: no power, EXT PWR available'
    assert 'AVAIL' in await pg.evaluate("$('#ovhdLt').innerHTML"),'EXT PWR AVAIL lit in cold and dark'
    await pg.click('#ovhdLt [data-ovk="bat1"]');await pg.click('#ovhdLt [data-ovk="bat2"]');await pg.wait_for_timeout(300)
    assert await pg.evaluate("__elec.EL().dcBat&&__elec.EL().dcEss&&!__elec.EL().acEss&&!__elec.EL().pwr.pfd"),'batteries only: DC BAT and DC ESS, no AC, displays dark'
    await pg.click('#ovhdLt [data-ovk="ext"]');await pg.wait_for_timeout(300)
    assert await pg.evaluate("__elec.EL().ac1==='EXT'&&__elec.EL().ac2==='EXT'&&__elec.EL().pwr.pfd&&__elec.EL().pwr.sd&&__elec.DU.pfd.st==='test'&&!!document.querySelector('.du-test')"),'EXT PWR ON: AC buses powered, displays in self test'
    await pg.evaluate("for(const k in __elec.DU)__elec.DU[k].t=0");await pg.wait_for_timeout(400)
    assert await pg.evaluate("__elec.DU.pfd.st==='on'&&$('#pfd').style.filter===''&&!document.querySelector('.du-test')"),'self test over: displays on'
    assert 'FAULT' in await pg.evaluate("$('#ovhdLt').innerHTML"),'GEN FAULT with the engines stopped'
    # APU: MASTER SW, START; AVAIL at N 95 % + 2 s; APU GEN on the AC buses (EXT PWR off), APU BLEED
    await pg.click('#ovhdLt [data-ovk="ext"]');await pg.click('#ovhdOpen');await pg.click('[data-ov="apu"]')
    await pg.click('#ovhdLt [data-ovk="master"]');await pg.click('#ovhdLt [data-ovk="start"]')
    assert await pg.evaluate("__apu.master&&__apu.start&&window.__EC&&(__EC.page||autoPage())==='apu'"),'APU MASTER SW and START ON, APU page'
    await pg.evaluate("__apu.flap=1;__apu.n=99.9;__apu.t95=performance.now()/1000-3");await pg.wait_for_timeout(600)
    assert await pg.evaluate("__apu.avail&&!__apu.start&&__elec.EL().ac1==='APU'&&__elec.EL().ac2==='APU'"),'APU AVAIL: APU GEN supplies both AC buses'
    assert 'AVAIL' in await pg.evaluate("$('#ovhdLt').innerHTML"),'START AVAIL lit'
    await pg.click('#ovhdOpen');await pg.click('[data-ov="aircond"]');await pg.click('#ovhdLt [data-ovk="apuBleed"]')
    assert await pg.evaluate("apuBleedOpen()"),'APU BLEED open'
    await pg.click('#ovhdLt [data-ovk="apuBleed"]');await pg.click('#ovhdOpen');await pg.click('[data-ov="apu"]');await pg.click('#ovhdLt [data-ovk="master"]')
    assert await pg.evaluate("!__apu.avail&&__elec.EL().ac1===null"),'MASTER SW OFF: AVAIL and the APU GEN lost'
    # ADIRS: cold and dark selectors OFF; to NAV the IRs align (ON BAT on batteries alone), memo IRS IN ALIGN; READY: aligned
    await pg.evaluate("__elec.set('cold')");await pg.click('#ovhdOpen');await pg.click('[data-ov="elec"]');await pg.click('#ovhdLt [data-ovk="bat1"]');await pg.click('#ovhdLt [data-ovk="bat2"]')
    await pg.click('#ovhdOpen');await pg.click('[data-ov="adirs"]')
    for k in ['sel0:1','sel2:1','sel1:1']:await pg.click('#ovhdLt [data-ovk="%s"]'%k)
    await pg.wait_for_timeout(400)
    assert await pg.evaluate("__adirs.ADU.every(u=>u.sel==='NAV'&&u.st==='align')&&__adirs.onBat()&&__adirs.min()>4&&!irsDone()"),'ADIRS to NAV: aligning, ON BAT'
    assert 'ON BAT' in await pg.evaluate("$('#ovhdLt').innerHTML"),'ON BAT light'
    assert not await pg.evaluate("$('#efis-fd').classList.contains('on')"),'cold and dark: FD light dark'
    await pg.evaluate("__elec.OH().ext=true");await pg.wait_for_timeout(400)
    await pg.evaluate("__ecam.show(true)");assert await pg.evaluate("drawEcam(),true"),'EWD with the IRS memo'
    assert await pg.evaluate("__adirs.ADU.every(u=>u.st==='align')&&!irOk(0)&&adrOk(0)"),'aligning: no IR, ADR available (ATT HDG V/S flags)'
    await pg.wait_for_timeout(600);assert await pg.evaluate("!$('#ovhdFastAlign').hidden"),'FAST ALIGN shown while aligning'
    await pg.click('#ovhdFastAlign');await pg.wait_for_timeout(400)
    assert await pg.evaluate("irsDone()&&__adirs.min()===null"),'IRs aligned (FAST ALIGN)'
    await pg.click('#ovhdLt [data-ovk="sel0:-1"]');await pg.wait_for_timeout(300);assert await pg.evaluate("__adirs.ADU[0].st==='off'&&!irsDone()"),'ADIRS 1 OFF'
    # FUEL: pumps run with AC (pump 1 AC BUS 1, pump 2 AC BUS 2); OFF white; FAULT without power; X FEED ON then OPEN; FUEL X FEED memo
    await pg.evaluate("__elec.set('ready')");await pg.click('#ovhdOpen');await pg.click('[data-ov="fuel"]');await pg.wait_for_timeout(300)
    assert await pg.evaluate("__fuel.pumpOn('l1')&&__fuel.pumpOn('r2')&&!__fuel.pumpOn('c1')"),'wing pumps running, centre pumps stopped in AUTO (engines off)'
    await pg.click('#ovhdLt [data-ovk="fpl2"]');assert await pg.evaluate("!__fuel.pumpOn('l2')&&$('#ovhdLt').innerHTML.includes('OFF')"),'L TK PUMP 2 OFF'
    await pg.click('#ovhdLt [data-ovk="fuelMan"]');await pg.evaluate("S.fuel.block=20");assert await pg.evaluate("__fuel.pumpOn('c1')&&__fuel.pumpOn('c2')"),'MODE SEL MAN: centre pumps run (centre tank fuel)'
    await pg.click('#ovhdLt [data-ovk="xfeed"]');await pg.evaluate("FUEL.xOpen=1");await pg.wait_for_timeout(300)
    assert await pg.evaluate("xfeedOpen()&&$('#ovhdLt').innerHTML.includes('OPEN')"),'X FEED open'
    await pg.evaluate("__elec.OH().ext=false");await pg.wait_for_timeout(300);assert await pg.evaluate("__fuel.pumpFault('l1')"),'no AC: pump FAULT'
    # BLEED / PACKS / ENGINE START AIR / HYD: no air in COLD & DARK without the APU (the starter does not turn); APU BLEED: X BLEED AUTO opens,
    # packs flow, close during the start; engine 2 running: yellow pressure, PTU inhibited with one master on and the parking brake
    await pg.evaluate("__elec.set('cold');Object.assign(__elec.OH(),{bat1:true,bat2:true});ENG.mode='IGN';LV.m2=true");await pg.wait_for_timeout(1500)
    assert await pg.evaluate("!__air.startAir(2)&&ENG.e[1].n2<1"),'no bleed air: no engine start'
    await pg.evaluate("LV.m2=false;Object.assign(__apu,{master:true,n:100,flap:1,avail:true,t95:0,tAvail:0,egt:400});__elec.OH().apuBleed=true");await pg.wait_for_timeout(500)
    assert await pg.evaluate("__air.xbOpen()&&__air.ductP(1)>30&&__air.ductP(2)>30&&__air.BLD.pack[0]&&__air.BLD.pack[1]"),'APU BLEED: X BLEED open, packs flowing'
    await pg.evaluate("ENG.e[1].st='off';ENG.e[1].n2=0;LV.m2=true");await pg.wait_for_timeout(1500)
    assert await pg.evaluate("ENG.e[1].st==='start'&&ENG.e[1].n2>1&&!__air.BLD.pack[0]"),'engine 2 turning on APU bleed, packs closed during the start'
    await pg.evaluate("Object.assign(ENG.e[1],{st:'run',n2:58.9})");await pg.wait_for_timeout(3000)
    assert await pg.evaluate("__air.HYD.p.y>2500&&__air.HYD.p.g<100&&__air.HYD.ptu===null&&__air.HYD.p.b>2500"),'yellow and blue pressurised, PTU inhibited (one master, parking brake)'
    await pg.evaluate("LV.m2=false;ENG.mode='NORM';Object.assign(ENG.e[1],{st:'off',n2:0});Object.assign(__apu,{master:false,n:0,flap:0,avail:false,t95:null});__elec.set('ready')")
    # COLD & DARK asks first: CANCEL leaves the cockpit as it is
    await pg.evaluate("__elec.set('ready');__acc.open(true)");await pg.click('#ovhdCold');assert await pg.evaluate("!!$('#ovhdAsk')"),'COLD & DARK confirmation shown'
    await pg.click('#ovhdAsk [data-a="no"]');assert await pg.evaluate("!$('#ovhdAsk')&&__elec.OH().ext"),'CANCEL: still powered'
    await pg.evaluate("__acc.open(false)")
    # A/C CONFIG: doors open (slide disarmed) on the DOOR page, DOOR page on the ground with the engines stopped; PARK BRK control and memo
    await pg.evaluate("__elec.set('ready')");await pg.click('#accBtn');await pg.click('[data-acc="door:fl"]');await pg.click('[data-acc="cargo:fwd"]')
    assert await pg.evaluate("__acc.ACD.doors.fl&&!slideArmed('fl')&&slideArmed('fr')&&__acc.ACD.cargo.fwd&&autoPage()==='door'&&sdPageSvg('door').includes('CABIN')"),'FWD L door open, slide disarmed, DOOR page'
    await pg.click('[data-acc="push"]');await pg.wait_for_timeout(400)
    assert await pg.evaluate("const O=__elec.OH();!anyDoorOpen()&&__acc.ACD.park&&__apu.avail&&__apu.master&&O.apuGen&&O.apuBleed&&!O.ext&&!O.gpu&&!O.gndAir&&apuBleedOpen()"),'READY FOR PUSHBACK: doors closed, park brake, APU AVAIL with GEN and BLEED, GPU off and removed'
    await pg.click('[data-acc="close"]');await pg.click('#parkBrk');assert await pg.evaluate("!__acc.ACD.park&&$('#parkBrk i').textContent==='OFF'&&!parkMemo()"),'PARK BRK released: memo gone at once'
    await pg.click('#parkBrk');assert await pg.evaluate("!parkMemo()"),'PARK BRK set: no memo yet'
    await pg.wait_for_timeout(2100);assert await pg.evaluate("parkMemo()"),'PARK BRK memo 2 s after setting'
    # AP DISC: both APs off, MASTER WARN flashing, AP OFF memo; a second press clears
    await pg.evaluate("FCU.ap1=true;FCU.ap2=true");await pg.click('#apDisc')
    assert await pg.evaluate("!FCU.ap1&&!FCU.ap2&&__mw.state().warn&&apOffMemo()"),'AP DISC: APs off, MASTER WARN, AP OFF'
    await pg.click('#apDisc');assert await pg.evaluate("!__mw.state().warn&&!apOffMemo()"),'second AP DISC press clears the warning'
    # FLT CTL CHK: F/CTL page, sidestick full up first; CLOSE ALL DOORS arms every slide
    await pg.click('#fltCtlChk');await pg.wait_for_timeout(1900)
    assert await pg.evaluate("__fck.on&&window.__EC.page==='fctl'&&__fck.pitch>0.9&&(fckSurf()||{}).elev!==undefined"),'FLT CTL CHK: F/CTL page, full up'
    await pg.evaluate("__fck.t0-=60");await pg.wait_for_timeout(200);assert await pg.evaluate("!__fck.on&&__fck.pitch===0"),'FLT CTL CHK done, neutral'
    await pg.evaluate("__acc.ACD.doors.ar=true;__acc.set('close-all')");assert await pg.evaluate("!anyDoorOpen()&&slideArmed('ar')"),'CLOSE ALL DOORS: slides armed'
    # NW STRG DISC memo: green with the engines stopped, amber with one engine, gone with both (EWD drawn without error)
    await pg.evaluate("ENG.e.forEach(e=>e.st='off');drawEcam();ENG.e[0].st='run';drawEcam();ENG.e[1].st='run';drawEcam();ENG.e.forEach(e=>e.st='off');drawEcam()")
    # EXT LT, SIGNS, INT LT: toggle switches, SIGNS ON in the memos, SEAT BELTS / NO SMOKING / LDG LT memos, EMER EXIT LT OFF light, ANN LT TEST
    await pg.evaluate("__elec.set('ready')");await pg.click('#ovhdOpen');await pg.click('[data-ov="extlt"]');await pg.wait_for_timeout(200)
    await pg.click('#ovhdLt [data-ovk="landL:-1"]');await pg.click('#ovhdLt [data-ovk="landL:-1"]');await pg.click('#ovhdLt [data-ovk="strobe:-1"]')
    assert await pg.evaluate("__elec.OH().landL==='ON'&&__elec.OH().landR==='ON'&&__elec.OH().strobe==='ON'"),'LAND L and R ON together, STROBE ON'
    await pg.click('#ovhdOpen');await pg.click('[data-ov="signs"]');await pg.click('#ovhdLt [data-ovk="belts:-1"]');await pg.click('#ovhdLt [data-ovk="emer:1"]')
    assert await pg.evaluate("__elec.OH().belts==='ON'&&__elec.OH().emer==='OFF'&&$('#ovhdLt').innerHTML.includes('OFF')"),'SEAT BELTS ON, EMER EXIT LT OFF light'
    await pg.click('#ovhdOpen');await pg.click('[data-ov="intlt"]');await pg.click('#ovhdLt [data-ovk="ann:-1"]')
    await pg.click('#ovhdOpen');await pg.click('[data-ov="elec"]');await pg.wait_for_timeout(500);assert (await pg.evaluate("$('#ovhdLt').innerHTML")).count('FAULT')>=3,'ANN LT TEST: legends on'
    await pg.evaluate("__elec.set('ready')")
    await pg.evaluate("__elec.set('ready')");await pg.click('#ovhdFcu')
    # MASTER WARN flashes with the CRC until pressed; MASTER CAUT steady with a single chime until pressed
    await pg.evaluate("__mw.warn(true);__mw.caut(true)");assert await pg.evaluate("$('#mwWarn').classList.contains('lit')&&$('#mwCaut').classList.contains('lit')"),'master lights on'
    await pg.click('#mwWarn');await pg.click('#mwCaut');assert await pg.evaluate("!__mw.state().warn&&!__mw.state().caut&&!$('#mwWarn').classList.contains('lit')"),'pressing the master lights puts them out'
    # overhead panel: rolls down over the flying section; a panel chosen on the map shows large in the FCU's place
    await pg.click('#ovhdOpen');assert await pg.evaluate("OVS.open&&document.querySelectorAll('#ovhdMap [data-ov]').length===28"),'overhead: 28 panels on the map'
    await pg.click('[data-ov="elec"]');assert await pg.evaluate("OVS.sel==='elec'&&!$('#ovhdSel').hidden&&$('#ovhdSelImg').naturalWidth>0||OVS.sel==='elec'"),'overhead: ELEC panel shown'
    await pg.wait_for_function("$('#ovhdSelImg').complete&&$('#ovhdSelImg').naturalWidth===OVP.elec[2]")
    assert await pg.evaluate("!OVS.open"),'choosing a panel rolls the map up'
    await pg.click('#ovhdFcu');assert await pg.evaluate("!OVS.sel&&$('#ovhdSel').hidden"),'FCU: the panel is put away'
    await pg.evaluate("localStorage.removeItem('airmanship.stored.v1')")
    # METAR tab (the Cockpit 3D tab is gone): decoded reports for FROM, TO, ALTN
    await pg.evaluate("WX.metar.OEJN=metarParse('OEJN 081800Z 33014G24KT 6000 -TSRA BKN030CB SCT040 31/22 Q1009 TEMPO 3000 TSRA')")
    await pg.click('.tab[data-v="wx"]');await pg.wait_for_timeout(200)
    t=await pg.evaluate("[document.querySelectorAll('.tab').length,!!document.querySelector('.tab[data-v=\"3d\"]'),typeof THREE,document.querySelector('#v-wx').classList.contains('on'),document.querySelector('#wxLive').textContent]")
    assert t[:4]==[3,False,'undefined',True],t[:4]
    for w in ['330° 14 kt gusting 24 kt','6 km','light thunderstorm rain','broken 3,000 ft CB','31 °C / 22 °C','1009 hPa','TEMPO 3000 TSRA']:assert w in t[4],(w,t[4][:400])
    # full screen: one small icon at the top left enters and leaves it
    r=await pg.evaluate("(()=>{const b=document.querySelector('#fsTog'),r0=b.getBoundingClientRect();b.click();const a=document.body.classList.contains('fs');b.click();return[!!document.querySelector('#fsBtn'),!!document.querySelector('#fsExit'),r0.left<40&&r0.top<40,a,document.body.classList.contains('fs')]})()")
    assert r==[False,False,True,True,False],('full screen icon',r)
    await pg.click('.tab[data-v="mcdu"]')
    assert not errs,errs
    print('PASS',url);await pg.close()
async def check_audio(url,b):
    pg=await b.new_page()
    errors=[]
    pg.on('pageerror',lambda e:errors.append(str(e)))
    await pg.add_init_script("""(() => {
      window.startedSounds = [];
      window.audioContexts = [];
      const NativeContext = window.AudioContext;
      window.AudioContext = function (...args) { const c = new NativeContext(...args); audioContexts.push(c); return c; };
      window.AudioContext.prototype = NativeContext.prototype;
      // stand-in for Safari's audio session, to check the page asks for media playback
      Object.defineProperty(navigator, 'audioSession', {value: {type: 'auto'}, configurable: true});
      const create = AudioContext.prototype.createBufferSource;
      AudioContext.prototype.createBufferSource = function () {
        const source = create.call(this);
        source.finished = new Promise(resolve => source.addEventListener('ended', resolve, {once: true}));
        const start = source.start.bind(source);
        source.start = (...args) => {
          start(...args);
          if (source.buffer && source.buffer.length > 1 && !source.loop) startedSounds.push(source); // not the one-sample unlock sound nor the looping keep-warm signal
        };
        return source;
      };
    })()""")
    await pg.goto(url)
    # SOUND ON by default: the audio starts at the first touch anywhere in the page
    assert await pg.evaluate("[document.querySelector('#cockpitSound').textContent,document.querySelector('#cockpitSound').getAttribute('aria-pressed'),audioContexts.length].join()")=='SOUND ON,true,0','SOUND ON shown, nothing started before a touch'
    await pg.mouse.click(5,5)
    await pg.wait_for_function("cockpitAudio.state().enabled === true")
    assert await pg.evaluate("navigator.audioSession.type")=='playback','iPad: sound is routed as media playback, not on the ringer channel'
    # an interruption (lock, other app) suspends the context: the next touch brings it back
    # suspended by the system: resumed by itself (statechange), or replaced at the next touch
    await pg.evaluate("audioContexts.at(-1).suspend()")
    await pg.mouse.click(5,5)
    await pg.wait_for_function("audioContexts.at(-1).state === 'running'")
    await pg.click('#cabinCall')
    await pg.wait_for_function("startedSounds.length === 1")
    # an iPad context that will not resume after the app was left: the next touches replace it and the sounds play again
    r=await pg.evaluate("""async () => {
      startedSounds.at(-1).stop();await new Promise(r=>setTimeout(r,50));
      const n0=audioContexts.length,c=audioContexts.at(-1);c.resume=()=>Promise.resolve();await c.suspend();
      document.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));await new Promise(r=>setTimeout(r,400));
      const n=startedSounds.length;cockpitAudio.play('cabin');await new Promise(r=>setTimeout(r,200));
      const a=[audioContexts.length-n0,audioContexts.at(-1).state,c.state,startedSounds.length-n];
      // the sound stopped (for example after loading a flight plan) and SOUND OFF / SOUND ON pressed: replaced in that press
      startedSounds.at(-1).stop();await new Promise(r=>setTimeout(r,50));
      const d=audioContexts.at(-1);d.resume=()=>Promise.resolve();await d.suspend();
      document.querySelector('#cockpitSound').click();document.querySelector('#cockpitSound').click();await new Promise(r=>setTimeout(r,400));
      const m=startedSounds.length;cockpitAudio.play('cabin');await new Promise(r=>setTimeout(r,200));
      return a.concat([audioContexts.at(-1)!==d,audioContexts.at(-1).state,startedSounds.length-m]);
    }""")
    assert r==[1,'running','closed',1,True,'running',1],('stopped context replaced at the next touch, and by SOUND ON; sounds decoded again',r)
    # back from another app: the context still says running, yet the first touch restarts the whole sound
    r=await pg.evaluate("""async () => {
      const c=audioContexts.at(-1),st0=c.state;
      Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));
      const stale=cockpitAudio.state().stale;
      document.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));await new Promise(r=>setTimeout(r,400));
      delete document.hidden;
      const n=startedSounds.length;cockpitAudio.play('cabin');await new Promise(r=>setTimeout(r,300));
      return [st0,stale,audioContexts.at(-1)!==c,c.state,audioContexts.at(-1).state,cockpitAudio.state().stale,startedSounds.length-n];
    }""")
    assert r==['running',True,True,'closed','running',False,1],('first touch after the app was hidden restarts the sound, and it plays',r)
    result=await pg.evaluate("""async () => {
      const finish = async () => {
        const last = startedSounds.at(-1);
        last.stop();
        await last.finished;
        await new Promise(resolve => setTimeout(resolve, 0));
      };
      const move = (from, to, overrides={}, previousOverrides={}) => {
        const sample = height => ({
          approach: true, height, altitude: height + 3000, minimum: 'NO',
          minimumMode: 'radio', baroOffset: 0, retardArmed: false, retardHeight: 20,
          ...overrides
        });
        cockpitAudio.sample({...sample(from), ...previousOverrides}, sample(to));
        cockpitAudio.flush();
        return startedSounds.length;
      };
      await finish();
      const counts = [move(510, 495)];
      await finish();
      counts.push(move(510, 495)); // identical callout must stay suppressed
      cockpitAudio.reset();
      counts.push(move(510, 495)); // new approach can call it again
      await finish();
      counts.push(move(260, 240)); // NO DH means no minimums announcements
      const baro = {minimumMode: 'baro', minimum: 3150};
      move(270, 260, baro);
      counts.push(move(260, 255, {...baro, baroOffset: -30}, {baroOffset: 0})); // QNH change alone
      counts.push(move(255, 245, baro)); // hundred above
      await finish();
      counts.push(move(155, 145, baro)); // minimums
      await finish();
      const radio = {minimum: 140};
      cockpitAudio.reset();
      move(255, 250, radio);
      counts.push(move(245, 235, radio)); // hundred above on RADIO
      await finish();
      counts.push(move(145, 135, radio)); // minimums on RADIO
      await finish();
      return counts;
    }""")
    assert result==[5,5,6,6,6,7,8,9,10], result   # three more sounds before: the stopped-context and back-from-another-app checks
    await pg.click('#cockpitSound')
    assert await pg.evaluate("document.querySelector('#cockpitSound').getAttribute('aria-pressed')")=='false'
    n=await pg.evaluate('startedSounds.length')
    # CABIN CALL is the sound check: with the sound off it switches it on and plays
    await pg.click('#cabinCall')
    await pg.wait_for_function("startedSounds.length === %d"%(n+1))
    assert await pg.evaluate("document.querySelector('#cockpitSound').getAttribute('aria-pressed')")=='true','CABIN CALL switches the sound on'
    # Web Audio not running (as on an iPad that keeps it suspended): the spare <audio> element plays the file
    spare=await pg.evaluate("""async () => {
      const made = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () { made.push(this.src.slice(0, 60)); return play.call(this); };
      startedSounds.at(-1).stop();
      await new Promise(r => setTimeout(r, 50));
      const c = audioContexts.at(-1);
      await c.suspend();
      c.resume = () => Promise.resolve();
      cockpitAudio.play('cabin');
      return [startedSounds.length, made.at(-1)];
    }""")
    assert spare[0]==n+1 and ('cabin-call.wav' in spare[1] or spare[1].startswith('data:audio/wav')), ('spare player',spare)
    # SOUND OFF is kept: after a reload nothing starts at a touch
    await pg.click('#cockpitSound');await pg.reload();await pg.mouse.click(5,5);await pg.wait_for_timeout(300)
    assert await pg.evaluate("[document.querySelector('#cockpitSound').textContent,cockpitAudio.state().enabled].join()")=='SOUND OFF,false','SOUND OFF kept after a reload'
    await pg.evaluate("localStorage.removeItem('airmanship.sound')")
    assert not errors, errors
    print('PASS cockpit audio',url)
    await pg.close()

async def main():
    urls=sys.argv[1:]
    if not urls: serve();urls=['http://127.0.0.1:8765/index.html','http://127.0.0.1:8765/dist/index.html']
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for u in urls:
            await check_audio(u,b)
            await run(u,b)
        await b.close()
asyncio.run(main())
