"""SolarFlow preliminary siting. All geometry is in local/projected metres, X east.

Fixed tables face azimuth (CW from N). A tracker rotates about its long axis,
bearing azimuth - 180 (N-S at default 180), with full horizontal swing envelope.
Road follows local +Y normal to the table length. Exclusions are hard boundaries
including any required buffers supplied by the designer. Terrain is diagnostic
unless avoidFlood or avoidSteep is set. Both modes share identical siting rules.
"""
import math
from functools import lru_cache
import numpy as np
import shapely as sh
from shapely import Polygon, LineString, box

SAMPLE = [[0,0],[146,0],[166,23],[166,134],[132,164],[20,164],[0,140]]


def number(p, key, default, low, high):
    v = p.get(key, default)
    if type(v) not in (int, float) or not low <= v <= high:
        raise ValueError(f'{key} ต้องเป็นตัวเลขในช่วง {low} ถึง {high}')
    return float(v)


def vertices(v, dim, limit, name):
    if not isinstance(v, (list, tuple)) or not 3 <= len(v) <= limit:
        raise ValueError(f'{name} ต้องมี 3–{limit:,} จุด')
    if any(not isinstance(row, (list, tuple)) or len(row) != dim or
           any(type(n) not in (float, int) or not -1e8 <= n <= 1e8 for n in row)
           for row in v):
        raise ValueError(f'{name} ต้องเป็นชุดตัวเลข {dim} ค่า หน่วยเมตร')
    return np.array(v, dtype=float)


def ring(points):
    shape = Polygon(points)
    if not shape.is_valid or shape.area < .01:
        raise ValueError('เส้นขอบแปลงหรือเขตห้ามวางตัดกันหรือมีพื้นที่น้อยเกินไป')
    return shape


def pieces(shape):
    """Hole-free rendering rings. Triangulate only components with holes."""
    if shape.is_empty:
        return
    if shape.geom_type == 'Polygon':
        if shape.interiors:
            yield from sh.constrained_delaunay_triangles(shape).geoms
        else:
            yield shape
    elif hasattr(shape, 'geoms'):
        for part in shape.geoms:
            yield from pieces(part)


def restrictions(tin, xyz, site, slope_limit, flood):
    """Union steep triangles and exact linear sub-level regions within the TIN."""
    selected=np.zeros(len(tin.simplices),dtype=bool)
    zz=xyz[tin.simplices,2]
    if slope_limit is not None:
        grad=np.einsum('ni,nij->nj',zz[:,:2]-zz[:,2,None],tin.transform[:,:2])
        if not np.isfinite(grad).all():
            raise ValueError('พบสามเหลี่ยมสำรวจที่ประเมินความชันไม่ได้')
        selected |= np.linalg.norm(grad,axis=1)*100>slope_limit+1e-8
    clipped=[]
    if flood is not None:
        selected |= zz.max(axis=1)<flood
        for tri in xyz[tin.simplices[(~selected)&(zz.min(axis=1)<flood)]]:
            out=[]
            prev=tri[-1]
            for cur in tri:
                if (cur[2]<flood)!=(prev[2]<flood):
                    t=(flood-prev[2])/(cur[2]-prev[2])
                    out.append(prev[:2]+t*(cur[:2]-prev[:2]))
                if cur[2]<flood:
                    out.append(cur[:2])
                prev=cur
            clipped.append(Polygon(out))
    if selected.any():
        clipped.extend(sh.polygons(xyz[tin.simplices[selected],:2]))
    if not clipped:
        return Polygon()
    # Snap only to sub-micron precision to remove seams along interpolated edges.
    return sh.union_all(clipped,grid_size=1e-7).intersection(site).simplify(1e-7)


def grade_planes(q,z,vertices_xy,area,cap,minimum):
    """Compare balanced baseline, flat, natural trend and alternative crossfalls.

    A median intercept minimizes cut + fill at a common unit cost for each
    gradient. Clamp to the flood datum at every exterior and hole vertex.
    """
    trend=np.linalg.lstsq(q,z-z.mean(),rcond=None)[0]
    trend*=min(1.,cap/max(1e-12,np.linalg.norm(trend)))
    theta=math.atan2(trend[1],trend[0])
    options=[trend,np.zeros(2)]
    for ratio in (.25,.5,.75,1):
        for turn in (-45,-15,0,15,45):
            a=theta+math.radians(turn)
            options.append(cap*ratio*np.array([math.cos(a),math.sin(a)]))
    candidates=[]
    seen=set()
    for i,coef in enumerate(options):
        residual=z-(q[:,0]*coef[0]+q[:,1]*coef[1])
        floor=minimum-(vertices_xy@coef).min()
        for level in ([z.mean(),np.median(residual)] if i==0 else [np.median(residual)]):
            level=float(max(level,floor))
            key=tuple(round(v,10) for v in (*coef,level))
            if key in seen:continue
            seen.add(key)
            dz=level-residual
            cut=float(np.maximum(-dz,0).mean()*area)
            fill=float(np.maximum(dz,0).mean()*area)
            candidates.append((cut+fill,cut,fill,coef,level))
    chosen=min(candidates,key=lambda row:(round(row[0],6),abs(row[1]-row[2])))
    return chosen,candidates[0][0],len(candidates)


