"""Conceptual cable access and paths in the same east/north metre frame as land.

Under-table and road crossings are allowed for this screening model. Paths
avoid excluded land, optional terrain masks, and the parcel setback. Service
stubs, terminations and slack affect cable lengths, not trench centre-lines.
I²R below is at rated loading. It does not replace the annual loss assumptions.
"""
import heapq
import math
import numpy as np
import shapely as sh

from land import number, terrain_check

_NOTE = ('เส้นทางสายเบื้องต้นใช้จุดแทนสตริงและอินเวอร์เตอร์ริมโต๊ะ เผื่อสาย 20% และ 5 ม. ต่อแนว '
         'ตรวจทางลอดถนน เสาเข็ม ท่อ ระยะดัด และพื้นที่ซ่อมบำรุงก่อนใช้ '
         'ค่ากำลังสูญเสียที่โหลดพิกัดไม่แทนค่าสูญเสียคงที่ในแบบจำลองรายปี')
_DROP = 'แรงดันตกโดยประมาณเกินเป้าสมมติ 2% ตรวจเส้นทางและขนาดสาย'
_TOTALS = ('dcCableM','acCableM','dcDropPct','acDropPct','trenchM','dcLossKw','acLossKw')


def _corridor(p, g, setback, clearance):
    site = sh.Polygon(g['polygon'])
    excluded = sh.union_all([sh.Polygon(poly) for poly in p.get('exclusions',[])])
    if p.get('avoidFlood') or p.get('avoidSteep'):
        _, mask = terrain_check(p,site.difference(excluded),[])
        excluded = excluded.union(mask)
    # Conservative chord correction keeps every segment outside the requested
    # radius, including concave site corners. Positive epsilon avoids contact.
    factor = 1/math.cos(math.pi/32)
    radius = setback if site.equals(site.convex_hull) else setback*factor
    region = site.buffer(-radius,quad_segs=8) if radius else site
    if not excluded.is_empty:
        region = region.difference(excluded.buffer(max(clearance,1e-5)*factor,quad_segs=8))
    return sh.orient_polygons(region)


class _Visibility:
    """Lazy visibility graph; shortest legal detour through reflex vertices."""
    def __init__(self, region):
        self.region = region
        sh.prepare(region)
        self.vertices = None
        self.ends = {}

    def _graph(self):
        groups = []
        for ring in (self.region.exterior,*self.region.interiors):
            pts = sh.get_coordinates(ring)[:-1]
            delta = pts-np.roll(pts,1,axis=0)
            following = np.roll(delta,-1,axis=0)
            groups.append(pts[delta[:,0]*following[:,1] < delta[:,1]*following[:,0]])
        self.vertices = np.unique(np.concatenate(groups),axis=0)
        n = len(self.vertices)
        if n > 600:
            # Never fall back to an unchecked straight line.
            self.vertices = np.empty((0,2))
            self.complex = True
            return
        self.complex = False
        self.edges = [[] for _ in range(n)]
        for start in range(0,n,32):
            rows,cols = np.nonzero(np.arange(start,min(start+32,n))[:,None] < np.arange(n))
            rows += start
            if not len(rows):
                continue
            a,b = self.vertices[rows],self.vertices[cols]
            valid = sh.covers(self.region,sh.linestrings(np.stack([a,b],axis=1)))
            for i,j,d in zip(rows[valid],cols[valid],np.linalg.norm(a[valid]-b[valid],axis=1)):
                self.edges[i].append((j,d))
                self.edges[j].append((i,d))

    def _visible(self, point):
        a = np.broadcast_to(point,self.vertices.shape)
        allowed = sh.covers(self.region,sh.linestrings(np.stack([a,self.vertices],axis=1)))
        distances = np.linalg.norm(self.vertices-a,axis=1)
        return np.where(allowed | (distances == 0),distances,np.inf)

    def _from_end(self, end):
        # Many string routes end at the same inverter.
        dist = self._visible(end)
        parent = np.full(len(dist),-1,dtype=int)
        queue = [(d,i) for i,d in enumerate(dist) if np.isfinite(d)]
        heapq.heapify(queue)
        while queue:
            current,i = heapq.heappop(queue)
            if current > dist[i]:
                continue
            for j,d in self.edges[i]:
                if current+d < dist[j]:
                    parent[j] = i
                    dist[j] = current+d
                    heapq.heappush(queue,(dist[j],j))
        return dist,parent

    def detour(self, start, end):
        if self.vertices is None:
            self._graph()
        if not len(self.vertices):
            return None
        key = tuple(end)
        if key not in self.ends:
            if len(self.ends) >= 128:
                self.ends.clear()
            self.ends[key] = self._from_end(end)
        distance,parent = self.ends[key]
        via = self._visible(start) + distance
        i = np.argmin(via)
        if not np.isfinite(via[i]):
            return None
        path = [start.tolist()]
        while i != -1:
            point = self.vertices[i].tolist()
            if path[-1] != point:
                path.append(point)
            i = parent[i]
        if path[-1] != end.tolist():
            path.append(end.tolist())
        return path if self.region.covers(sh.LineString(path)) else None


