'use strict';
/* ================= procedures (typed from charts) ================= */
const A=(t,v)=>({t,v});
const W=(id,o)=>Object.assign({k:'wpt',id},o||{});
const C2E=()=>[W('JN240',{alt:A('+',1600),spd:210,lbl:'C146°'}),W('JN242',{alt:A('-',7000),lbl:'C130°'}),W('ORPAR',{alt:A('-',7000),dist:8.2})];
const RIB=()=>[W('RIBIL',{alt:A('+',10000),dist:24.6})];
const C2W=()=>[W('JN254',{lbl:'C336°',dist:12.8}),W('JN276',{alt:A('@',6000),lbl:'C332°',dist:7.2}),W('JN383',{dist:10.4})];
const SIDS={OEJN:{
 '16C':{
  BOMO2E:[...C2E(),...RIB(),W('JN397',{alt:A('+',12000),dist:8.5}),W('BOMOX',{dist:51.3})],
  DATA2E:[...C2E(),...RIB(),W('JN229',{dist:15.6}),W('JN326',{alt:A('+',13000),dist:11.4}),W('DATAP',{dist:18.4})],
  EGRE2E:[...C2E(),...RIB(),W('JN229',{dist:15.6}),W('EGREP',{dist:28.1})],
  ISLA2E:[...C2E(),W('JN222',{dist:15.7}),W('ISLAM',{dist:11.1})],
  MIGD2E:[...C2E(),...RIB(),W('JN397',{alt:A('+',12000),dist:8.5}),W('JN398',{dist:10.9}),W('MIGDA',{dist:35.3})]},
 '34C':{
  BOMO2W:[...C2W(),W('JN234',{dist:6.2}),W('JN274',{dist:11.8}),W('BOMOX',{dist:16.7})],
  DATA2W:[...C2W(),W('RALVI',{dist:10.9}),W('JN510',{alt:A('-',13000),dist:25.3}),W('DATAP',{dist:8.0})],
  EGRE2W:[...C2W(),W('RALVI',{dist:10.9}),W('JN520',{alt:A('-',13000),dist:25.9}),W('EGREP',{dist:17.5})],
  ISLA2W:[...C2W(),W('RALVI',{dist:10.9}),W('JN530',{dist:19.4}),W('ISLAM',{alt:A('-',13000),dist:35.7})],
  MIGD2W:[...C2W(),W('JN234',{dist:6.2}),W('MIGDA',{dist:25.0})]}}};
/* approaches and STARs: js/data/procgen.js (tools/navdb/procgen.py, typed from the charts) */
const APPRS={};
const STARS={};
const AWY={L677:['MIGDA','RIDEP','YEN','RAGNO','ORGIM','TUGRU','WEJ'],V54:['WEJ','LABUN','NETOL','DEMSU','TBK'],
  /* airway segments as printed on the OFPs of 15 Nov 2026 (M872: the WEJ-BOVET part and the MEDRO-ORDEM part, joined at Madinah) */
  M872:['WEJ','KULKI','TULOK','BOVET','MEDRO','GOKSA','BDB','DAW','TASBA','ORDEM'],
  Y216:['IVONU','GIDUV','ITLIX','KURDO','DAMUL','BOTIK','ITSEP'],
  B417:['EGREP','PATOR','DASOR','ASVIV','BDB','KURDO','KINOB','AMBIV','GAS'],
  L604:['GAS','NAGSA','KUMTO','LABIS','PUSLA','LOROX','MGA','MUSRI','KASOM','UMENA','TABTA','KFA'],
  T532:['EGREP','PATOR','IMGOB','BOXEB','KODIS','DAW','TASBA','ORDEM','KAVUR','KSA'],
  H976:['KSA','ORNIP','ORLOK','MUSRI'],N687:['KFA','ULDEG','SETBA','DEMKA'],H732:['KFA','OTISU'],A776:['KFA','OTISU'],
  N112:['OTISU','RAPLO','GETOT'],Q212:['GETOT','SIVAG','MEMGO','REXOV','KSA'],
  G782:['KSA','DURMA','UMASU','RGB','TUKVU','ASMUN','DFN','BOPEV','VEMEM'],
  V31:['EGPOB','DATVA','BHA'],V40:['BHA','EMEKO','KEDAS','ABH'],
  /* from the OFPs FAD13 / FAD14 (Riyadh - Abha): the segments flown, in the order of the OFP */
  Z414:['MERVI','ASMIS','PUSUM','OBSAM','RAKLI','SENRA','EMEKO'],H75:['ABH','DUMSI','IRBAB'],Q313:['IRBAB','KATIX','ALMIN','EGMOT','ULDUP','DANOM','UMRAN','MOBAG'],
  /* B544: the ABH-BOSUT-JDW part and the NOMDA-SISUD part north of Jeddah, joined at JDW */
  B544:['ABH','ITESO','RABGO','QUN','TORBI','LOVIL','BOSUT','JDW','NOMDA','RBG','ASLAD','SISUD','PMA'],
  T510:['WEJ','KULKI','VELEK','VEDAX','TORTI','RBG'],A424:['JDW','DATAP','RULEB','ORMEK','DEGVU','PMA'],
  /* airways of the OFP routes to the alternates */
  Z712:['PEGUR','SIGRO','IVUDA','WEJ'],N697:['KFA','TAYMA','LABLI','MEDGO','LUGAL','SIBLI','ANTER','BPN'],G674:['BPN','SERPU','MOBAD','GAS'],
  H616:['BPN','SERPU','MOBAD','GAS','MUNPI','ROSUL','EMURI','KUKNI','PMA'],Y155:['UMASU','RGB','LAKMI','KUTOL','PUSDI','IMGUT','ALPUT','VUTEX','VEMEM']};

/* Transition altitudes (ft). Check against the current AIP before relying on them. */
const TA={OEJN:13000,OETB:13000,OEMA:13000,OERK:13000,OEAB:13000,OEGS:13000,OEAH:13000};
