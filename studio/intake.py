"""Local parcel readers. All geometry returned in metres, x east y north."""
import io, json, zipfile, math, csv, base64, threading, functools
from pathlib import Path
from defusedxml import ElementTree as ET
from pyproj import Transformer, CRS, network
from shapely.geometry import Polygon
from shapely.validation import explain_validity

_pdf_lock=threading.Lock()  # PDFium must never render on two threads at once.

def checked(fn):
    @functools.wraps(fn)
    def read(name,raw,*a,**kw):
        if not isinstance(raw,bytes) or not 0<len(raw)<=32*1024**2:
            raise ValueError('ต้องใช้ไฟล์ที่มีข้อมูลไม่เกิน 32 MB')
        network.set_network_enabled(False)
        try:
            return fn(name,raw,*a,**kw)
        except ValueError:
            raise
        except Exception as exc:
            raise ValueError('อ่านไฟล์ไม่ได้ ตรวจชนิดไฟล์ พิกัด และหัวคอลัมน์') from exc
    return read

def csv_rows(raw,keys,limit):
    reader=csv.DictReader(io.StringIO(raw.decode('utf-8-sig')))
    reader.fieldnames=[f.lower().strip() for f in reader.fieldnames or []]
    if not set(keys)<=set(reader.fieldnames) or len(reader.fieldnames)!=len(set(reader.fieldnames)):
        raise ValueError('ตรวจหัวคอลัมน์ CSV '+','.join(keys))
    for i,r in enumerate(reader):
        if i>=limit:raise ValueError(f'เกิน {limit:,} แถว')
        yield [float(r[k]) for k in keys]

def parcels(iterator):
    out=[]
    for item in iterator:
        if len(out)>=500:raise ValueError('จำกัดครั้งละ 500 แปลง')
        out.append(item)
    if not out:raise ValueError('ไม่พบขอบแปลงปิดในไฟล์')
    return out

def survey_crs(crs):
    """Use horizontal coordinates only and avoid user-specified datum grid files."""
    if (crs.is_bound and 'PARAMETERFILE[' in crs.to_wkt().upper()) or not (crs.is_geographic or crs.is_projected):
        raise ValueError('แปลงระบบพิกัดเป็น WGS84 หรือระบบฉายมาตรฐานก่อนนำเข้า')
    return crs

def projection(origin):
    if not isinstance(origin,(tuple,list)) or len(origin)!=2 or any(type(v) not in (int,float) for v in origin):
        raise ValueError('ตรวจพิกัด WGS84')
    lon,lat=origin
    if not (-180<=lon<=180 and -89<lat<89): raise ValueError('ตรวจพิกัด WGS84')
    return CRS.from_proj4(f'+proj=aeqd +lat_0={lat} +lon_0={lon} +datum=WGS84 +units=m')

def parcel(shell,holes=(),geographic=False,origin=None):
    def validate(r):
        if not 3<=len(r)<=1501: raise ValueError('ต้องมี 3–1,500 มุมต่อแนวเขต')
        pts=[[float(x),float(y)] for x,y,*_ in r]
        if pts[0]==pts[-1]:pts.pop()
        if not 3<=len(pts)<=1500 or any(not (-1e8<=x<=1e8 and -1e8<=y<=1e8) for x,y in pts):
            raise ValueError('ตรวจพิกัดและจำนวนมุม')
        if geographic and any(abs(x)>180 or abs(y)>=90 for x,y in pts):
            raise ValueError('ตรวจพิกัดลองจิจูดและละติจูด WGS84')
        return pts
    if len(holes)>100 or sum(map(len,holes))>20000:raise ValueError('เขตห้ามวางเกินขนาด')
    xy=validate(shell)
    holes=[validate(r) for r in holes]
    info={}
    if geographic:
        origin=origin or xy[0]
        project=Transformer.from_crs(4326,projection(origin),always_xy=True)
        def convert(r):return [project.transform(x,y,errcheck=True) for x,y,*_ in r]
        xy=convert(xy)
        holes=[convert(r) for r in holes]
        info=dict(origin=origin,lon=origin[0],lat=origin[1])
    poly=Polygon(xy,holes)
    if not poly.is_valid:raise ValueError('ตรวจสอบขอบแปลง '+explain_validity(poly))
    if not 1<poly.area<=5e7: raise ValueError('ตรวจหน่วยระยะและขนาดแปลง')
    return dict(polygon=list(poly.exterior.coords)[:-1],exclusions=[list(i.coords)[:-1] for i in poly.interiors],area=poly.area,**info)