def _access(e,g,region):
    # Same string grouping as power._electrical, projected to actual table
    # ends, not the arithmetic centroid (which may lie in a ditch or a lake).
    racks = np.asarray(g['racks'],float)[:,:4,:2]
    centers = racks.mean(axis=1)
    pad = np.asarray(g['pad'],float)[:4,:2]
    hub = pad.mean(axis=0)
    vectors = np.roll(pad,-1,axis=0)-pad
    axis = vectors[np.argmax(np.linalg.norm(vectors,axis=1))]
    n = e['transformers']
    transformers = hub + ((np.arange(n)+.5)/n-.5)[:,None]*axis
    dx,dy = (centers-hub).T
    order = np.argsort(np.arctan2(dy,dx),kind='stable')
    count,strings = e['inverters'],e['strings']
    slot = ((np.arange(strings)+.5)*e['stringSize']*len(order)/e['panels']).astype(int)
    origin_ids = order[slot]
    origins = centers[origin_ids]
    starts = np.arange(count)*strings//count
    sizes = np.diff(np.r_[starts,strings])
    desired = np.add.reduceat(origins,starts,axis=0)/sizes[:,None]
    # Mount beside a short end, inset slightly within the rack projection.
    sides = (racks[:,1]-racks[:,0])*.48
    posts = np.stack([centers-sides,centers+sides],axis=1)
    legal = sh.intersects_xy(region,posts[:,:,0],posts[:,:,1])
    inv = []
    for i,(a,m) in enumerate(zip(starts,sizes)):
        ids = origin_ids[a:a+m]
        candidates = posts[ids]
        delta = np.sum((candidates-desired[i])**2,axis=2)
        allowed = legal[ids]
        if not allowed.any():
            return None,i+1
        j,k = np.unravel_index(np.argmin(np.where(allowed,delta,np.inf)),delta.shape)
        inv.append(candidates[j,k])
        legal[ids[j],k] = False
    inv = np.array(inv)
    inv_index = np.repeat(np.arange(count),sizes)
    # Balanced feeder counts. Avoid assigning every feeder to the first pad.
    tf_index = np.empty(count,dtype=int)
    tf_index[np.argsort((inv-hub)@axis,kind='stable')] = np.arange(count)*n//count
    return (origins,inv,transformers,inv_index,tf_index),None


def _failure(s, issues):
    e = s['electrical']
    e.update(valid=False,routingValid=False,routes=[],routeIssues=issues,
             **dict.fromkeys(_TOTALS))
    s['feasible'] = False
    s['warnings'].append('ไม่สรุปปริมาณสายเนื่องจากจัดเส้นทางไม่ครบ • '+issues[0]['reason'])
    return s


