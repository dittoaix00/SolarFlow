"""Offline PVGIS TMY JSON. No network calls or disk writes.

JRC documentation (hourly UTC timestamps, irradiation time correction):
https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/pvgis-5-tools/pvgis-typical-meteorological-year-tmy-generator_en
"""
from datetime import datetime, timedelta
import json
import math
import re

import numpy as np
from pyproj import Geod
import power

# Max radial difference for a coordinate pair rounded to three decimal degrees
# is about 79 m at the equator. 100 m is an application policy, not a GIS datum.
MATCH_METRES = 100
FILE_KEYS = ('G(h)', 'Gb(n)', 'Gd(h)', 'T2m', 'WS10m')
MODEL_KEYS = ('ghi', 'dni', 'dhi', 'temp_air', 'wind_speed')
TIME_KEYS = ('time(UTC)', 'time')
HOURS = 8760
CALENDAR = tuple((datetime(2025, 1, 1)+timedelta(hours=i)).strftime('%m%d:%H%M')
                 for i in range(HOURS))


def _number(value, label, low, high):
    if type(value) not in (int, float) or not low <= value <= high:
        raise ValueError(f'กรุณาตรวจ {label} ต้องเป็นตัวเลข {low} ถึง {high}')
    return float(value)


def _timezone(value):
    tz = _number(value,'เขตเวลามาตรฐาน UTC ของแปลง',-12,14)
    if not (tz*4).is_integer():
        raise ValueError('เขตเวลา UTC ต้องเป็นหน่วยละ 15 นาที')
    return tz


def validate_site(meta,p):
    """Reject changing site, standard time or terrain assumptions under a series."""
    if not isinstance(meta,dict) or not isinstance(p,dict):
        raise ValueError('ไม่พบข้อมูลตำแหน่งประกอบชุดอากาศ')
    lat=_number(p.get('lat'),'ละติจูดแปลง',-90,90)
    lon=_number(p.get('lon'),'ลองจิจูดแปลง',-180,180)
    tz=_timezone(p.get('tz'))
    if tz!=_timezone(meta.get('tz')):
        raise ValueError('เปลี่ยนเขตเวลาแล้ว กรุณานำเข้าไฟล์ PVGIS ใหม่')
    x=_number(meta.get('lon'),'ลองจิจูด PVGIS',-180,180)
    y=_number(meta.get('lat'),'ละติจูด PVGIS',-90,90)
    distance=Geod(ellps='WGS84').inv(lon,lat,x,y)[2]
    if distance>MATCH_METRES:
        raise ValueError(f'พิกัด PVGIS ห่างจากแปลง {distance:,.0f} ม. เกินเกณฑ์จับคู่ {MATCH_METRES} ม. ตรวจพิกัดหรือนำเข้าไฟล์ใหม่')
    if meta.get('siteLat',lat)!=lat or meta.get('siteLon',lon)!=lon:
        raise ValueError('พิกัดแปลงเปลี่ยนไป กรุณานำเข้าไฟล์ PVGIS ใหม่')
    if meta.get('useHorizon') is not False and p.get('horizon') is not None:
        raise ValueError('กรุณาล้างแนวขอบฟ้าหรือเลือกไฟล์ PVGIS ที่ปิด use_horizon เพื่อไม่คิดเงาซ้ำ')
    return float(distance)


def _resample(values,shift):
    """Periodic linear interpolation at local hourly midpoints, preserving sums."""
    k=math.floor(shift)
    w=shift-k
    first=np.roll(values,-k,axis=0)
    if w==0:
        return first
    return (1-w)*first+w*np.roll(values,-k-1,axis=0)


def _no_duplicate(pairs):
    data=dict(pairs)
    if len(data)!=len(pairs):
        raise ValueError('ชื่อฟิลด์ซ้ำในไฟล์ PVGIS')
    return data


