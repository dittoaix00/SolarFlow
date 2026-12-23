"""Discrete layout search. Only the financial stage sees tariff and capital costs."""
import json, math, itertools
from functools import lru_cache
from collections import Counter
import numpy as np
import opt_land as land, opt_sun as sun, opt_fin as fin, routing

KINDS=['south','north','east','west','eastwest','seasonal','step3','step5','step7','single','dual','custom']
KEYS=['kind','pitch','tilt','azimuth','rows','cols']
DEFAULT=dict(**sun.DEFAULTS,**fin.DEFAULT,lat=14,lon=101,tz=7,ratio=1.25,panelWidth=1.134,panelLength=2.4,
             setback=8,road=6,roadOffset=0,gap=1.2,wp=600,tableGap=.2,clearance=.8,mechanicalGap=.2,
             padArea=120,drainWidth=0,orientation='portrait',kind='south',pitch=6,tilt=10,
             azimuth=180,rows=2,cols=10,budget=0,capacity=0,comparison='land',
             summerWeight=1,rainWeight=.7,winterWeight=1)
def config(p):
    p={**DEFAULT,**p}
    kind=p['kind']
    if kind not in KINDS: raise ValueError('ตรวจชนิดโครงสร้าง')
    p.update(tracker=kind in land.TRACKING,azimuth=land.CARDINAL.get(kind,p['azimuth']))
    for k in ('rows','cols','shared'):
        if int(p[k])!=p[k] or p[k]<1:raise ValueError(k+' ต้องเป็นจำนวนเต็มบวก')
        p[k]=int(p[k])
    if p['budget']<0 or p['capacity']<0:raise ValueError('งบและกำลังต้องไม่ติดลบ')
    if p['comparison']=='budget' and not p['budget']:raise ValueError('ระบุเพดานงบเป็นบาท')
    if p['comparison']=='capacity' and not p['capacity']:raise ValueError('ระบุกำลัง DC เป้าหมาย (kWp)')
    return p

def fit(p,g):
    n=len(g['tables'])
    unit=p['rows']*p['cols']*p['wp']/1000
    if p['comparison']=='capacity':
        m=round(p['capacity']/unit)
        if not 1<=m<=n or abs(m*unit-p['capacity'])>1e-6:raise ValueError('วางโต๊ะเต็มไม่ได้ตามกำลังที่กำหนด')
        n=m
    if p['budget']:
        lo,hi=0,n
        while lo<hi:
            m=(lo+hi+1)//2
            motors=math.ceil(m/p['shared'])*(2 if p['kind']=='dual' else 1) if p['tracker'] else 0
            if fin.capex(p,dict(dc=m*unit,motors=motors))<=p['budget']:lo=m
            else:hi=m-1
        if not lo or (lo<n and p['comparison']=='capacity'):raise ValueError('งบไม่พอ')
        n=lo
    return land.truncate(g,n) if n<len(g['tables']) else g

@lru_cache(16000)
def cached(key,site):
    p=json.loads(key)
    p.update(site.params)
    return physics(p,site,False)[0]

class Site:
    def __init__(self,weather,params):
        self.weather=weather
        self.params=params

def physics(p,site,detail):
    g=fit(p,land.layout(dict(p,fast=not detail)))
    s=sun.simulate(dict(p,weather=site.weather),g,detail)
    if s['annual']<=0:raise ValueError('ไม่มีไฟสุทธิ')
    if s['spares']:raise ValueError('มีแผงเหลือจากการจัดสตริง')
    if detail:routing.route(p,g,s)
    s.update(rai=g['area']/1600,tables=len(g['tables']),panels=len(g['tables'])*p['rows']*p['cols'],
             clearGap=g['clearGap'],rowCount=g['rowCount'],gcr=g['gcr'],utilization=g['utilization'])
    return s,g