@checked
def read_land(name,raw):
    ext=Path(name).suffix.lower()
    if ext in ('.kmz','.zip'):
        z=zipfile.ZipFile(io.BytesIO(raw))
        if len(z.infolist())>256 or sum(i.file_size for i in z.infolist())>40_000_000:raise ValueError('ไฟล์บีบอัดใหญ่เกินกำหนด')
        def names(suffix):return [i for i in z.namelist() if i.lower().endswith(suffix)]
        if ext=='.kmz':
            docs=names('.kml')
            primary=[n for n in docs if n.lower()=='doc.kml']
            if len(primary or docs)!=1:raise ValueError('เลือก KMZ ที่มี doc.kml หลักหนึ่งไฟล์')
            raw=z.read((primary or docs)[0])
            if not raw:raise ValueError('ไม่มี KML ในไฟล์')
            ext='.kml'
        else:
            import shapefile
            shp=names('.shp')
            if len(shp)!=1:raise ValueError('ZIP ต้องมี SHP หนึ่งชุด')
            prj=[n for n in names('.prj') if n[:-4].lower()==shp[0][:-4].lower()]
            if len(prj)!=1 or z.getinfo(prj[0]).file_size>65536:raise ValueError('ต้องมี PRJ ชื่อเดียวกับ SHP')
            t=Transformer.from_crs(survey_crs(CRS.from_wkt(z.read(prj[0]).decode('utf-8-sig'))),4326,always_xy=True)
            with shapefile.Reader(shp=io.BytesIO(z.read(shp[0]))) as reader:
                out=[]
                for shape in reader.iterShapes():
                    geom=shape.__geo_interface__
                    for rings in rings_of(geom):
                        if len(out)>=500:raise ValueError('จำกัดครั้งละ 500 แปลง')
                        xy=[[t.transform(x,y,errcheck=True) for x,y,*_ in r] for r in rings]
                        out.append(parcel(xy[0],xy[1:],True))
                return parcels(out)
    if ext=='.kml':
        def points(node):
            return [list(map(float,p.split(',')[:2])) for p in node.find('.//{*}coordinates').text.split()]
        root=ET.fromstring(raw,forbid_dtd=True)
        if any(q.tag.split('}')[-1]=='NetworkLink' for q in root.iter()):
            raise ValueError('ต้องฝังขอบแปลงไว้ใน KML โดยตรง')
        return parcels(parcel(points(q.find('{*}outerBoundaryIs')),[points(r) for r in q.findall('{*}innerBoundaryIs')],True) for q in root.iter() if q.tag.split('}')[-1]=='Polygon')
    if ext in ('.json','.geojson'):
        data=json.loads(raw)
        if 'parameters' in data:
            p=data['parameters']
            result=parcel(p.get('polygon') or data['geometry']['polygon'],p.get('exclusions',[]))
            if p.get('origin'):
                projection(p['origin'])
                result.update(origin=p['origin'],lon=p['origin'][0],lat=p['origin'][1])
            return [result]
        if data.get('crs') and not any(k in str(data['crs']).upper() for k in ('4326','CRS84')):
            raise ValueError('GeoJSON ต้องใช้ WGS84')
        return parcels(parcel(r[0],r[1:],True) for f in data.get('features',[data]) for r in rings_of(f.get('geometry',f)))
    if ext=='.dxf':
        import ezdxf
        doc=ezdxf.read(io.StringIO(raw.decode('utf8','replace')))
        factor={0:1,4:.001,5:.01,6:1}.get(doc.units)
        if not factor:raise ValueError('รองรับ DXF แบบเมตร ซม. และ มม. เท่านั้น')
        lines=doc.modelspace().query('LWPOLYLINE POLYLINE')
        out=[]
        for line in lines:
            if not line.is_closed:continue
            if len(out)>=500:raise ValueError('จำกัดครั้งละ 500 แปลง')
            if line.has_arc: raise ValueError('แปลงเส้นโค้งเป็นเส้นตรงก่อนนำเข้า')
            pts=line.vertices_in_wcs() if line.dxftype()=='LWPOLYLINE' else line.points_in_wcs()
            out.append(parcel([(v.x*factor,v.y*factor) for v in pts]))
        return parcels(out)
    if ext=='.csv':
        return [parcel(list(csv_rows(raw,'xy',1501)))]
    raise ValueError('ยังไม่รองรับไฟล์นี้')

def rings_of(g):
    if g['type']=='Polygon':return [g['coordinates']]
    if g['type']=='MultiPolygon':return g['coordinates']
    return []