@lru_cache(maxsize=8)
def earthwork(raw,site_wkb,slope_limit,grade_limit,freeboard,flood,avoid_steep,avoid_flood):
    """Samples of TIN elevations at centres of grid cells over the allowed site.

    Compare trial planes limited in slope and optional flood datum.
    Volumes are in-place geometric
    estimates without shrinkage, compaction, perimeter tie-ins or drainage cuts.
    """
    from scipy.spatial import Delaunay, QhullError
    warnings=[]
    civil={}
    site=sh.from_wkb(site_wkb)
    xyz=np.frombuffer(raw,dtype=float).reshape(-1,3)
    xyz = np.unique(xyz, axis=0)
    if len(np.unique(xyz[:, :2], axis=0)) != len(xyz):
        raise ValueError('พบพิกัดเดียวกันที่มีระดับพื้นดินต่างกัน')
    x0,y0,x1,y1 = site.bounds
    base = np.array([x0,y0])
    span = np.array([x1-x0,y1-y0])
    step = max(1., span.max()/450)
    nx,ny = np.ceil(span/step).astype(int)
    sx,sy = span/[nx,ny]
    xx,yy = np.meshgrid((np.arange(nx)+.5)*sx+x0,(np.arange(ny)+.5)*sy+y0)
    keep = sh.contains_xy(site,xx,yy)
    if not keep.any():
        raise ValueError('ขนาดแปลงไม่เหมาะกับกริดระดับดิน')
    q = np.column_stack((xx[keep],yy[keep]))-base
    try:
        tin = Delaunay(xyz[:,:2]-base)
    except QhullError as exc:
        raise ValueError('จุดระดับดินต้องกระจายครอบคลุมพื้นที่ ไม่อยู่แนวเดียวกัน') from exc
    idx = tin.find_simplex(q)
    valid = idx >= 0
    civil.update(terrainCoverage=float(valid.mean()*100), gridStep=float(step),
                 terrainPoints=len(xyz))
    if not valid.all() or not sh.convex_hull(sh.multipoints(xyz[:,:2])).buffer(1e-7).covers(site):
        if avoid_steep or avoid_flood:
            raise ValueError('จุดสำรวจไม่ครอบคลุมทั้งแปลง จึงไม่สามารถตัดเขตเสี่ยงออกได้')
        warnings.append('จุดสำรวจครอบคลุมกริดไม่ครบ จึงงดสรุปงานดิน ความชัน และน้ำท่วม')
        return civil,warnings,Polygon()
    blocked=restrictions(tin,xyz,site,slope_limit if avoid_steep else None,
                         flood if avoid_flood else None)
    t = tin.transform[idx]
    tri_z = xyz[tin.simplices[idx],2]
    grad = np.einsum('ni,nij->nj',tri_z[:,:2]-tri_z[:,2,None],t[:,:2])
    z = tri_z[:,2]+np.einsum('ni,ni->n',q-t[:,2],grad)
    if not np.isfinite(z).all():
        raise ValueError('กรุณาตรวจจุดระดับที่อยู่ใกล้หรือซ้อนกัน')
    slopes = np.linalg.norm(grad,axis=1)*100
    centre = q.mean(axis=0)
    minimum=-math.inf if flood is None else flood+freeboard
    chosen,baseline,n=grade_planes(q-centre,z,sh.get_coordinates(site)-base-centre,
                                   site.area,grade_limit/100,minimum)
    total,cut,fill,coef,grade_z=chosen
    if flood is not None:
        civil.update(floodArea=float(np.mean(z<flood)*site.area),
                     floodDepth=float(max(0,flood-z.min())))
        warnings.append('พื้นที่ต่ำกว่าระดับน้ำใช้เกณฑ์ระดับคงที่ ยังไม่จำลองเส้นทางน้ำหรือระยะเวลาท่วม')
    grade = float(np.linalg.norm(coef)*100)
    civil.update(
        cut=cut,fill=fill,gradeAlternatives=n,baselineVolume=baseline,
        gradeVolumeSaved=max(0.,baseline-total),
        slope=float(slopes.mean()), slopeMax=float(slopes.max()),
        steepArea=float((slopes>slope_limit+1e-8).mean()*site.area),
        elevationMin=float(z.min()), elevationMax=float(z.max()),
        gradeSlope=grade, gradeOrigin=[*(centre+base).tolist(), grade_z],
        gradeAzimuth=math.degrees(math.atan2(-coef[0],-coef[1]))%360 if grade>1e-8 else None)
    # Compact display surface; engineering metrics above always use the full grid.
    gx,gy=np.meshgrid(np.linspace(0,span[0],65),np.linspace(0,span[1],65))
    samples=np.column_stack((gx.ravel(),gy.ravel()))
    ids=tin.find_simplex(samples)
    tt=tin.transform[ids]
    zz=xyz[tin.simplices[ids],2]
    bary=np.einsum('nij,nj->ni',tt[:,:2],samples-tt[:,2])
    elevations=zz[:,2]+np.einsum('ni,ni->n',bary,zz[:,:2]-zz[:,2,None])
    civil['surface']=dict(bounds=[x0,y0,x1,y1],size=65,
                          z=[round(float(v),3) if i>=0 and math.isfinite(v) else None
                             for v,i in zip(elevations,ids)])
    if civil['steepArea'] and not avoid_steep:
        warnings.append('พบพื้นที่เกินเกณฑ์ความชัน ผังยังไม่ตัดบริเวณนี้ออก')
    if avoid_steep:
        warnings.append(f'กันโต๊ะและลานออกจากหน้าสามเหลี่ยม TIN ที่ชันเกิน {slope_limit:g}%')
    if avoid_flood:
        warnings.append(f'กันโต๊ะและลานออกจากพื้นที่ดินเดิมต่ำกว่า {flood:g} ม. ระยะเผื่อน้ำใช้เฉพาะงานปรับระดับ')
    warnings.append(f'เทียบระนาบปรับดิน {n} แบบ เลือกปริมาตรตัดรวมถมต่ำสุดทั้งแปลงยกเว้นเขตห้ามวาง ยังไม่รวมบดอัดและลาดเชื่อมขอบ')
    return civil,warnings,blocked


