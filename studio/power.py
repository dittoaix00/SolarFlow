"""Deterministic feasibility study. All default rates, equipment, weather and
design temperatures are hypothetical. No external calls. Local time, THB, kW,
kWh, metres, degrees and percentages. Fast mode computes identical metrics.
"""
from datetime import timezone, timedelta
from functools import lru_cache
from math import ceil, sqrt, isfinite

import numpy as np
import pandas as pd
import pvlib as pv
from scipy.optimize import brentq


def _num(p, key, default, lower=0, upper=1e10):
    try:
        value = float(p.get(key, default))
        if isfinite(value) and lower <= value <= upper:
            return value
    except (TypeError, ValueError):
        pass
    raise ValueError(f"{key} ต้องอยู่ในช่วง {lower} ถึง {upper}")


def prepare_weather(rows):
    """8760 local standard hours starting Jan 1, represented by midpoints.
    Columns GHI, DNI, DHI (W/m²), dry bulb (°C), wind at module height (m/s).
    """
    keys = ('ghi', 'dni', 'dhi', 'temp_air', 'wind_speed')
    if not isinstance(rows, (list, np.ndarray)) or len(rows) != 8760:
        raise ValueError("ข้อมูลอากาศต้องครบ 8,760 ชั่วโมง เรียงตั้งแต่ต้นปีที่ไม่มี 29 ก.พ.")
    try:
        data = (np.asarray(rows, dtype=float) if isinstance(rows, np.ndarray)
                else np.array([[r[k] for k in keys] for r in rows], dtype=float))
    except (TypeError, KeyError, ValueError) as err:
        raise ValueError("ข้อมูลอากาศต้องมีตัวเลข " + ", ".join(keys)) from err
    if data.shape != (8760, 5):
        raise ValueError("จำนวนคอลัมน์อากาศไม่ถูกต้อง")
    good = (np.isfinite(data) & (data >= [0,0,0,-90,0]) &
            (data <= [1800,1600,1800,70,120])).all(axis=1)
    if not good.all():
        raise ValueError(f"ตรวจค่าอากาศชั่วโมงที่ {np.flatnonzero(~good)[0]+1}")
    return data


@lru_cache(maxsize=8)
def _site(lat, lon, tz):
    times = pd.date_range("2025-01-01 00:30", periods=8760, freq="h",
                          tz=timezone(timedelta(hours=tz)))
    pos = pv.solarposition.get_solarposition(times, lat, lon, altitude=0)
    z, az = pos.apparent_zenith.to_numpy(), pos.azimuth.to_numpy()
    up = np.maximum(0, np.cos(np.radians(z)))
    month = times.month.to_numpy() - 1
    day = times.day_of_year.to_numpy()
    # Synthetic tropical profile, not station or satellite measurements.
    sky = np.array([.81,.81,.80,.77,.68,.66,.65,.63,.63,.72,.80,.82])[month]
    sky = sky + .10*np.sin(day*1.71) + .06*np.cos(day*.43)
    ghi = 1000*up**1.15*sky
    dhi = ghi*(.9-.8*sky)
    dni = (ghi-dhi)/np.maximum(.001, up)
    temp = np.array([27,29,31,33,32,31,30,30,29,29,28,26])[month] + 6*(up-.55)
    demo = np.column_stack((ghi, dni, dhi, temp, np.full(8760, 2.)))
    return times.strftime("%Y-%m-%dT%H:%M%z").tolist(), month, z, az, up, demo


# (default, minimum, maximum). Supplied ratings are constraints, not a
# certification. Coefficients are signed %/°C relative to 25 °C.
EQUIPMENT = {
    "dcMaxV": (1500,1,3000), "moduleMaxV": (1500,1,3000),
    "mpptMinV": (500,1,3000), "mpptMaxV": (1300,1,3000),
    "mpptMaxCurrent": (40,.1,5000), "mpptsPerInverter": (12,1,128),
    "stringsPerMppt": (2,1,128), "inverterKw": (0,0,10000),
    "transformerKva": (2500,1,1e6), "powerFactor": (.95,.1,1),
    "dcCableMm2": (6,.1,5000), "acCableMm2": (120,.1,5000),
    "acVoltage": (800,1,1e5), "vocCoeff": (-.25,-1,0),
    "vmpCoeff": (-.30,-1,0), "powerCoeff": (-.35,-1,0),
    "inverterEfficiency": (97,1,100), "gridCapacityKw": (0,0,1e9)
}