@checked
def picture(name,raw):
    import cv2,numpy as np
    from PIL import Image,ImageOps
    if name.lower().endswith('.pdf'):
        import pypdfium2 as pdf
        with _pdf_lock, pdf.PdfDocument(raw) as doc:
            page=doc[0]
            if min(page.get_size())<=0:raise ValueError('ขนาดหน้า PDF ไม่ถูกต้อง')
            scale=min(3,2800/max(page.get_size()))
            im=page.render(scale=scale).to_pil().convert('RGB')
    else:
        pic=Image.open(io.BytesIO(raw),formats=('JPEG','PNG','WEBP'))
        if pic.width*pic.height>40_000_000:raise ValueError('รูปใหญ่เกิน 40 ล้านพิกเซล')
        im=ImageOps.exif_transpose(pic).convert('RGB')
    im.thumbnail((2600,2600))
    w,h=im.size
    mask=cv2.cvtColor(np.asarray(im),cv2.COLOR_RGB2GRAY)
    mask=cv2.threshold(mask,0,255,cv2.THRESH_BINARY_INV+cv2.THRESH_OTSU)[1]
    mask=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    found=[]
    for c in sorted(cv2.findContours(mask,cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE)[0],key=cv2.contourArea,reverse=True)[:100]:
        if not .012*w*h<cv2.contourArea(c)<.9*w*h:continue
        pts=cv2.approxPolyDP(c,.005*cv2.arcLength(c,True),True).reshape(-1,2)
        if 3<=len(pts)<65 and Polygon(pts).is_valid:
            if all(Polygon(pts).symmetric_difference(Polygon(p)).area>.005*w*h for p in found):found.append(pts.tolist())
        if len(found)>=8:break
    out=io.BytesIO();im.save(out,format='JPEG',quality=92)
    return dict(src='data:image/jpeg;base64,'+base64.b64encode(out.getvalue()).decode(),candidates=found)

@checked
def orthophoto(name,raw,p):
    """Reproject local 8-bit RGB(A) imagery to a north-up project-grid preview."""
    import numpy as np
    import rasterio
    from rasterio.enums import ColorInterp,Resampling
    from rasterio.features import geometry_mask
    from rasterio.transform import from_bounds
    from rasterio.warp import reproject
    from PIL import Image
    if Path(name).suffix.lower() not in ('.tif','.tiff') or raw[:4] not in (b'II*\0',b'MM\0*',b'II+\0',b'MM\0+'):
        raise ValueError('เลือกภาพ GeoTIFF แบบ RGB หรือ RGBA')
    if not p.get('origin') or not p.get('polygon'):
        raise ValueError('ต้องมีพิกัดอ้างอิงและขอบแปลงก่อนเปิดภาพถ่าย')
    target=projection(p['origin'])
    site=Polygon(parcel(p['polygon'])['polygon'])
    left,bottom,right,top=site.bounds
    edge=max(right-left,top-bottom)
    if edge>50000:raise ValueError('ตรวจขอบแปลงและหน่วยเมตร')
    pad=edge*.08
    bounds=[left-pad,bottom-pad,right+pad,top+pad]
    pixel=edge*1.16/1800
    width,height=[max(1,round((b-a)/pixel)) for a,b in zip(bounds[:2],bounds[2:])]
    grid=from_bounds(*bounds,width,height)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_PAM_ENABLED='NO',PROJ_NETWORK='OFF'),rasterio.io.MemoryFile(raw) as mem,mem.open(driver='GTiff') as src:
        rgb=(ColorInterp.red,ColorInterp.green,ColorInterp.blue)
        if (src.driver!='GTiff' or src.count not in (3,4) or
            src.colorinterp not in (rgb,rgb+(ColorInterp.alpha,)) or
            any(dtype!='uint8' for dtype in src.dtypes)):
            raise ValueError('ใช้ GeoTIFF RGB หรือ RGBA แบบ 8 บิตเท่านั้น')
        if src.width*src.height>16000000 or any(math.prod(shape)>16000000 for shape in src.block_shapes):
            raise ValueError('ภาพต้องไม่เกิน 16 ล้านพิกเซล')
        if not src.crs or src.transform.is_identity or src.transform.is_degenerate:
            raise ValueError('ตรวจระบบพิกัดและตำแหน่งภาพ GeoTIFF')
        crs=survey_crs(CRS.from_wkt(src.crs.to_wkt()))
        rgba=np.empty((4,src.height,src.width),dtype=np.uint8)
        src.read(out=rgba[:src.count])
        if src.count==3:
            rgba[3]=src.dataset_mask()
        elif src.nodata is not None:
            rgba[3]=np.minimum(rgba[3],src.dataset_mask())
        dst=np.zeros((4,height,width),dtype=np.uint8)
        # Explicit arrays and affine transforms keep datasets and auxiliaries
        # outside GDAL's warp source selection (no VRT, RPC or remote links).
        reproject(rgba,dst,src_transform=src.transform,src_crs=crs,src_alpha=4,
                  dst_transform=grid,dst_crs=target,dst_alpha=4,
                  resampling=Resampling.bilinear,warp_mem_limit=32,num_threads=1)
        inside=geometry_mask([site.__geo_interface__],(height,width),grid,invert=True,all_touched=True)
        if not np.any(dst[3][inside]):raise ValueError('ภาพไม่มีข้อมูลทับซ้อนขอบแปลง')
    image=Image.fromarray(np.moveaxis(dst,0,-1))
    for _ in range(8):
        out=io.BytesIO()
        image.save(out,format='PNG')
        if out.tell()<=1499982:
            return dict(src='data:image/png;base64,'+base64.b64encode(out.getvalue()).decode('ascii'),bounds=bounds)
        ratio=min(.85,math.sqrt(1400000/out.tell()))
        image=image.resize(tuple(max(1,int(size*ratio)) for size in image.size),Image.Resampling.LANCZOS)
    raise ValueError('ไม่สามารถย่อภาพให้ต่ำกว่า 2 MB')


