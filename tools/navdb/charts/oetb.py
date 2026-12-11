# OETB Tabuk / Prince Sultan bin Abdulaziz. Jeppesen 11-1, 13-1, 13-2, 13-3, 13-4 (eff 9 Jul 26).
# No SIDs or STARs published: departures are NO SID (or radar vectors), arrivals start at the approach IAFs.
AP = Apt('OETB', var=3.2)
a = AP
# ---- TBK VORTAC radial/DME fixes ----
for r, d, n in [(43, 15, 'D043O'), (179, 15, 'D179O'), (120, 15, 'D120O'), (90, 15, 'D090O'), (70, 15, 'D070O'),
                (61, 15, 'MUPVA'), (61, 20, 'D061T'), (242, 15, 'D242O'), (242, 4.4, 'RIKOL'), (123, 15, 'D123O'),
                (123, 5.4, 'KUMDI'), (123, 1.3, 'MA31'), (61, 13, 'D061M'), (343, 13, 'D343M'), (313, 13, 'D313M'),
                (313, 9.8, 'D313J'), (313, 6.3, 'RAGMI'), (313, 1.8, 'MA13'), (62, 3.1, 'MA24')]:
    a.fix(n, a.rad('TBK', r, d))
# ---- runway distances checked against the chart DME/altitude tables: ITBK reads about 0.1-0.2 at the 24 threshold (LOC table:
# D2.0 3084 ft on 2.50°), IPKS about 0.2 at the 31 threshold, TBK D2.28 on R-062 at the 24 threshold (VOR 24 table) ----
a.fix('SOBOX', a.ext('24', 5.7))      # D5.8 ITBK / D8.0 TBK, GS 4130 on 2.50°, 4400 on 3.00°
a.fix('CI24', a.ext('24', 8.7))       # D8.8 ITBK
a.fix('ITNOG', a.ext('31', 5.0))      # D5.2 IPKS, GS 4227
a.fix('D062R', a.rad('TBK', 62, 18))  # 10 NM beyond SOBOX on R-062 (course reversal, VOR/ILS 24 from TBK)
def on_arc(rwy, r=15.0):
    """point on the extended centreline of rwy at r NM from TBK (15 DME arc joining the final)"""
    lo, hi = 1.0, 30.0
    for _ in range(40):
        m = (lo + hi) / 2
        if gc(a.P('TBK'), a.ext(rwy, m)) < r: lo = m
        else: hi = m
    return a.ext(rwy, (lo + hi) / 2)
a.fix('C131', on_arc('31'))           # D15.0 TBK / D14.8 IPKS, where both 15 DME arcs join the ILS 31 localizer
def rev(name, end, out, side):
    """course reversal after the outbound leg (Jeppesen 45°/180°): from end, 45° to side for 3 NM, then the 180° turn back
    (a point 1.5 NM on the way round), then inbound; side -1 left first (e.g. 123° then 078°/258°), +1 right first"""
    pa = a.frm(end, out + side * 45, 3.0); a.fix(name + 'A', pa)
    a.fx['_'] = pa; a.fix(name + 'B', a.frm('_', out - side * 45, 1.5)); del a.fx['_']
    return [W(name + 'A', '@5000'), W(name + 'B', '@5000')]
for k in ['MUPVA', 'SOBOX', 'CI24', 'ITNOG', 'C131', 'D062R']:
    a.notes.append('%-6s D%.1f TBK' % (k, gc(a.P('TBK'), a.P(k))))
a.notes.append('MUPVA  %.2f NM between D15 TBK R-061 and D12.6 from the 24 threshold (D12.8 ITBK)' % gc(a.P('MUPVA'), a.ext('24', 12.6)))