def pvgis(raw,p):
    """Return model-ready weather and binding metadata. Input times always UTC."""
    if not isinstance(p,dict):
        raise ValueError('กรุณาระบุพิกัดและเขตเวลาของแปลง')
    if isinstance(raw,(str,bytes,bytearray)):
        if len(raw)>32*1024*1024:
            raise ValueError('ขนาดไฟล์เกิน 32 MB')
        try:
            raw=json.loads(raw,object_pairs_hook=_no_duplicate)
        except (json.JSONDecodeError,UnicodeDecodeError,RecursionError) as exc:
            raise ValueError('เปิดไฟล์ไม่ได้ กรุณาเลือก PVGIS TMY JSON') from exc
    try:
        inputs=raw['inputs']
        loc=inputs['location']
        met=inputs.get('meteo_data',{})
        outputs=raw['outputs']
        hourly=outputs['tmy_hourly']
    except (TypeError,KeyError,AttributeError) as exc:
        raise ValueError('ไม่พบ inputs.location หรือ outputs.tmy_hourly ใน PVGIS TMY JSON') from exc
    if not isinstance(loc,dict) or not isinstance(met,dict):
        raise ValueError('รูปแบบข้อมูลตำแหน่ง PVGIS ไม่ถูกต้อง')
    if not isinstance(hourly,list) or len(hourly)!=HOURS:
        raise ValueError('ต้องมี 8,760 ชั่วโมง UTC โดยไม่รวม 29 กุมภาพันธ์')
    tz=_timezone(p.get('tz'))
    db=met.get('radiation_db','')
    if not isinstance(db,str) or len(db)>100:
        raise ValueError('ชื่อฐานข้อมูลรังสีไม่ถูกต้อง')
    horizon=met.get('use_horizon')
    if horizon is not None and type(horizon) is not bool:
        raise ValueError('use_horizon ในไฟล์ต้องเป็น true หรือ false')
    meta=dict(source='PVGIS TMY',lat=_number(loc.get('latitude'),'ละติจูด PVGIS',-90,90),
              lon=_number(loc.get('longitude'),'ลองจิจูด PVGIS',-180,180),
              siteLat=p.get('lat'),siteLon=p.get('lon'),tz=tz,radiationDb=db,
              useHorizon=horizon,windHeightM=2.0,windExponent=1/7)
    meta['distanceM']=validate_site(meta,p)
    notes=meta['notes']=[]
    offsets=[_number(src[k],'irradiance_time_offset',-1,1)
             for src in (loc,met,inputs,outputs)
             for k in ('irradiance_time_offset','irradiance_time_offset_h') if k in src]
    if len(set(offsets))>1:
        raise ValueError('เวลาเหลื่อมรังสี PVGIS ในไฟล์ขัดแย้งกัน')
    if not offsets:
        if db.upper() not in ('ERA5','PVGIS-ERA5'):
            raise ValueError('ไม่มี irradiance_time_offset ให้ส่งออกไฟล์ TMY JSON ใหม่ที่มีเวลาเหลื่อมรังสี')
        offsets=[.5]
        notes.append('ไฟล์ไม่มีเวลาเหลื่อม ใช้ค่า ERA5 +0.5 ชั่วโมงตามคู่มือ PVGIS')
    offset=meta['irradianceOffsetH']=offsets[0]
    years={}
    values=np.empty((HOURS,5),dtype=float)
    for i,row in enumerate(hourly):
        if not isinstance(row,dict):
            raise ValueError(f'ข้อมูลแถว {i+1} ต้องเป็นรายการอากาศรายชั่วโมง')
        times=[row[k] for k in TIME_KEYS if k in row]
        timestamp=times[0] if times else None
        if (not isinstance(timestamp,str) or not re.fullmatch('[0-9]{8}:[0-9]{4}',timestamp)
                or timestamp[4:]!=CALENDAR[i] or any(t!=timestamp for t in times)):
            raise ValueError(f'เวลา UTC แถว {i+1} ผิดลำดับ ควรเป็น YYYY{CALENDAR[i]}')
        year,month=int(timestamp[:4]),int(timestamp[4:6])
        if not 1900<=year<=2100 or years.setdefault(month,year)!=year:
            raise ValueError(f'ปีอ้างอิงในเดือน {month} ไม่ถูกต้องหรือไม่ตรงกัน')
        for j,key in enumerate(FILE_KEYS):
            value=row.get(key)
            if type(value) not in (float,int) or not -1e6<=value<=1e6:
                raise ValueError(f'กรุณาตรวจ {key} แถว {i+1} ในไฟล์ PVGIS')
            values[i,j]=value
    if 'months_selected' in outputs:
        months=outputs['months_selected']
        if (not isinstance(months,list) or len(months)!=12 or
                any(not isinstance(m,dict) or m.get('month')!=n or m.get('year')!=years[n]
                    for n,m in enumerate(months,1))):
            raise ValueError('ปีใน months_selected ไม่ตรงกับเวลารายชั่วโมง')
    meta['sourceYears']=list(years.values())
    power.prepare_weather(values)  # Catch missing/out-of-range readings before blending.
    if not np.any(values[:,0]>0):
        raise ValueError('รังสี G(h) เป็นศูนย์ทั้งปี กรุณาตรวจแหล่งข้อมูล')
    # Native irradiance at h+offset UTC; other weather columns at nominal h UTC.
    aligned=np.empty_like(values)
    aligned[:,:3]=_resample(values[:,:3],.5-tz-offset)
    aligned[:,3:]=_resample(values[:,3:],.5-tz)
    aligned[:,4]*=(meta['windHeightM']/10)**meta['windExponent']
    result=power.prepare_weather(aligned)
    notes.extend([f"พิกัดในไฟล์ห่างจากจุดอ้างอิงแปลง {meta['distanceM']:,.1f} ม.",
                  f'ประมาณเชิงเส้นที่กึ่งชั่วโมง UTC{tz:+g} วนปลายปีกลับต้นปี เวลาเหลื่อมรังสี {offset:+g} ชม.',
                  'อุณหภูมิและลมยึดเวลาที่ระบุ สมมติแผงสูง 2 ม. ปรับลมจาก 10 ม. ด้วยเลขชี้กำลัง 1/7',
                  'ข้อมูลปีอุตุนิยมวิทยาตัวแทน ไม่ใช่ค่าตรวจวัดที่แปลง'])
    if horizon is not False:
        notes.append('PVGIS รวมผลแนวขอบฟ้าแล้ว' if horizon else 'ไฟล์ไม่ระบุว่าได้รวมผลแนวขอบฟ้าหรือไม่')
    return dict(weather=[dict(zip(MODEL_KEYS,row)) for row in result.tolist()],weatherMeta=meta)