@checked
def terrain(name,raw,p):
    import numpy as np
    ext=Path(name).suffix.lower()
    if ext=='.csv':
        pts=np.array(list(csv_rows(raw,'xyz',500000)))
    elif ext=='.las':
        import laspy
        with laspy.open(io.BytesIO(raw)) as f:
            if (f.header.point_count>2000000 or f.header.are_points_compressed or
                f.header.point_count*f.header.point_format.size+f.header.offset_to_point_data>len(raw)):
                raise ValueError('ตรวจขนาด LAS ไม่บีบอัด จำกัด 2 ล้านจุดต่อไฟล์')
            las=f.read()
            pts=las.xyz[las.classification==2]
            if len(pts)<3:raise ValueError('ต้องมีจุดพื้นดิน classification 2')
            crs=las.header.parse_crs()
            if crs:
                if not p.get('origin'):raise ValueError('ต้องมีพิกัดอ้างอิงแปลง')
                pts[:,0],pts[:,1]=Transformer.from_crs(survey_crs(crs),projection(p['origin']),always_xy=True).transform(pts[:,0],pts[:,1],errcheck=True)
    elif ext in ('.tif','.tiff'):
        import rasterio
        if not p.get('origin'):raise ValueError('ต้องมีพิกัดอ้างอิงแปลง')
        if raw[:4] not in (b'II*\0',b'MM\0*',b'II+\0',b'MM\0+'):raise ValueError('ไฟล์ไม่ใช่ TIFF')
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_PAM_ENABLED='NO',PROJ_NETWORK='OFF'),rasterio.io.MemoryFile(raw) as mem,mem.open(driver='GTiff') as src:
            if src.driver!='GTiff' or src.count!=1 or src.width*src.height>16000000:raise ValueError('ใช้ DEM GeoTIFF ช่องเดียวไม่เกิน 16 ล้านจุด')
            if not src.crs or math.prod(src.block_shapes[0])>16000000:raise ValueError('ตรวจระบบพิกัดและขนาดบล็อก GeoTIFF')
            t=Transformer.from_crs(projection(p['origin']),survey_crs(CRS.from_wkt(src.crs.to_wkt())),always_xy=True)
            x1,y1,x2,y2=Polygon(p['polygon']).bounds
            X,Y=np.meshgrid(np.linspace(x1,x2,60),np.linspace(y1,y2,60))
            points=list(zip(*t.transform(X.ravel(),Y.ravel(),errcheck=True)))
            uu,vv=zip(*points)
            rows,cols=rasterio.transform.rowcol(src.transform,uu,vv)
            valid=(rows>=0)&(cols>=0)&(rows<src.height)&(cols<src.width)
            pts=np.array([(x,y,float(z[0])*src.scales[0]+src.offsets[0])
                          for x,y,z in zip(X.ravel()[valid],Y.ravel()[valid],
                                           src.sample(np.asarray(points)[valid],masked=True))
                          if not np.ma.is_masked(z[0])])
    else:raise ValueError('เลือก CSV, LAS หรือ GeoTIFF')
    if len(pts)<3 or not np.isfinite(pts).all():raise ValueError('ตรวจสอบค่าระดับและพิกัด')
    if len(pts)>5000:
        # Preserve hull vertices so decimation does not shrink survey coverage.
        from scipy.spatial import ConvexHull
        hull=ConvexHull(pts[:,:2]).vertices
        if len(hull)>5000:raise ValueError('จุดขอบเขตระดับเกิน 5,000 จุด กรุณาลดความละเอียดก่อนนำเข้า')
        other=np.setdiff1d(np.arange(len(pts)),hull)
        pts=pts[np.r_[hull,other[np.linspace(0,len(other)-1,5000-len(hull),dtype=int)]]]
    return pts.tolist()