def _spec(p):
    overrides = p.get("equipment", {})
    if not isinstance(overrides,dict) or not overrides.keys() <= EQUIPMENT.keys():
        raise ValueError("ตรวจรูปแบบหรือชื่อพิกัดใน equipment")
    spec = {}
    for key,(default,low,high) in EQUIPMENT.items():
        value = overrides.get(key,default)
        if type(value) not in (int,float) or not low <= value <= high:
            raise ValueError(f"equipment.{key} ต้องเป็นตัวเลขในช่วง {low} ถึง {high}")
        if key in ("mpptsPerInverter","stringsPerMppt"):
            if int(value)!=value:
                raise ValueError(f"equipment.{key} ต้องเป็นจำนวนเต็ม")
            value=int(value)
        spec[key]=value
    if not spec["mpptMinV"] < spec["mpptMaxV"] <= spec["dcMaxV"]:
        raise ValueError("ต้องกำหนด mpptMinV < mpptMaxV ≤ dcMaxV")
    return spec


def _electrical(p, g, panels, wp, ratio, fast, warnings):
    spec = _spec(p)
    mppts = spec["mpptsPerInverter"]
    nameplate = spec["inverterKw"]
    unit_limit = nameplate or 250
    factor = spec["powerFactor"]
    voltage = spec["acVoltage"]
    grid = spec["gridCapacityKw"]
    limit = _num(p,"exportLimit",0,0,1e9)
    effective_limit = min(grid,limit) if grid and limit else grid or limit
    # Uniform string lengths avoid mixing operating voltages on one MPPT.
    voc = _num(p, "voc", 52, 1, 150)
    vmp = _num(p, "vmp", 44, 1, 150)
    cold = _num(p, "coldCell", 0, -80, 25)
    hot = _num(p, "hotCell", 75, 25, 120)
    voc_cold = voc*(1+spec["vocCoeff"]/100*(cold-25))
    voc_hot = voc*(1+spec["vocCoeff"]/100*(hot-25))
    vmp_hot = vmp*(1+spec["vmpCoeff"]/100*(hot-25))
    vmp_cold = vmp*(1+spec["vmpCoeff"]/100*(cold-25))
    lower = ceil(spec["mpptMinV"]/vmp_hot)
    upper = int(min(min(spec["moduleMaxV"],spec["dcMaxV"])/voc_cold,
                    spec["mpptMaxV"]/vmp_cold))
    imp = wp/vmp * (1+_num(p,"bifacialGain",0,0,50)/100)
    parallel = min(spec["stringsPerMppt"], int(spec["mpptMaxCurrent"]/imp))
    possible = (vmp_cold < voc_cold and vmp_hot < voc_hot and lower <= upper
                and parallel > 0 and panels >= lower)
    # One string cannot be split across units. Restrict the search to lengths
    # supportable by one unit at the requested design DC:AC, even at 1 string/unit.
    max_by_unit = int((unit_limit*ratio*1000)/wp+1e-10)
    if possible and max_by_unit < lower:
        warnings.append("กำลังอินเวอร์เตอร์ต่อเครื่องต่ำเกินไปสำหรับหนึ่งสตริงที่อัตราส่วน DC/AC เป้าหมาย")
        possible = False
    size = min(range(lower,min(upper,panels,max_by_unit)+1),
               key=lambda n:(panels%n,-n)) if possible else 0
    strings = panels//size if size else 0
    spares = panels - strings*size
    kw = strings*size*wp/1000
    target = kw/ratio
    count = min(strings,max(ceil(target/unit_limit-1e-10),
                            ceil(strings/(mppts*max(1,parallel)))))
    rating = (nameplate or target/count) if count else 0
    ac = count*rating if nameplate else target
    actual = kw/ac if ac else None
    if not possible:
        warnings.append("จัดสตริงไม่ได้ ตรวจจำนวนแผง ช่วงแรงดัน กระแส และพิกัดอินเวอร์เตอร์")
    elif spares:
        warnings.append(f"เหลือแผงสำรอง {spares} แผง รวมต้นทุนแล้วแต่ไม่นับในกำลัง DC")
    if not nameplate:
        warnings.append("ไม่ได้ระบุพิกัดต่อเครื่อง จึงจำลองกำลัง AC ตาม DC/AC โดยจำกัดไม่เกิน 250 kW ต่อเครื่อง")
    elif actual is not None and abs(actual-ratio)>1e-6:
        warnings.append(f"ปัดจำนวนอินเวอร์เตอร์ตามพิกัดและช่อง MPPT ได้ DC/AC จริง {actual:.3f} จากเป้าหมาย {ratio:.3f}")
    if actual is not None and not .8<=actual<=2:
        warnings.append("อัตราส่วน DC/AC อยู่นอกช่วงตรวจเบื้องต้น 0.8–2 โปรดตรวจการใช้งานและข้อกำหนดผู้ผลิต")
    if spec["inverterEfficiency"]<80 or factor<.8:
        warnings.append("ประสิทธิภาพอินเวอร์เตอร์หรือตัวประกอบกำลังต่ำกว่า 80% ตรวจหน่วยและข้อมูลผู้ผลิต")
    if grid and (not limit or grid<limit):
        warnings.append(f"จำกัดการส่งไฟเข้าระบบตามความจุจุดเชื่อมต่อ {grid:g} kW โดยแยกจากกำลังติดตั้ง AC")

    assignments, routes = [], []
    dc_m = ac_m = dc_drop = ac_drop = 0.
    if strings:
        # One representative origin per string. Group consecutive strings
        # geographically by polar angle about transformer, balanced by count.
        if len(g.get("racks", [])):
            centers = np.asarray(g["racks"], dtype=float)[:, :4, :2].mean(axis=1)
        else:
            centers = np.asarray(g["tables"], dtype=float)[:, :2] + np.array(
                [g.get("width",0),g.get("depth",0)])/2
        if len(g.get("pad", []) or []):
            hub = np.asarray(g["pad"], dtype=float)[:4,:2].mean(axis=0)
        else:
            hub = centers.mean(axis=0)
            warnings.append("ยังไม่มีลานไฟฟ้า ใช้จุดเฉลี่ยแผงแทนตำแหน่งหม้อแปลง")
        dx, dy = (centers-hub).T
        order = np.argsort(np.arctan2(dy,dx), kind="stable")
        origins = centers[order[((np.arange(strings)+.5)*size*len(order)/panels).astype(int)]]
        starts = np.arange(count)*strings//count
        sizes = np.diff(np.r_[starts, strings])
        inv = np.add.reduceat(origins, starts, axis=0)/sizes[:,None]
        destinations = np.repeat(inv, sizes, axis=0)
        # Straight routes plus 20% slack and terminations. DC pair, AC
        # 3-core run. Simplified resistive drop at rated loads, not ampacity.
        d = 1.2*np.linalg.norm(origins-destinations,axis=1)+5
        a = 1.2*np.linalg.norm(inv-hub,axis=1)+5
        dc_m, ac_m = 2*float(d.sum()), float(a.sum())
        dc_drop = float(100*2*.022*d.max()*imp/spec["dcCableMm2"]/(size*vmp_hot))
        ac_drop = float(100*sqrt(3)*.022*a.max()*(rating*1000/(sqrt(3)*voltage*factor))
                        /spec["acCableMm2"]/voltage)
        if dc_drop>2 or ac_drop>2:
            warnings.append("แรงดันตกโดยประมาณเกินเป้าสมมติ 2% ตรวจเส้นทางและขนาดสาย")
        if not fast:
            for i,n in enumerate(sizes,1):
                for j in range(0,int(n),parallel):
                    assignments.append(dict(inverter=i,mppt=j//parallel+1,
                                            strings=min(parallel,int(n)-j)))
            for kind,src,dst,length in [("DC",origins,destinations,d),
                                        ("AC",inv,[hub]*count,a)]:
                routes.extend(dict(start=x.tolist(),end=y.tolist(),type=kind,length=float(l))
                              for x,y,l in zip(src,dst,length))
    return dict(panels=panels, strings=strings, stringSize=size, spares=spares,
                inverters=count, inverterKw=rating, mppts=mppts*count,
                transformers=ceil(ac/factor/spec["transformerKva"]), transformerKva=spec["transformerKva"],
                dcCableM=dc_m, acCableM=ac_m, dcDropPct=dc_drop, acDropPct=ac_drop,
                coldVoc=size*voc_cold, hotVmp=size*vmp_hot, coldVmp=size*vmp_cold,
                valid=possible, assignments=assignments, routes=routes,
                mpptMaxCurrent=spec["mpptMaxCurrent"], stringCurrent=imp, parallel=parallel,
                dcCableMm2=spec["dcCableMm2"], acCableMm2=spec["acCableMm2"],
                acVoltage=voltage, powerFactor=factor, spec=spec, acKw=ac,
                requestedRatio=ratio, actualRatio=actual, moduleCurrent=wp/vmp,
                gridCapacityKw=grid, effectiveExportLimitKw=effective_limit,
                minStringSize=lower, maxStringSize=upper)


