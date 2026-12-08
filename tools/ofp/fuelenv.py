#!/usr/bin/env python3
"""Fuel consumption envelope from the flyadeal OFPs (the average used by js/perf.js PM and js/ecam.js engine fuel flow).

Usage (from the repository root):  python3 tools/ofp/fuelenv.py DIR_WITH_OFP_PDFS
Only A320neo (A20N) flight plans are used: an A320ceo plan (FAD385/386, HZ-FAH) burns 15-25 % more in climb and cruise.
Needs pdftotext (poppler) and numpy. Reads the navigation log of each OFP (cumulative time and burn at every waypoint; the burn
column includes the taxi fuel, which is removed) and prints:
  - climb, brake release to TOC: fuel, time and distance, fitted as (a FL + b FL^2) x (TOM / 65 t)^c
  - cruise, TOC to TOD: fuel flow, fitted as (k0 + k1 FL + k2 FL^2) x (mass / 65 t)^c, weighted by the cruise time
  - descent, TOD to touchdown: straight-in arrivals (no level leg after TOD), and the level legs after TOD
  - holding: the final reserve fuel flow
The figures are planning figures from the PPS flight plans: training data only, never for flight planning."""
import os, re, sys, glob, json, math, subprocess
import numpy as np
def hm(s): h, m = s.split(':'); return int(h)*60 + int(m)
def read(txt):
    L = txt.split('\n'); g = lambda p: (re.search(p, txt, re.M) or [None, None])[1]
    o = {'type': g(r'HZ[A-Z]+ /(\w+)'), 'flt': g(r'FLIGHT NBR: (\S+)'), 'fl': int(g(r'PLN FL\s+: (\d+)')), 'tom': int(g(r'^TOM\s+:\s+(\d+)')), 'ldm': int(g(r'^LDG MASS\s*:\s+(\d+)')),
         'taxi': int(g(r'^TAXI\s+:\s+(\d+)')), 'clb': g(r'Climb\s*:\s*(.*?)\s+Descent')}
    fr = re.search(r'^FINAL RES\s*:\s+(\d+):(\d+)\s+(\d+)', txt, re.M); al = re.search(r'^ALT \(\w+\)\s*:\s+\d+:\d+\s+(\d+)', txt, re.M)
    o['hold'] = (int(fr[3]) / hm(fr[1] + ':' + fr[2]) * 60, o['ldm'] - int(al[1]))
    i0 = next(i for i, l in enumerate(L) if l.startswith('AWY ')); ia = next(i for i, l in enumerate(L) if l.startswith('ROUTE TO ALTERNATE'))
    rows = []
    for i in range(i0, ia - 1):
        l = L[i]
        if '___/___' not in l: continue
        m2 = re.search(r'[NS]\d+:[\d.]+ [EW]\d+:[\d.]+\s+(\d+:\d+)\s+\S+\s+-?\d+\s+\d+', L[i+1])
        a, b = l.split('___/___'); t = a.split(); u = b.split()
        if not m2 or len(t) < 4 or len(u) < 3 or not (t[-3].isdigit() and t[-2].isdigit()): continue
        rows.append({'id': t[1] if l.startswith(' ') else t[2], 'dst': int(t[-2]), 'fl': u[1], 'burn': int(u[2]), 't': hm(m2[1])})
    o['rows'] = rows; return o
def phases(o):
    R = o['rows']; c = next(i for i, r in enumerate(R) if r['id'] == '-TOC-'); d = next(i for i, r in enumerate(R) if r['id'] == '-TOD-')
    m = re.match(r'(\d+) NM in (\d+:\d+) hrs\s+(\d+)', o['clb'])
    o['climb'] = {'d': int(m[1]), 't': hm(m[2]), 'f': int(m[3]) - o['taxi']}
    o['cruise'] = {'t': R[d]['t'] - R[c]['t'], 'f': R[d]['burn'] - R[c]['burn'], 'm': o['tom'] + o['taxi'] - (R[c]['burn'] + R[d]['burn']) / 2}
    dsc = [0, 0, 0]; lvl = [0, 0]
    for i in range(d + 1, len(R)):
        dt, df = R[i]['t'] - R[i-1]['t'], R[i]['burn'] - R[i-1]['burn']
        if R[i]['fl'].isdigit(): lvl[0] += dt; lvl[1] += df
        else: dsc[0] += dt; dsc[1] += df; dsc[2] += R[i]['dst']
    o['descent'] = {'t': dsc[0], 'f': dsc[1], 'd': dsc[2]}; o['level'] = {'t': lvl[0], 'f': lvl[1]}
    return o
def fitpow(x, w, y, cols, cr, wt=None):
    best = None
    for c in cr:
        A = np.c_[cols] .T * (w ** c)[:, None]; W = np.sqrt(wt) if wt is not None else np.ones_like(y)
        co, *_ = np.linalg.lstsq(A * W[:, None], y * W, rcond=None); r = y - A @ co; s = math.sqrt(np.average(r ** 2, weights=wt))
        if best is None or s < best[0]: best = (s, c, co)
    return best
def main():
    F = []
    for f in sorted(glob.glob(os.path.join(sys.argv[1], '**', '*.pdf'), recursive=True)):
        txt = subprocess.run(['pdftotext', '-layout', f, '-'], capture_output=True, text=True).stdout
        if 'COMPUTER FLIGHT PLAN' in txt:
            o = read(txt)
            if o['type'] != 'A20N': print('skipped (not an A320neo):', o['flt'], o['type']); continue   # the A320ceo burns 15-25 % more
            F.append(phases(o))
    print(len(F), 'A320neo OFPs:', ' '.join(o['flt'] for o in F))
    fl = np.array([o['fl'] for o in F], float); w = np.array([o['tom'] for o in F]) / 65000
    for k, n in (('f', 'climb fuel kg'), ('t', 'climb time min'), ('d', 'climb distance NM')):
        s, c, co = fitpow(fl, w, np.array([o['climb'][k] for o in F], float), [fl, fl ** 2], np.arange(0, 3.01, 0.05))
        print('%-18s = (%.5f FL + %.7f FL^2) x (TOM/65 t)^%.2f   rms %.1f' % (n, co[0], co[1], c, s))
    Z = [o for o in F if o['cruise']['t'] >= 20]
    fz = np.array([o['fl'] for o in Z], float); s, c, co = fitpow(fz, np.array([o['cruise']['m'] for o in Z]) / 65000,
        np.array([o['cruise']['f'] / o['cruise']['t'] * 60 for o in Z]), [np.ones_like(fz), fz, fz ** 2], np.arange(0.3, 1.61, 0.05), np.array([o['cruise']['t'] for o in Z], float))
    print('cruise fuel flow kg/h = (%.1f + %.3f FL %+.6f FL^2) x (mass/65 t)^%.2f   rms %.0f' % (co[0], co[1], co[2], c, s))
    S = [o for o in F if not o['level']['t']]
    print('descent, straight-in (%d flights): %.0f kg, %.1f min, %.0f NM, %.0f kg/h' % (len(S), np.mean([o['descent']['f'] for o in S]), np.mean([o['descent']['t'] for o in S]),
          np.mean([o['descent']['d'] for o in S]), sum(o['descent']['f'] for o in S) / sum(o['descent']['t'] for o in S) * 60))
    lt = sum(o['level']['t'] for o in F); print('level legs after TOD: %.0f kg/h over %d min' % (sum(o['level']['f'] for o in F) / max(1, lt) * 60, lt))
    print('holding (final reserve): median %.0f kg/h' % np.median([o['hold'][0] for o in F]))
if __name__ == '__main__': main()
