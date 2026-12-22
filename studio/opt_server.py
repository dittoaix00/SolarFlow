"""Loopback-only optimizer. Uploads and simulation caches live in this process."""
import calendar
import json
from collections import OrderedDict
from functools import lru_cache
from pathlib import Path
from threading import Lock
from uuid import uuid4

import numpy as np
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from starlette.concurrency import run_in_threadpool
import intake, opt_fin, opt_search, opt_sun, weather_import

ROOT = Path(__file__).resolve().parent
app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
uploads = OrderedDict()
lock = Lock()


def native(obj):
    if isinstance(obj, np.generic):
        return obj.item()
    if isinstance(obj, np.ndarray):
        return obj.tolist()
    raise TypeError(type(obj).__name__)


def dumps(data):
    return json.dumps(data, default=native, allow_nan=False, ensure_ascii=False, separators=(',', ':'))


def fail(message, status=400):
    return JSONResponse({'error': str(message)[:400]}, status_code=status)


@app.exception_handler(RequestValidationError)
async def invalid(req, exc):
    return fail('ตรวจข้อมูลและพารามิเตอร์ที่ส่งมา')


@app.middleware('http')
async def local_only(req: Request, next_handler):
    if req.url.hostname not in ('127.0.0.1', 'localhost', 'testserver'):
        return fail('เปิดจากเครื่องนี้เท่านั้น', 403)
    if req.method == 'POST':
        if req.headers.get('origin') not in (None, str(req.base_url).rstrip('/')):
            return fail('กรุณาเปิดจาก SolarFlow Optimizer', 403)
        size = req.headers.get('content-length', '')
        if not size.isdigit() or int(size) > 32*1024**2:
            return fail('จำกัดขนาดข้อมูล 32 MB', 413)
    try:
        response = await next_handler(req)
        response.headers['Cache-Control'] = 'no-store'
        return response
    except (ValueError, KeyError, TypeError, IndexError, ArithmeticError, AttributeError) as exc:
        return fail(exc)
    except Exception:
        return fail('คำนวณไม่สำเร็จ กรุณาตรวจข้อมูล', 500)


@app.get('/')
def home():
    return FileResponse(ROOT/'demo/optimizer.html')


@app.get('/original')
def original():
    return FileResponse(ROOT.parent/'SolarFlow-Demo.html')


@app.get('/config')
def config():
    return dict(defaults=opt_search.DEFAULT, fields=opt_fin.FIELDS, kinds=opt_search.KINDS)


def pvgis(raw, p):
    met = weather_import.pvgis(raw, p)
    return opt_sun.prepare(met['weather']), dict(met['weatherMeta'], year=2025, interval=60)


@lru_cache(1)
def demo():
    return pvgis((ROOT/'checks/PVGIS-demo-14-101.json').read_bytes(), opt_search.DEFAULT)


@lru_cache(8)
def site_for(token, params):
    if token == 'demo':
        weather, meta = demo()
    else:
        with lock:
            if token not in uploads:
                raise ValueError('ข้อมูลอากาศหมดอายุ กรุณานำเข้าใหม่')
            weather, meta = uploads[token]
    return opt_search.Site(weather, json.loads(params)), meta


def parse(data):
    p = {**opt_search.DEFAULT, **data['p']}
    params = {k:p.pop(k) for k in ('polygon','exclusions','origin','terrain') if p.get(k) is not None}
    if 'origin' in params:
        intake.projection(params['origin'])
    key = json.dumps(params, sort_keys=True, allow_nan=False)
    site, meta = site_for(p.pop('weatherId', None) or 'demo', key)
    weather_import.validate_site(meta, p)
    p.update(year=meta['year'], interval=meta['interval'])
    return p, site, meta


@app.post('/detail')
def detail(data: dict):
    p, site, meta = parse(data)
    result = opt_search.evaluate(p, site, True)
    result.update(meta=meta, baseline=[])
    for pitch in (6, 7, 8):
        try:
            b = dict(p, pitch=pitch, rows=2, cols=10, kind='south', tilt=10, azimuth=180)
            result['baseline'].append(opt_search.evaluate(b, site))
        except ValueError:
            continue
    return Response(dumps(result), media_type='application/json')


@app.post('/search')
def search(data: dict):
    p, site, meta = parse(data)
    def stream():
        try:
            for event in opt_search.search(p, data['q'], site):
                yield dumps(event)+'\n'
        except Exception as exc:
            yield dumps(dict(error=str(exc)[:400]))+'\n'
    return StreamingResponse(stream(), media_type='application/x-ndjson')


@app.post('/land')
async def land(req: Request, name: str):
    parcels = await run_in_threadpool(intake.read_land, name, await req.body())
    if not parcels:
        raise ValueError('ไม่พบขอบแปลงปิดในไฟล์')
    return parcels[0]


@app.post('/terrain')
async def terrain(req: Request, name: str):
    if Path(name).suffix.lower() != '.csv':
        raise ValueError('เลือก CSV คอลัมน์ x,y,z')
    return dict(terrain=await run_in_threadpool(intake.terrain, name, await req.body(), {}))


def store_weather(raw, p):
    data = json.loads(raw, object_pairs_hook=weather_import._no_duplicate)
    if 'weather' not in data:
        weather, meta = pvgis(data, p)
    else:
        year = data['year']
        source = data['source']
        if type(year) is not int or not 1900 <= year <= 2100:
            raise ValueError('ระบุปี ค.ศ. ของข้อมูล')
        if not isinstance(source, str) or not source.strip() or len(source)>180:
            raise ValueError('ระบุแหล่งที่มาข้อมูลอากาศ')
        weather = opt_sun.prepare(data['weather'])
        minutes = (365+calendar.isleap(year))*1440
        if minutes % len(weather) or minutes//len(weather) not in (5,10,15,60):
            raise ValueError('จำนวนข้อมูลอากาศไม่ตรงกับปีที่ระบุ')
        if not np.any(weather[:,0]>0):
            raise ValueError('GHI เป็นศูนย์ทั้งปี')
        meta = dict(source='User-defined · '+source, sourceYears=[year], year=year,
                    lat=data['lat'], lon=data['lon'], tz=data.get('tz',7),
                    interval=minutes//len(weather), siteLat=p['lat'], siteLon=p['lon'],
                    notes=['ข้อมูลผู้ใช้เรียงจากต้นปีตามเวลาท้องถิ่น สมมติค่ากึ่งช่วง ยังไม่ตรวจสอบแหล่งที่มา'])
        meta['distanceM'] = weather_import.validate_site(meta, p)
    token = uuid4().hex
    with lock:
        uploads[token] = weather, meta
        if len(uploads)>8:
            uploads.popitem(last=False)
            site_for.cache_clear()
            opt_search.cached.cache_clear()
    return dict(weatherId=token, year=meta['year'], interval=meta['interval'])


@app.post('/weather')
async def weather(req: Request, lat: float, lon: float, name: str, tz: float=7):
    return await run_in_threadpool(store_weather, await req.body(), dict(lat=lat,lon=lon,tz=tz))


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(app, host='127.0.0.1', port=8768, proxy_headers=False, access_log=False)
