"""Optimizer siting in projected metres. Derived from land.layout to preserve the offline branch."""
import math
import numpy as np
import shapely as sh
from shapely import LineString, box
from land import SAMPLE, number, vertices, ring, terrain_check, drainage, pieces

CARDINAL = dict(south=180., north=0., east=90., west=270., eastwest=90.)
TRACKING = {'step3','step5','step7','single','dual'}


def truncate(g,n):
    """Keep complete racks in row order (west block then east block)."""
    if type(n) is not int or not 1 <= n <= len(g['tables']):
        raise ValueError('ต้องระบุจำนวนโต๊ะเต็มที่วางได้ในแปลง')
    result = dict(g, **{k:g[k][:n] for k in ('tables','racks','rowIds')})
    if 'faces' in g:
        result['faces']=g['faces'][:n]
    area = n*g['width']*g['depth']
    result.update(rowCount=len(set(result['rowIds'])),
                  utilization=100*area/g['area'],
                  civil=dict(g['civil'], rackArea=area))
    return result


def layout(p):
    if not isinstance(p,dict):
        raise ValueError('กรุณาตรวจพารามิเตอร์โครงการ')
    warnings=[]
    kind=p.get('kind','south')
    if kind not in CARDINAL and kind not in TRACKING and kind not in ('custom','seasonal'):
        raise ValueError('ไม่รู้จักชนิดโครงสร้าง')
    source = p.get('polygon')
    if source is None:
        source = SAMPLE
        warnings.append('ใช้แปลงสมมติ 26,244 ตร.ม. รอพิกัดรังวัด')
    points = vertices(source,2,10000,'ขอบแปลง')
    exclusions = p.get('exclusions',[])
    if not isinstance(exclusions,list) or len(exclusions)>100:
        raise ValueError('รองรับเขตห้ามวางไม่เกิน 100 เขต')
    obstacles = [vertices(e,2,5000,'เขตห้ามวาง') for e in exclusions]
    if sum(map(len,obstacles))>20000:
        raise ValueError('จุดเขตห้ามวางรวมเกิน 20,000 จุด')
    pitch=number(p,'pitch',6,1,100)
    tilt=number(p,'tilt',10,0,80)
    az=number(p,'azimuth',180,0,360)
    az=CARDINAL.get(kind,az)
    drain=number(p,'drainWidth',0,0,20)
    road=number(p,'road',6,1,100) + 2*drain
    pad_w=math.sqrt(number(p,'padArea',120,1,100000)*1.2)
    pad_h=pad_w/1.2
    offset=number(p,'roadOffset',0,-100000,100000)
    setback=number(p,'setback',8,0,1000)
    gap=number(p,'gap',1.2,0,100)
    spacing=number(p,'tableGap',.2,0,100)
    rows=number(p,'rows',2,1,20)
    cols=number(p,'cols',10,1,100)
    if not rows.is_integer() or not cols.is_integer():
        raise ValueError('จำนวนแถวและคอลัมน์ต้องเป็นจำนวนเต็ม')
    portrait=p.get('orientation','portrait')
    if portrait not in ('portrait','landscape'):
        raise ValueError('orientation ต้องเป็น portrait หรือ landscape')
    tracker=kind in TRACKING
    panel_w=number(p,'panelWidth',1.134,.1,10)
    panel_l=number(p,'panelLength',2.4,.1,10)
    mw,mh=(panel_w,panel_l) if portrait=='portrait' else (panel_l,panel_w)
    width,length=cols*mw,rows*mh
    table_w=width
    clearance=number(p,'clearance',.8,0,50)
    if kind=='eastwest' and rows%2:
        raise ValueError('แผงหลังชนกันต้องใช้จำนวนแถวต่อโต๊ะเป็นเลขคู่')
    if kind=='seasonal':
        angles=[number(p,k,d,0,80) for k,d in (('summerTilt',5),('rainTilt',10),('winterTilt',25))]
        tilt=min(angles)
        limit=max(angles)
    elif tracker:
        tilt=0
        limit=number(p,'maxAngle',60,0,90)
        mech=number(p,'mechanicalGap',.2,0,20)
        gap=max(gap,mech)
        spacing=max(spacing,mech)
    else:
        limit=tilt
    depth=length*math.cos(math.radians(tilt))
    if kind=='dual':
        width=depth=math.hypot(width,length)
        warnings.append('กันกรอบสี่เหลี่ยมขนาดเส้นทแยงมุมต่อโต๊ะ เผื่อหมุนได้ทุกทิศ')
    rise=length*math.sin(math.radians(limit))/(2 if kind=='eastwest' else 1)
    axis=clearance+(0 if kind=='eastwest' else rise/2)
    if pitch+1e-9 < depth+gap:
        raise ValueError(f'ระยะแถวไม่พอ ต้องไม่น้อยกว่า {depth+gap:.3f} ม. รวมทางเดิน')
    rotation=0 if kind=='dual' else 180-az+(90 if tracker else 0)
    theta=math.radians(rotation)
    c,s=round(math.cos(theta),15),round(math.sin(theta),15)
    rot=np.array([[c,s],[-s,c]])
    origin=points[0]
    def local(a):
        return ring((a-origin)@rot.T)
    def world(shape):
        return (np.asarray(shape.exterior.coords)[:-1]@rot+origin).tolist()
    plot=local(points)
    left,bottom,right,top=plot.bounds
    if max(top-bottom,right-left)>50000:
        raise ValueError('แปลงกว้างเกิน 50 กม. กรุณาตรวจหน่วยเมตร')
    excluded=sh.union_all([local(e) for e in obstacles]).intersection(plot)
    if obstacles and excluded.area==0:
        warnings.append('เขตห้ามวางอยู่นอกแปลงทั้งหมด ตรวจระบบพิกัด')
    mid=(left+right)/2+offset
    lo,hi=mid-road/2,mid+road/2
    strip=box(lo,bottom-1,hi,top+1)
    road_poly=plot.intersection(strip)
    line=LineString([(mid,bottom-1),(mid,top+1)]).intersection(plot)
    if (road_poly.is_empty or road_poly.geom_type!='Polygon' or
        line.geom_type!='LineString' or line.length<10 or lo<left or hi>right):
        raise ValueError('แนวถนนขาดช่วงหรืออยู่นอกแปลง โปรดปรับตำแหน่งถนน')
    if road_poly.intersection(excluded).area>1e-7:
        raise ValueError('ถนนทับเขตห้ามวาง โปรดเลื่อนแนวถนน')
    site=ring(points).difference(sh.union_all([ring(e) for e in obstacles]))
    metrics,mask=terrain_check(p,site,warnings)
    blocked=sh.transform(mask,lambda a:(a-origin)@rot.T)
    overlap=road_poly.intersection(blocked).area
    if overlap>1e-6:
        raise ValueError(f'ถนนผ่านเขตเสี่ยง {overlap:,.1f} ตร.ม. ต้องตรวจระดับถนนและทางผ่านเพิ่ม')
    convex=plot.equals(plot.convex_hull)
    # Conservative radius correction for round joins at reflex vertices only.
    radius=setback if convex else setback/math.cos(math.pi/256)
    inner=plot.buffer(-radius,quad_segs=64) if setback else plot
    allowed=inner.difference(excluded).difference(strip).difference(blocked)
    if allowed.is_empty:
        raise ValueError('ไม่เหลือพื้นที่หลังหักระยะร่น ถนน เขตห้ามวาง และพื้นที่เสี่ยงภูมิประเทศ')
    # For convex domains, four corner tests are sufficient. GEOS covers
    # remains required on concave parcels and around internal exclusions.
    quick=convex and excluded.is_empty and blocked.is_empty
    sh.prepare(inner if quick else allowed)
    def covers(region,x,y,w,h):
        if quick:
            return (sh.intersects_xy(inner,x,y)&sh.intersects_xy(inner,x+w,y)&
                    sh.intersects_xy(inner,x+w,y+h)&sh.intersects_xy(inner,x,y+h))
        return sh.covers(region,sh.box(x,y,x+w,y+h))
    y0=allowed.bounds[1]
    y1=allowed.bounds[3]
    levels=np.arange(y0,y1-pad_h+1e-8,1.)
    x=np.tile([hi,lo-pad_w],len(levels))
    y=np.repeat(levels,2)
    candidates=np.flatnonzero(covers(allowed,x,y,pad_w,pad_h))
    if not len(candidates):
        raise ValueError('วางลานอุปกรณ์ ตามขนาดที่กำหนด ริมถนนไม่ได้ โปรดตรวจเขตเสี่ยง ตำแหน่งถนน และระยะร่น')
    px,py=x[candidates[0]],y[candidates[0]]
    pad=box(px,py,px+pad_w,py+pad_h)
    usable=allowed.difference(pad)
    sh.prepare(usable)
    east=np.arange(hi,right-width+1e-9,width+spacing)
    west=np.arange(lo-width,left-1e-9,-width-spacing)
    columns=np.concatenate([west,east])
    if len(columns)*max(1,math.ceil((y1-y0)/pitch))>100000:
        raise ValueError('จำนวนโต๊ะมากเกินไป กรุณาแบ่งแปลงย่อย')
    best=np.empty((0,2))
    for phase in range(5):
        levels=np.arange(y0+pitch*phase/5,y1-depth+1e-9,pitch)
        x=np.tile(columns,len(levels))
        y=np.repeat(levels,len(columns))
        hits=covers(usable,x,y,width,depth)
        if quick:
            hits &= (x>=px+pad_w)|(x+width<=px+1e-10)|(y>=py+pad_h)|(y+depth<=py)
        if np.count_nonzero(hits)>len(best):
            best=np.column_stack([x[hits],y[hits]])
    if not len(best):
        raise ValueError('พื้นที่ที่เหลือไม่พอวางโต๊ะ กรุณาตรวจขนาดและระยะร่น')
    racks=(best[:,None,:]+np.array([[0,0],[width,0],[width,depth],[0,depth]]))@rot+origin
    civil=dict(roadArea=road_poly.area,roadLength=line.length,fence=plot.length,
               usableArea=usable.area,excludedArea=excluded.area,padArea=pad.area,
               rackArea=len(best)*width*depth,aisle=pitch-depth,
               cut=None,fill=None,slope=None,floodArea=None,gradeSlope=None,
               gradeAzimuth=None,runoff=None,terrainExcludedArea=blocked.area,
               terrainRoadArea=overlap,drains=[],drainLength=0.,gradeAlternatives=0,
               gradeSavings=None,earthCost=None)
    civil.update(metrics)
    civil.update(drainWidth=drain, roadWidth=road-2*drain)
    if p.get('rainIntensity') is not None:
        intensity=number(p,'rainIntensity',0,0,2000)
        coef=number(p,'runoff',.5,0,1)
        civil.update(runoff=intensity*coef*plot.area/3600000,runoffCoefficient=coef)
        warnings.append('อัตราน้ำท่าด้วยวิธี Rational ใช้พื้นที่ทั้งแปลง ยังไม่ตรวจความจุทางระบายน้ำ')
    if not p.get('fast'):
        drainage(p,civil,plot,lo,hi,rot,origin,warnings)
    row_ids=np.rint((best[:,1]-best[0,1])/pitch).astype(int).tolist()
    result=dict(kind=kind,azimuth=az,panelWidth=panel_w,panelLength=panel_l,
                tableWidth=table_w,tableLength=length,rowIds=row_ids,rowCount=len(set(row_ids)),
                utilization=100*civil['rackArea']/plot.area,gcr=length/pitch,
                clearGap=pitch-depth,heightDiff=rise,axisHeight=axis,
                area=plot.area,polygon=world(plot),tables=racks[:,0].tolist(),
                width=width,depth=depth,rotation=rotation,roadPoly=world(road_poly),
                pad=world(pad),racks=racks.tolist(),usable=[world(t) for t in pieces(usable)],
                warnings=warnings,civil=civil)
    if kind=='eastwest' and not p.get('fast'):
        # Local y runs west. Split each rack at its raised north-south ridge.
        xyz=np.zeros((len(racks),6,3))
        xyz[:,:4,:2]=racks
        xyz[:,4,:2]=(racks[:,0]+racks[:,3])/2
        xyz[:,5,:2]=(racks[:,1]+racks[:,2])/2
        xyz[:,:,2]=clearance
        xyz[:,4:,2]+=rise
        result['faces']=xyz[:,[[0,1,5,4],[4,5,2,3]]].tolist()
    return result