def _clip_by_unit(converted,e):
    """With fixed units one saturated inverter cannot use a neighbour's spare AC.
    Equal string power is assumed. Balancing produces at most two string counts.
    Keep flexible sizing on the historical aggregate-clipping assumption.
    """
    count = e["inverters"]
    if not count or not e["spec"]["inverterKw"]:
        return np.minimum(e["acKw"],converted)
    q,r = divmod(e["strings"],count)
    per_string = converted/e["strings"]
    rating = e["inverterKw"]
    limited = ((count-r)*np.minimum(rating,per_string*q)
               +r*np.minimum(rating,per_string*(q+1)))
    return np.minimum(converted,limited)


def _dispatch(p, solar, degradation, warnings):
    """One-hour intervals at AC point of delivery. Charge only surplus beyond
    the export limit, then discharge into the first available headroom. This
    maximizes recovered energy under a constant tariff without grid imports.
    AC energy degrades before dispatch. No standby, augmentation or cycle cost.
    """
    capacity = _num(p,"batteryKwh",0,0,1e8)
    power = _num(p,"batteryKw",0,0,1e8)
    eta = sqrt(_num(p,"efficiency",90,1,100)/100)
    limit = _num(p,"exportLimit",0,0,1e9)
    fade = _num(p,"batteryDegradation",2,0,100)/100
    cost = capacity*_num(p,"storageCost",10000,0,1e7)
    if bool(capacity)!=bool(power):
        raise ValueError("กำหนดทั้งพลังงานแบตเตอรี่ (kWh) และกำลังชาร์จ/จ่าย (kW) หรือปิดทั้งคู่")
    caps = [capacity*(1-fade)**y for y in range(25)]
    charge, discharge, soc = np.zeros((3,8760))
    factors = [(1-degradation)**y for y in range(25)]
    if capacity:
        warnings.append("แบตเตอรี่ AC เริ่มว่าง ชาร์จเฉพาะส่วนเกินเพดานส่งออก จ่ายทันทีเมื่อมีช่องว่าง เสื่อมรายปี ไม่มีเปลี่ยนแบตเตอรี่หรือค่าไฟสแตนด์บาย")
    if not limit or limit>=solar.max():
        if capacity:
            warnings.append("ไม่เกิดไฟเกินเพดานส่งออก แบตเตอรี่จึงไม่ทำงานแต่รวมต้นทุนแล้ว")
        years = [float(solar.sum())*f for f in factors]
        delivery = solar
    else:
        # Repeat the weather year. Consecutive charge-only or discharge-only
        # hours can be summed before clipping SOC without changing annual
        # totals. Keep year 1 ungrouped to expose all hourly transitions.
        production = np.multiply.outer(factors,solar)
        years = np.minimum(production,limit).sum(axis=1).tolist()
        delivery = np.minimum(solar,limit)
        if capacity:
            diff = np.clip(production-limit,-power,power)
            delta = np.where(diff>0,diff*eta,diff/eta).ravel()
            switches = np.signbit(delta[1:])!=np.signbit(delta[:-1])
            switches[:8759] = True
            switches[8759::8760] = True
            indices = np.r_[0,1+np.flatnonzero(switches)]
            runs = np.add.reduceat(delta,indices).tolist()
            bounds = np.searchsorted(indices,np.arange(26)*8760).tolist()
            state = 0.
            for y,cap in enumerate(caps):
                # Carry stored energy forward. Capacity loss cannot generate
                # revenue when the new year's usable capacity is smaller.
                state = min(state,cap)
                served = 0.
                for i in range(bounds[y],bounds[y+1]):
                    change = runs[i]
                    if change>=0:
                        new = min(cap,state+change)
                        if y==0:
                            charge[i] = (new-state)/eta
                    else:
                        new = max(0.,state+change)
                        delivered = (state-new)*eta
                        served += delivered
                        if y==0:
                            discharge[i] = delivered
                    if y==0:
                        soc[i] = new
                    state = new
                years[y] += served
            delivery += discharge
    years[0] = float(delivery.sum())
    charged, discharged = float(charge.sum()), float(discharge.sum())
    stored = float(soc[-1])
    curtailed = max(0.,float(np.maximum(solar-limit,0).sum())-charged) if limit else 0.
    storage = dict(capacityKwh=capacity,powerKw=power,capex=cost,chargedKwh=charged,
                   dischargedKwh=discharged,endingKwh=stored,
                   lossKwh=max(0.,charged-discharged-stored),curtailedKwh=curtailed,
                   limitKw=limit)
    return storage, delivery, soc, charge, discharge, years, caps


