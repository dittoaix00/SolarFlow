"""Build sample figures locally, without reading any browser or project databases."""
from pathlib import Path
import sys,json,math
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import land, power, routing, weather_import
site=dict(lat=14,lon=101,tz=7,tilt=10,azimuth=180,ratio=1.25,setback=8,road=6,gap=1.2,wp=600,price=2.5,cost=22,discount=7,rows=2,cols=10,tracker=False,orientation='portrait',exclusions=[],skyMask=True)
met=weather_import.pvgis((root/'checks/PVGIS-demo-14-101.json').read_bytes(),site)
out=[]
for pitch in [6,7,8]:
    p=dict(site,pitch=pitch)
    g=land.layout(p)
    s=routing.route(p,g,power.simulate(dict(p,**met),g))
    assert s['feasible'] and len(s['hourly'])==8760 and math.isclose(sum(s['monthly']),s['kwh'])
    s={k:s[k] for k in ('kw','ac','kwh','monthly','irr','payback','capex','npv','lcoe','electrical')}
    print(pitch,len(g['racks']),s['kw'],s['kwh'],s['capex'],s['irr'])
    out.append(dict(p=p,g=g,s=s))
(root/'demo/data.json').write_text(json.dumps(out,ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf8')