def terrain_check(p,site,warnings):
    avoid_steep=p.get('avoidSteep',False)
    avoid_flood=p.get('avoidFlood',False)
    if type(avoid_steep) is not bool or type(avoid_flood) is not bool:
        raise ValueError('avoidSteep และ avoidFlood ต้องเป็น true หรือ false')
    if avoid_flood and p.get('floodLevel') is None:
        raise ValueError('ระบุระดับน้ำก่อนตัดพื้นที่เสี่ยงน้ำท่วม')
    if p.get('terrain') is None or p.get('terrain')==[]:
        if avoid_steep or avoid_flood:raise ValueError('ต้องมีระดับดิน XYZ ก่อนกันพื้นที่เสี่ยง')
        warnings.append('ไม่มีระดับดิน XYZ จึงยังไม่ประเมินความชัน งานดิน และน้ำท่วม')
        return {},Polygon()
    if p.get('fast') and not (avoid_steep or avoid_flood or p.get('civilCost')):
        warnings.append('โหมดค้นหางดวิเคราะห์ระดับดิน')
        return {},Polygon()
    if not isinstance(p['terrain'],list) or not 3<=len(p['terrain'])<=150000:
        raise ValueError('ภูมิประเทศ XYZ ต้องมี 3–150,000 จุด')
    try:
        a=np.asarray(p['terrain'],dtype=float)
    except (TypeError,ValueError,OverflowError) as e:
        raise ValueError('กรุณาตรวจชุดพิกัด XYZ') from e
    if a.shape!=(len(a),3) or not (np.abs(a)<=1e8).all():
        raise ValueError('กรุณาตรวจพิกัดระดับดิน XYZ')
    stats,notes,mask=earthwork(a.tobytes(),site.wkb,
        number(p,'maxSlope',15,0,1000),number(p,'gradeSlope',2,0,100),
        number(p,'freeboard',.5,0,100),
        None if p.get('floodLevel') is None else number(p,'floodLevel',0,-1000,10000),
        avoid_steep,avoid_flood)
    warnings.extend(notes)
    result=stats.copy()
    if 'surface' in result:
        if p.get('fast'):del result['surface']
        else:result['surface']={k:v.copy() if isinstance(v,list) else v for k,v in stats['surface'].items()}
        result['gradeOrigin']=stats['gradeOrigin'].copy()
        cost=number(p,'civilCost',0,0,1e12)
        result.update(earthCost=cost*(stats['cut']+stats['fill']) if cost else None,
                      gradeSavings=cost*stats['gradeVolumeSaved'] if cost else None)
    return result,mask