def route(p,g,s):
    """Refine the existing electrical study in place; return s for convenience."""
    e = s['electrical']
    warnings = s.setdefault('warnings',[])
    warnings[:] = [w.replace('สายแนวตรงบวกเผื่อ ','') for w in warnings if w not in (_DROP,_NOTE)]
    setback = number(p,'cableSetback',p.get('setback',8),0,1000)
    clearance = number(p,'cableClearance',.25,0,1000)
    e.update(cableSetback=setback,cableClearance=clearance,inverterPoints=[],
             transformerPoints=[],transformerLoadsKva=[],routeIssues=[],routes=[],routingValid=False)
    def fail(reason,kind='SITE',index=0):
        return _failure(s,[dict(type=kind,index=index,reason=reason)])
    if not e.get('strings') or not e.get('transformers') or not e.get('inverters'):
        return fail('ไม่มีกลุ่มสตริงหรืออุปกรณ์ที่ต่อใช้งานได้')
    if not len(g.get('racks',[])) or len(g.get('pad',[])) < 4:
        return fail('ต้องระบุตำแหน่งโต๊ะและลานหม้อแปลงก่อนเดินสาย')
    if e['inverters'] > e['strings'] or e['strings'] > 50000:
        return fail('จำนวนสตริงหรืออินเวอร์เตอร์เกินขอบเขตการประเมิน')
    # A feeder cannot be split between transformers. Rounding only the total
    # kVA can leave too many inverters connected to a single transformer.
    feeder = e['inverterKw']/e['powerFactor']
    slots = math.floor(e['transformerKva']/feeder+1e-10) if feeder > 0 else 0
    if slots < 1:
        return fail('พิกัดหม้อแปลงไม่รองรับอินเวอร์เตอร์แม้แต่เครื่องเดียวที่โหลดพิกัด','AC',1)
    units = math.ceil(e['inverters']/slots)
    if units > e['transformers']:
        warnings.append(f'ปรับจำนวนหม้อแปลงจาก {e["transformers"]} เป็น {units} เครื่อง '
                        'เพื่อรับสายป้อนเต็มชุดต่ออินเวอร์เตอร์ ต้องตรวจขนาดลานและราคาจริง')
    e['transformers'] = units
    region = _corridor(p,g,setback,clearance)
    if region.is_empty:
        return fail('ไม่เหลือพื้นที่เดินสายหลังหักแนวร่นและเขตห้ามวาง')
    hub = sh.Polygon(g['pad']).centroid
    component = next((r for r in sh.get_parts(region) if r.covers(hub)),None)
    if component is None:
        return fail('ลานหม้อแปลงอยู่นอกแนวเดินสายที่อนุญาต','AC',1)
    graph = _Visibility(component)
    access,fault = _access(e,g,component)
    if fault is not None:
        return fail('ไม่พบตำแหน่งอินเวอร์เตอร์ริมโต๊ะที่เชื่อมถึงลานหม้อแปลง','INV',fault)
    origins,inv,transformers,inv_index,tf_index = access
    e.update(inverterPoints=inv.tolist(),transformerPoints=transformers.tolist(),
             transformerLoadsKva=(np.bincount(tf_index,minlength=units)*feeder).tolist())
    issues,lines,routes = [],[],[]
    for kind,src,dst in [('DC',origins,inv[inv_index]),('AC',inv,transformers[tf_index])]:
        direct = sh.linestrings(np.stack([src,dst],axis=1))
        valid = sh.covers(component,direct)
        paths = np.stack([src,dst],axis=1).tolist()
        for i in np.flatnonzero(~valid):
            a,b = src[i],dst[i]
            if not component.covers(sh.Point(a)) or not component.covers(sh.Point(b)):
                reason = 'จุดต่อสายอยู่นอกเขตหรืออยู่คนละส่วนของพื้นที่เดินสาย'
            else:
                detour = graph.detour(a,b)
                if detour is not None:
                    paths[i] = detour
                    direct[i] = sh.LineString(detour)
                    continue
                reason = 'แนวเขตซับซ้อนเกินขอบเขตการค้นหา' if graph.complex else 'ไม่พบแนวเดินสายผ่านเขตที่อนุญาต'
            issues.append(dict(type=kind,index=int(i)+1,reason=reason,start=a.tolist(),end=b.tolist()))
            if len(issues) >= 50:
                break
        if issues:
            return _failure(s,issues)
        planar = sh.length(direct)
        length = 1.2*planar+5.
        lines.append(direct)
        dc = kind=='DC'
        voltage = e['hotVmp'] if dc else e['acVoltage']
        current = e['stringCurrent'] if dc else e['inverterKw']*1000/(math.sqrt(3)*voltage*e['powerFactor'])
        resistance = .022*length/e['dcCableMm2' if dc else 'acCableMm2']
        drop = (2 if dc else math.sqrt(3))*resistance*current/voltage*100
        loss = (2 if dc else 3)*resistance*current**2/1000
        prefix = kind.lower()
        e[prefix+'CableM'] = float(length.sum())*(2 if dc else 1)
        e[prefix+'DropPct'] = float(drop.max())
        e[prefix+'LossKw'] = float(loss.sum())
        if not p.get('fast'):
            for i,points in enumerate(paths):
                item = dict(type=kind,start=points[0],end=points[-1],points=points,
                            length=float(length[i]),pathM=float(planar[i]),
                            dropPct=float(drop[i]),lossKw=float(loss[i]))
                if dc:
                    item.update(string=i+1,inverter=int(inv_index[i])+1)
                else:
                    item.update(inverter=i+1,transformer=int(tf_index[i])+1)
                routes.append(item)
    trench = None if p.get('fast') else float(sh.union_all(np.concatenate(lines)).length)
    e.update(routes=routes,trenchM=trench,routingValid=True)
    if max(e['dcDropPct'],e['acDropPct']) > 2:
        warnings.append(_DROP)
    warnings.append(_NOTE)
    return s