def _finance(capex, yields, price, discount, om, replacement, storage_cost, caps):
    costs, energy, balance, payback = capex, 0., -capex, None
    flows, annual = [-capex], []
    opex = capex*om
    for year in range(1,26):
        units = yields[year-1]
        factor = (1+discount)**(-year)
        replace = (capex-storage_cost)*replacement if year==13 else 0.
        cash = units*price-opex-replace
        if balance < 0 <= balance+cash and payback is None:
            payback = year-1-balance/cash
        balance += cash
        flows.append(cash)
        costs += (opex+replace)*factor
        energy += units*factor
        annual.append(dict(year=year,kwh=units,revenue=units*price,opex=opex,
                           replacement=replace,cash=cash,discounted=cash*factor,
                           cumulative=balance,batteryKwh=caps[year-1]))
    # Only report an unambiguous IRR. Non-conventional cash flow may have
    # multiple roots. Test sign changes excluding zero years.
    irr = None
    signs = [v>0 for v in flows if v]
    if capex>0 and sum(a!=b for a,b in zip(signs,signs[1:]))==1:
        def residual(rate):
            pv_cash = 0.
            for cash in reversed(flows):
                pv_cash = pv_cash/(1+rate)+cash
            return pv_cash
        irr = 100*brentq(residual,-.999999,1+max(flows)/capex)
    elif capex>0 and any(signs):
        # The year-13 replacement can create a negative intermediate flow.
        # Retain a unique real positive discount factor if one exists.
        roots = np.polynomial.polynomial.polyroots(flows)
        valid = [r.real for r in roots if r.real>0 and abs(r.imag)<1e-9]
        if len(valid)==1:
            irr = float(100*(1/valid[0]-1))
    return dict(capex=capex,opex=opex,npv=energy*price-costs,irr=irr,
                lcoe=costs/energy if energy else None,payback=payback,
                flows=flows,annual=annual)