def evaluate(p,site,detail=False):
    p=config(p)
    if detail:
        s,g=physics({**p,**site.params},site,True)
    else:
        key=json.dumps({k:v for k,v in p.items() if (k not in fin.DEFAULT and k!='extraCosts') or p['budget']},sort_keys=True)
        s=cached(key,site)
    f=fin.finance(p,s,detail)
    result={**{k:p[k] for k in KEYS},**s,**f,'density':s['annual']/s['rai'],'eff':1e6*s['annual']/f['capex']}
    if detail:return dict(p={**p,'exclusions':site.params.get('exclusions',[])},g=g,s=result)
    return result

def grid(a,b,d):
    if d<=0 or a>b or (b-a)/d>2000:raise ValueError('ตรวจช่วงและขนาดขั้นการค้นหา')
    return [round(a+i*d,7) for i in range(math.floor((b-a)/d+1e-8)+1)]

def variants(p,q):
    pitches,tilts,azimuths=[grid(*q[k]) for k in ('pitches','tilts','azimuths')]
    for kind in q['kinds']:
        if kind not in KINDS:raise ValueError('ชนิดไม่ถูกต้อง')
        angles=azimuths if kind=='custom' else [land.CARDINAL.get(kind,180)]
        slopes=[p['tilt']] if kind in land.TRACKING or kind=='seasonal' else tilts
        for (r,c),a,t,d in itertools.product(q['tables'],angles,slopes,pitches):
            yield dict(p,kind=kind,rows=r,cols=c,azimuth=a,tilt=t,pitch=d)

def rank(items,weights,p):
    fixed=[r for r in items if r['kind'] not in land.TRACKING and r['kind']!='seasonal']
    base=max(fixed,key=lambda x:x['npv'],default=None)
    keys=['annual','npv','lcoe','capex','conservative']
    if len(weights)!=5 or min(weights)<0 or not sum(weights):raise ValueError('ตรวจน้ำหนักคะแนน')
    matrix=np.array([[x[k]*(-1 if k in ('lcoe','capex') else 1) for k in keys] for x in items],float)
    spans=np.ptp(matrix,axis=0)
    scores=((matrix-matrix.min(axis=0))/np.where(spans,spans,1))@np.array(weights)/sum(weights)*100
    # Two objectives, sorted by capital then decreasing yield, ties retained.
    best=-math.inf
    for i in sorted(range(len(items)),key=lambda i:(items[i]['capex'],-items[i]['annual'])):
        r=items[i]
        r['pareto']=r['annual']>best or (r['annual']==best and r['capex']==last)
        if r['annual']>best:best,last=r['annual'],r['capex']
        r['score']=float(scores[i])
        if r['kind'] in land.TRACKING:
            r['decision']=fin.decision(p,r,r,base,base) if base else dict(go=False,reasons=['ไม่มีแบบคงที่ในชุดค้นหา'])
        r['eligible']=r.get('decision',{}).get('go',True) and r['npv']>=p['minNPV'] and r['lcoe']<=p['maxLCOE']
    winners={}
    for k in ['annual','density','eff','capex','npv','irr','lcoe','payback','conservative','score','viable']:
        field='annual' if k=='viable' else k
        pool=[i for i,r in enumerate(items) if r[field]!=None and (k not in ('score','viable','conservative') or r['eligible'])]
        winners[k]=(min if k in ('capex','lcoe','payback') else max)(pool,key=lambda i:items[i][field],default=None)
    return winners,base

def search(p,q,site):
    p=config(p)
    jobs=list(itertools.islice(variants(p,q),30001))
    if not jobs or len(jobs)>30000:raise ValueError('เลือก 1–30,000 แบบต่อการค้นหา')
    items=[];errors=Counter()
    for i,params in enumerate(jobs,1):
        try:items.append(evaluate(params,site))
        except ValueError as e:errors[str(e)]+=1
        if i==1 or i%30==0 or i==len(jobs):yield dict(done=i,total=len(jobs),valid=len(items))
    if not items:raise ValueError('ไม่มีผังผ่านเกณฑ์ · '+' · '.join(k for k,n in errors.most_common(3)))
    winners,base=rank(items,q['weights'],p)
    yield dict(items=items,winners=winners,base=base,rejected=sum(errors.values()),errors=errors.most_common(5))