MISS_24 = [W('TBK', '+3500'), W('MUPVA', '@6000'), HOLD(241, 'R', 6000)]
# 11-1 / 13-3: 15 DME arc from D043O (5000 NoPT) or from D179O (5500 NoPT to D090O, then 5000) to MUPVA; D20 TBK R-061 [D061T]
# 5.0 NM to MUPVA at 5000; MUPVA 242° 7.0 NM to SOBOX. From TBK: R-062 outbound through SOBOX (8000 until established, 5000) to
# 10 NM beyond SOBOX, course reversal 017°/197°, inbound 242°.
VIA_24 = {'D043O': [W('D043O', '+5000'), ARC('MUPVA', 'TBK', '@5000')],
          'D179O': [W('D179O', '+5500'), ARC('D090O', 'TBK', '+5500'), ARC('MUPVA', 'TBK', '@5000')],
          'D061T': [W('D061T', '+5000'), W('MUPVA', '@5000')],
          'TBK': [W('TBK', '+8000'), W('D062R', '@5000')] + rev('PT24', 'D062R', 62, -1)}
a.apprs['ILS24'] = dict(type='ILS', rwy='24', crs=242, nav='ITBK', freq=109.5, gpa=2.5, tch=51, vias=VIA_24,
                        final=[W('CI24', '+4400'), W('SOBOX', '@4130')], dest={'lbl': 'C242°', 'alt': A('@2602')},
                        missed=MISS_24)
# LOC 24 (11-1, LOC (GS out) minima, MDA 3000): the ILS 24 procedure without the glide slope
a.apprs['LOC24'] = dict(a.apprs['ILS24'], type='LOC')
a.apprs['VOR24'] = dict(type='VOR', rwy='24', crs=242, vor='TBK', tch=51, vias=VIA_24,
                        final=[W('SOBOX', '@4400'), W('MA24', '@3000')], dest={'lbl': 'C242°', 'alt': A('@2602')},
                        missed=MISS_24)
# 13-1: 15 DME arc from D179O (5200 NoPT) to D242O, 062° 10.6 NM to RIKOL; from TBK R-242 outbound through RIKOL to 10 NM beyond,
# course reversal 287°/107°, inbound 062°
a.apprs['VOR06'] = dict(type='VOR', rwy='06', crs=62, vor='TBK', tch=50,
                        vias={'D179O': [W('D179O', '+5200'), ARC('D242O', 'TBK', '@5200')],
                              'TBK': [W('TBK', '+8000'), W('D242O', '@5000')] + rev('PT06', 'D242O', 242, 1)},
                        final=[W('RIKOL', '@4200')], dest={'lbl': 'C062°', 'alt': A('@2595')},
                        missed=[W('MUPVA', '+6000'), HOLD(241, 'R', 6000)])
a.apprs['VOR13'] = dict(type='VOR', rwy='13', crs=133, vor='TBK', tch=50,
                        # 13-2: the 13 DME arc from D061M (IAF) through D343M, R-343 outbound from TBK (IAF, 8000 until established on
                        # the radial), and D313M direct; the arc ends at D313M (D13.0), then 133° inbound
                        vias={'D061M': [W('D061M', '+5000'), ARC('D343M', 'TBK', '+5000'), ARC('D313M', 'TBK', '@5000')],
                              'D343M': [W('D343M', '+5000'), ARC('D313M', 'TBK', '@5000')],
                              'D313M': [W('D313M', '@5000')],
                              'TBK': [W('TBK', '+8000'), W('D343M', '+5000'), ARC('D313M', 'TBK', '@5000')]},
                        final=[W('D313M', '@5000'), W('D313J', '+3500'), W('RAGMI', '@4200'), W('MA13', '@3160')],
                        dest={'lbl': 'C133°', 'alt': A('@2580')},
                        missed=[HDG(133, 3500), W('MUPVA', '@6000'), HOLD(241, 'R', 6000)])