def drainage(p,civil,plot,lo,hi,rot,origin,warnings):
    """Road-edge lines on proposed grade, never assumed to be verified outlets."""
    if not civil['runoff'] or civil['gradeAzimuth'] is None:
        if civil['runoff'] and civil['gradeSlope'] is not None:
            warnings.append('ระนาบปรับระดับราบ จึงไม่เสนอแนวระบายน้ำด้วยแรงโน้มถ่วง')
        return
    minimum=number(p,'drainMinSlope',.2,0,100)
    angle=math.radians(civil['gradeAzimuth'])
    descent=np.array([math.sin(angle),math.cos(angle)])*civil['gradeSlope']/100
    centre=np.array(civil['gradeOrigin'])
    _,bottom,_,top=plot.bounds
    for x in (lo+.2,hi-.2):
        line=plot.intersection(LineString([(x,bottom-1),(x,top+1)]))
        if line.geom_type!='LineString' or line.length<10:continue
        xy=np.asarray(line.coords)[[0,-1]]@rot+origin
        levels=centre[2]-(xy-centre[:2])@descent
        drop=float(abs(levels[0]-levels[1]))
        slope=100*drop/line.length
        if slope<minimum-1e-8 or drop<1e-6:continue
        pts=np.column_stack((xy,levels))
        civil['drains'].append(dict(id='D'+str(len(civil['drains'])+1),
            points=pts[np.argsort(-levels)].tolist(),length=line.length,slope=slope,drop=drop))
        civil['drainLength']+=line.length
    if civil['drains']:
        warnings.append('แนวรางเสนอในขอบถนน 0.20 ม. ตามระดับดินออกแบบ ยังไม่กำหนดท้องราง ความจุ จุดรับน้ำ หรือทางข้าม')
    else:
        warnings.append(f'ไม่มีแนวขอบถนนต่อเนื่องที่ได้ความลาดระบายน้ำขั้นต่ำ {minimum:g}%')


def layout(p):
    if not isinstance(p,dict):
        raise ValueError('กรุณาตรวจพารามิเตอร์โครงการ')
    warnings=[]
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
    road=number(p,'road',6,1,100)
    offset=number(p,'roadOffset',0,-100000,100000)
    setback=number(p,'setback',8,0,1000)
    gap=number(p,'gap',0,0,100)
    spacing=number(p,'tableGap',.2,0,100)
    rows=number(p,'rows',2,1,20)
    cols=number(p,'cols',10,1,100)
    if not rows.is_integer() or not cols.is_integer():
        raise ValueError('จำนวนแถวและคอลัมน์ต้องเป็นจำนวนเต็ม')
    portrait=p.get('orientation','portrait')
    if portrait not in ('portrait','landscape'):
        raise ValueError('orientation ต้องเป็น portrait หรือ landscape')
    tracker=p.get('tracker',False)
    if type(tracker) is not bool:
        raise ValueError('tracker ต้องเป็น true หรือ false')
    mw,mh=(1.134,2.40) if portrait=='portrait' else (2.40,1.134)
    width,depth=cols*mw,rows*mh*(1 if tracker else math.cos(math.radians(tilt)))
    if pitch+1e-9 < depth+gap:
        raise ValueError(f'ระยะแถวไม่พอ ต้องไม่น้อยกว่า {depth+gap:.3f} ม. รวมทางเดิน')
    rotation=180-az+(90 if tracker else 0)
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
        warnings.append(f'ถนนผ่านเขตเสี่ยง {overlap:,.1f} ตร.ม. ต้องตรวจระดับถนนและทางผ่านเพิ่ม')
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
    levels=np.arange(y0,y1-10+1e-8,1.)
    x=np.tile([hi,lo-12],len(levels))
    y=np.repeat(levels,2)
    candidates=np.flatnonzero(covers(allowed,x,y,12,10))
    if not len(candidates):
        raise ValueError('วางลานอุปกรณ์ 12 × 10 ม. ริมถนนไม่ได้ โปรดตรวจเขตเสี่ยง ตำแหน่งถนน และระยะร่น')
    px,py=x[candidates[0]],y[candidates[0]]
    pad=box(px,py,px+12,py+10)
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
            hits &= (x>=px+12)|(x+width<=px+1e-10)|(y>=py+10)|(y+depth<=py)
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
    if p.get('rainIntensity') is not None:
        intensity=number(p,'rainIntensity',0,0,2000)
        coef=number(p,'runoff',.5,0,1)
        civil.update(runoff=intensity*coef*plot.area/3600000,runoffCoefficient=coef)
        warnings.append('อัตราน้ำท่าด้วยวิธี Rational ใช้พื้นที่ทั้งแปลง ยังไม่ตรวจความจุทางระบายน้ำ')
    if not p.get('fast'):
        drainage(p,civil,plot,lo,hi,rot,origin,warnings)
    return dict(area=plot.area,polygon=world(plot),tables=racks[:,0].tolist(),
                width=width,depth=depth,rotation=rotation,roadPoly=world(road_poly),
                pad=world(pad),racks=racks.tolist(),usable=[world(t) for t in pieces(usable)],
                warnings=warnings,civil=civil)