def simulate(p,g):
    """Energy, preliminary equipment and unlevered pre-tax cash flows.

    Rows are infinitely long, flat, evenly spaced. Beam overlap is linear.
    Horizon profile masks direct radiation only. Optional Passias masking
    affects isotropic sky diffuse only. No bypass-diode or edge effects.
    """
    fast = p.get("fast",False)
    warnings = []
    rows = _num(p,"rows",2,1,20)
    cols = _num(p,"cols",10,1,100)
    if not rows.is_integer() or not cols.is_integer():
        raise ValueError("จำนวนแถวและคอลัมน์ต้องเป็นจำนวนเต็ม")
    panels = int(rows*cols)*len(g["tables"])
    if panels>1000000:
        raise ValueError("จำนวนแผงเกินขอบเขตจำลอง 1,000,000 แผง")
    wp = _num(p,"wp",600,1,2000)
    ratio = _num(p,"ratio",1.25,.1,5)
    pitch = _num(p,"pitch",6,1,100)
    tilt = _num(p,"tilt",10,0,80)
    azimuth = _num(p,"azimuth",180,0,360)
    width = rows*(2.4 if p.get("orientation","portrait")=="portrait" else 1.134)
    tracker = p.get("tracker",False)
    if type(tracker) is not bool or p.get("orientation","portrait") not in ("portrait","landscape"):
        raise ValueError("ตรวจชนิดระบบติดตั้งและทิศทางวางแผง")
    if pitch+1e-9 < width*(1 if tracker else np.cos(np.radians(tilt))):
        raise ValueError("ระยะแถวน้อยกว่าขนาดโต๊ะในแนวราบ")
    electrical = _electrical(p,g,panels,wp,ratio,fast,warnings)
    kw = (panels-electrical["spares"])*wp/1000
    ac = electrical["acKw"]
    spec = electrical["spec"]
    times, month, z, az, up, demo = _site(_num(p,"lat",14,-90,90),
        _num(p,"lon",101,-180,180),_num(p,"tz",7,-12,14))
    synthetic = p.get("weather") is None
    if synthetic:
        warnings.append("อากาศสมมติแบบเขตร้อน ใช้ปีอ้างอิง 2025 ประเมินเบื้องต้นเท่านั้น")
    ghi,dni,dhi,temp,wind = (demo if synthetic else prepare_weather(p["weather"])).T
    if not synthetic and (ghi[up<=0].sum()>.02*ghi.sum() or
                          np.abs(ghi-dhi-up*dni).sum()>.1*ghi.sum()):
        warnings.append("รังสีไม่สอดคล้องกับตำแหน่งดวงอาทิตย์ ตรวจเขตเวลาและข้อมูล GHI/DNI/DHI")
    if tracker:
        angles = pv.tracking.singleaxis(z,az,axis_azimuth=azimuth-180,
                                        max_angle=60,backtrack=True,gcr=min(1,width/pitch))
        tilt = np.nan_to_num(angles["surface_tilt"])
        azimuth = np.nan_to_num(angles["surface_azimuth"])
        warnings.append("Tracker แกนราบ ±60° ใช้ backtracking โปรดปรับราคาและค่าบำรุงรักษาเฉพาะระบบ")
    poa = pv.irradiance.get_total_irradiance(tilt,azimuth,z,az,dni,ghi,dhi,
                                             albedo=.2,model="isotropic")
    plane = np.where(up>0,poa["poa_global"],0)
    # Interpolate through north. A far-field obstruction blocks the direct
    # beam first, preventing duplication in the inter-row shading calculation.
    horizon = p.get("horizon")
    terrain = np.zeros_like(plane)
    if horizon is not None and horizon!=[]:
        if (not isinstance(horizon,list) or len(horizon)!=36 or
            any(type(v) not in (float,int) or not 0<=v<=90 for v in horizon)):
            raise ValueError("ระบุมุมขอบฟ้า 36 ค่า ช่วง 0–90° ทุก 10° เริ่มทิศเหนือตามเข็มนาฬิกา")
        heights = np.interp(az,np.arange(0,361,10),horizon+[horizon[0]])
        terrain = np.where((up>0)&(90-z<=heights),poa["poa_direct"],0)
        warnings.append("ใช้มุมขอบฟ้าเดียวทั้งแปลง บังรังสีตรงเท่านั้น ยังไม่คิดผลต่อรังสีกระจาย")
    else:
        warnings.append("ไม่มีมุมขอบฟ้า ยังไม่คิดเงาจากภูมิประเทศและสิ่งกีดขวาง")
    blocked = np.where(up>0,np.maximum(poa["poa_direct"]-terrain-dni*up*pitch/width,0),0)
    sky_mask = p.get("skyMask",False)
    if type(sky_mask) is not bool:
        raise ValueError("skyMask ต้องเป็น true หรือ false")
    sky = np.zeros_like(plane)
    if sky_mask:
        # Use the slant length / pitch, not the projected panel footprint.
        # For trackers tilt is already the hourly absolute surface tilt.
        angle = pv.shading.masking_angle_passias(tilt,width/pitch)
        derate = pv.shading.sky_diffuse_passias(angle)
        sky = np.where(up>0,poa["poa_sky_diffuse"]*derate,0)
        warnings.append("คิดเงาแถวต่อแสงกระจายจากท้องฟ้าแบบ Passias แยกจากเงารังสีตรง ไม่ลดแสงสะท้อนจากพื้น")
    gain = _num(p,"bifacialGain",0,0,50)/100
    dirt = _num(p,"soiling",3,0,100)/100
    unshaded = np.maximum(0,plane-terrain-blocked-sky)
    incident = unshaded*(1+gain)
    effective = incident*(1-dirt)
    cell = pv.temperature.faiman(incident,temp,wind)
    if np.any(cell>_num(p,"hotCell",75)) or np.any(cell<_num(p,"coldCell",0,-80,25)):
        warnings.append("อุณหภูมิคำนวณนอกช่วงออกแบบสตริง ตรวจแรงดันใหม่")
    raw = np.maximum(0,pv.pvsystem.pvwatts_dc(effective,cell,kw,spec["powerCoeff"]/100))
    # Fixed allowances for mismatch, DC and AC cables. Resistive drop
    # in electrical is a cross-check at rated load, not an energy penalty.
    dc = raw*.98*.985
    converted = dc*(spec["inverterEfficiency"]/100)
    limited = _clip_by_unit(converted,electrical)
    degradation = _num(p,"degradation",.5,0,100)/100
    storage, exported, soc, charge, discharge, years, caps = _dispatch(
        {**p,"exportLimit":electrical["effectiveExportLimitKw"]},limited*.995*.99,degradation,warnings)
    kwh = years[0]
    losses = {key:float(value.sum()) for key,value in {
        "shading":blocked*kw/1000,
        "terrain":terrain*kw/1000,
        "skyMask":sky*kw/1000,
        "bifacial":-unshaded*gain*kw/1000,
        "soiling":incident*dirt*kw/1000,
        "temperature":effective*kw/1000-raw,
        "mismatch":raw*.02, "dcCable":raw*.98*.015,
        "inverter":dc-converted, "clipping":converted-limited,
        "acCable":limited*.005, "availability":limited*.995*.01
    }.items()}
    losses.update(battery=storage["lossKwh"],stored=storage["endingKwh"],
                  curtailment=storage["curtailedKwh"])
    if not kwh:
        warnings.append("ไม่มีพลังงานสุทธิ ตรวจข้อมูลอากาศ จำนวนแผง และการจัดสตริง")
    ratio_shade = float(100*blocked.sum()/plane.sum()) if plane.sum()>0 else 0.
    warnings.extend([
        "คิดเงาตรงระหว่างแถวยาวบนพื้นราบ ยังไม่จำลองบายพาสไดโอด",
        "สายแนวตรงบวกเผื่อ คิดความสูญเสียสายคงที่แยกจากแรงดันตก ยังไม่ตรวจพิกัดกระแส ลัดวงจร การป้องกัน และจุดเชื่อมต่อจริง",
        "กระแสเงินสดก่อนภาษี ไม่มีหนี้ เงินเฟ้อ หรือมูลค่าซาก ใช้ราคาและค่าใช้จ่ายคงที่",
    ])
    civil = g.get("civil") or {}
    civil_cost = _num(p,"civilCost",0)
    if fast and civil_cost and p.get("terrain") and civil.get("cut") is None:
        # Fast geometry may skip grading. Search pre-fills these volumes
        # once for a shared parcel. Independent calls must not lose costs.
        from land import layout
        civil = layout({**p,"fast":False})["civil"]
    earth = (civil.get("cut") or 0)+(civil.get("fill") or 0)
    if civil_cost and civil.get("cut") is None:
        warnings.append("ไม่มีปริมาตรดิน จึงยังไม่รวมต้นทุนขุดถม")
    capex = panels*wp*_num(p,"cost",22,.001,10000)+_num(p,"landCost",0,0,1e13)+earth*civil_cost
    price = _num(p,"price",3,0,10000)
    discount = _num(p,"discount",7,0,100)/100
    capex += storage["capex"]
    om = _num(p,"opexPct",1.5,0,100)/100
    replacement = _num(p,"replacementPct",5,0,100)/100
    base = _finance(capex,years,price,discount,om,replacement,storage["capex"],caps)
    feasible = electrical["valid"] and kwh>0
    if kw<_num(p,"minDC",0,0,1e9):
        feasible = False
        warnings.append("กำลัง DC ต่ำกว่าขั้นต่ำที่กำหนด")
    for key,value,message in [("budget",capex,"เงินลงทุนเกินงบประมาณ"),
                              ("maxAC",ac,"กำลัง AC เกินเพดาน")]:
        limit = _num(p,key,0,0,1e14) if p.get(key) not in (None,"") else 0
        if limit and value>limit+1e-8:
            feasible = False
            warnings.append(message)
    hourly, sensitivity = [], []
    if not fast:
        for scenario,a,b,c,d in [
                ("Base",1,1,1,0), ("CAPEX +10%",1.1,1,1,0), ("CAPEX -10%",.9,1,1,0),
                ("Tariff -10%",1,1,.9,0), ("Tariff +10%",1,1,1.1,0),
                ("Energy -10%",1,.9,1,0), ("Energy +10%",1,1.1,1,0),
                ("Discount +2 pp",1,1,1,.02)]:
            # Financial sensitivity scales delivered units, not raw irradiance.
            result = _finance(capex*a,[v*b for v in years],price*c,discount+d,om,
                              replacement,storage["capex"]*a,caps)
            sensitivity.append(dict(scenario=scenario,**{k:result[k] for k in
                                                         ("npv","irr","payback","lcoe")}))
        pct = np.divide(blocked*100,plane,out=np.zeros_like(plane),where=plane>0)
        terrain_pct = np.divide(terrain*100,plane,out=np.zeros_like(plane),where=plane>0)
        hourly = [dict(time=t,ghi=i,poa=j,cellC=k,shadePct=l,dcKw=m,acKw=n,
                       terrainPct=o,socKwh=u,chargeKw=v,dischargeKw=w)
                  for t,i,j,k,l,m,n,o,u,v,w in zip(times,ghi.tolist(),plane.tolist(),cell.tolist(),
                       pct.tolist(),dc.tolist(),exported.tolist(),terrain_pct.tolist(),
                       soc.tolist(),charge.tolist(),discharge.tolist())]
    return dict(**base,kw=kw,ac=ac,kwh=kwh,shade=ratio_shade,
                monthly=np.bincount(month,weights=exported,minlength=12).tolist(),
                clippedKwh=losses["clipping"],losses=losses,
                carbon=kwh*_num(p,"emissionFactor",.5,0,10)/1000,
                hourly=hourly,sensitivity=sensitivity,electrical=electrical,
                storage=storage,terrainShade=float(100*terrain.sum()/plane.sum()) if plane.sum()>0 else 0.,
                skyMaskPct=float(100*sky.sum()/plane.sum()) if plane.sum()>0 else 0.,
                feasible=feasible,warnings=warnings,synthetic=synthetic)