# 13-4 (VOR DME 1 Rwy 31): 15 DME arc from D043O (5000 NoPT) or D179O (5500 NoPT) to D123O, 303° 9.6 NM to KUMDI at 4200; R-061 to
# MUPVA by ATC at 5000, then the arc; from TBK R-123 outbound through KUMDI (8000 until established, 5000) to 10 NM beyond KUMDI,
# course reversal 078°/258°, inbound 303°
a.apprs['VOR31-1'] = dict(type='VOR', rwy='31', crs=303, vor='TBK', tch=59,
                        vias={'D179O': [W('D179O', '+5500'), ARC('D123O', 'TBK', '@5500')],
                              'D043O': [W('D043O', '+5000'), ARC('D123O', 'TBK', '@5000')],
                              'MUPVA': [W('MUPVA', '+5000'), ARC('D123O', 'TBK', '@5000')],
                              'TBK': [W('TBK', '+8000'), W('D123O', '@5000')] + rev('PT31', 'D123O', 123, -1)},
                        final=[W('KUMDI', '@4200'), W('MA31', '@2900')], dest={'lbl': 'C303°', 'alt': A('@2598')},
                        missed=[HDG(310, 3500), W('MUPVA', '@6000'), HOLD(241, 'R', 6000)])
# 11-2 (ILS DME Rwy 31, IPKS 111.9, 309°, GS 3.00°, TCH 59): 15 DME arc from D043O (5000 NoPT) or D179O (5500 NoPT) to the localizer
# at D15 TBK / D14.8 IPKS [C131], 309° 9.6 NM to ITNOG (4300 to the GS intercept); R-061 to MUPVA by ATC at 5000, then the arc;
# from TBK 127° 5.4 NM to ITNOG (8000 until established, 5000), outbound 129° 10 NM, course reversal 084°/264°, inbound 309°
a.apprs['ILS31'] = dict(type='ILS', rwy='31', crs=309, nav='IPKS', freq=111.9, tch=59,
                        vias={'D179O': [W('D179O', '+5500'), ARC('C131', 'TBK', '@5500')],
                              'D043O': [W('D043O', '+5000'), ARC('C131', 'TBK', '@5000')],
                              'MUPVA': [W('MUPVA', '+5000'), ARC('C131', 'TBK', '@5000')],
                              'TBK': [W('TBK', '+8000'), W('C131', '@5000')] + rev('PI31', 'C131', 129, -1)},
                        final=[W('ITNOG', '@4200', lbl='C309°')], dest={'lbl': 'C309°', 'alt': A('@2598')},
                        missed=[HDG(309, 3500), W('MUPVA', '+6000'), HOLD(241, 'R', 6000)])

# LOC 31 (11-2, LOC (GS out) minima, MDA 2900): the ILS 31 procedure without the glide slope
a.apprs['LOC31'] = dict(a.apprs['ILS31'], type='LOC')

# ---- VOR DME or TACAN 2 Rwy 31 (13-5): TBK 9 DME arc, MEMTO D3.6 FAF, MAP D1.3 ----
for r, d, n in [(43, 9, 'D043I'), (179, 9, 'D179I'), (123, 9, 'D123I'), (123, 3.6, 'MEMTO'), (123, 1.3, 'MA312'), (61, 9, 'D061I')]:
    a.fix(n, a.rad('TBK', r, d))
a.apprs['VOR31-2'] = dict(type='VOR', rwy='31', crs=303, vor='TBK', tch=59,
                          vias={'D043I': [W('D043I', '+5000'), ARC('D123I', 'TBK', '@5000')],
                                'D179I': [W('D179I', '+5000'), ARC('D123I', 'TBK', '@5000')],
                                'TBK': [W('TBK', '+8000'), W('D061I', '@5000'), ARC('D123I', 'TBK', '@5000')]},
                          final=[W('D123I', '@5000'), W('MEMTO', '@3600'), W('MA312', '@2900')], dest={'lbl': 'C303°', 'alt': A('@2598')},
                          missed=[HDG(303, 3500), W('MUPVA', '@6000'), HOLD(241, 'R', 6000)])
