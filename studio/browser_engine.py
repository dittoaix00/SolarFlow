import calendar,json,uuid,threading
from collections import OrderedDict
from functools import lru_cache
import numpy as np
import shapely as sh
if not hasattr(sh,'orient_polygons'):
    from shapely.ops import orient
    sh.orient_polygons=orient
import intake,opt_fin,opt_search,opt_sun,weather_import
from uuid import uuid4
uploads=OrderedDict()
lock=threading.Lock()
exec(open('shared.py').read())

@lru_cache(5)
def site_for(token,params):
    if token=='demo':
        w,meta=pvgis(open('sample.json','rb').read(),opt_search.DEFAULT)
    else:
        if token not in uploads: raise ValueError('กรุณานำเข้าข้อมูลอากาศอีกครั้ง')
        w,meta=uploads[token]
    return opt_search.Site(w,json.loads(params)),meta

def parse(p):
    p={**opt_search.DEFAULT,**p}
    params={k:p.pop(k) for k in ('polygon','exclusions','origin','terrain') if p.get(k) is not None}
    token=p.pop('weatherId',None) or 'demo'
    site,meta=site_for(token,dumps(params))
    if token=='demo' and p.get('proxyWeather') and (p['lat'],p['lon'])!=(14,101):
        meta=dict(meta,source='อากาศตัวอย่างต่างพิกัด · ใช้สาธิตเท่านั้น')
    else: weather_import.validate_site(meta,p)
    p.update(year=meta['year'],interval=meta['interval'])
    return p,site,meta

def run(path,payload,raw):
    body=json.loads(payload)
    if path=='/config':
        return dumps(dict(defaults=opt_search.DEFAULT,fields=opt_fin.FIELDS,kinds=opt_search.KINDS))
    if path=='/reprice':
        # The demo grid has fixed hardware, a 365-day TMY and no budget cap.
        p=body['p']
        items=body['items']
        for x in items:
            x.update(dc=x['panels']*p['wp']/1000,motor=x['motors']*p['motorWh']*365/1000,aux=8760*p['auxKw'])
            x.update(opt_fin.finance(dict(p,kind=x['kind']),x))
            x.update(density=x['annual']/body['rai'],eff=x['annual']*1e6/x['capex'])
        winners,base=opt_search.rank(items,body['weights'],p)
        return dumps(dict(items=items,winners=winners,base=base))
    if path=='/land':
        parcels=intake.read_land(body['name'],raw)
        if len(parcels)!=1: raise ValueError('กรุณาแยกไฟล์ให้เหลือแปลงเดียว')
        return dumps(parcels[0])
    if path=='/terrain': return dumps(dict(terrain=intake.terrain(body['name'],raw,{})))
    if path=='/weather':return dumps(store_weather(raw,dict(lat=float(body['lat']),lon=float(body['lon']),tz=7)))
    p,site,meta=parse(body['p'])
    if path=='/search':
        return opt_search.search(p,body['q'],site)
    result=opt_search.evaluate(p,site,True)
    result.update(meta=meta,baseline=[])
    for pitch in (6,7,8):
        try: result['baseline'].append(opt_search.evaluate(dict(p,pitch=pitch,rows=2,cols=10,kind='south',tilt=10,azimuth=180),site))
        except ValueError: pass
    return dumps(result)

