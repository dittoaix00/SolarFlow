"""Local-standard-time net AC model. See opt_sun.md for assumptions."""
import calendar
from datetime import timezone,timedelta,datetime
from functools import lru_cache
from math import ceil
import numpy as np
import pandas as pd
import pvlib as pv
import power

DEFAULTS=dict(summerStart='02-15',rainStart='05-15',winterStart='10-15',
    summerTilt=5,rainTilt=10,winterTilt=25,maxAngle=60,backtrack=True,
    windStow=18,stowAngle=0,shared=1,motorWh=20,auxKw=0,trackingAvailability=99,
    downtime=0,availability=99,curtailment=0,albedo=.2,bifaciality=0,iam=.05,
    soiling=3,mismatch=2,dcLoss=1.5,acLoss=.5,inverterEfficiency=97,powerCoeff=-.35)

def prepare(weather):
    """Validate once per upload. Return immutable N×5 float64 ndarray."""
    if weather is None or len(weather) not in [d*1440//m for d in (365,366) for m in (5,10,15,60)]:
        raise ValueError('ต้องใช้อากาศครบปี ที่ช่วง 5, 10, 15 หรือ 60 นาที')
    keys=('ghi','dni','dhi','temp_air','wind_speed')
    if isinstance(weather[0],dict):
        weather=[[r[k] for k in keys] for r in weather]
    a=np.array(weather,dtype=float)
    if a.shape!=(len(weather),5) or not ((a>=[0,0,0,-90,0]) & (a<=[1800,1600,1800,70,120])).all():
        raise ValueError('ตรวจช่วงข้อมูล GHI DNI DHI °C m/s')
    a.flags.writeable=False
    return a

@lru_cache(8)
def _sun(lat,lon,tz,year,step,starts):
    n=(365+calendar.isleap(year))*1440//step
    t=pd.date_range(f'{year}-01-01',periods=n,freq=f'{step}min',
        tz=timezone(timedelta(hours=tz)))+pd.Timedelta(minutes=step/2)
    z,az=pv.solarposition.get_solarposition(t,lat,lon,altitude=0)[['apparent_zenith','azimuth']].to_numpy().T
    a,b,c=[datetime.strptime(f'{year}-{day}','%Y-%m-%d').timetuple().tm_yday for day in starts]
    if not a<b<c:
        raise ValueError('เรียงวันแรกของฤดู ร้อน ฝน หนาว ในปีเดียวกัน')
    day=t.day_of_year.to_numpy()
    season=np.select([(a<=day)&(day<b),(b<=day)&(day<c)],[0,1],default=2)
    return z,az,np.maximum(0,np.cos(np.radians(z))),season,t.month.to_numpy()-1

def _surface(p,kind,z,az,season,wind,gcr):
    axis=p.get('azimuth',180)-180
    if kind=='seasonal':
        return np.choose(season,[p['summerTilt'],p['rainTilt'],p['winterTilt']]),axis+180
    if kind in ('single','step3','step5','step7','dual'):
        limit=p['maxAngle']
        stow=(wind>=p['windStow'])|(z>=90)
        if kind=='dual':
            return np.where(stow,abs(p['stowAngle']),np.minimum(z,limit)),np.where(stow,180,az)
        rotation=pv.tracking.singleaxis(z,az,axis_azimuth=axis,max_angle=limit,
                    backtrack=p['backtrack'],gcr=min(1,gcr))['tracker_theta']
        if kind.startswith('step'):
            delta=2*limit/(int(kind[-1])-1)
            rotation=delta*np.rint(rotation/delta)
        rotation=np.where(stow,p['stowAngle'],rotation)
        return rotation,(axis+np.where(rotation>=0,90,270))%360
    facing={'south':180,'east':90,'north':0,'west':270,'eastwest':90,'custom':axis+180}
    return p.get('tilt',10),facing[kind]

def simulate(p,g,detail=False):
    p={**DEFAULTS,**p}
    kind=p.get('kind','south')
    active=kind in ('single','step3','step5','step7','dual')
    paired=kind=='eastwest'
    for key in ('availability','trackingAvailability','downtime','curtailment','inverterEfficiency',
                'dcLoss','acLoss','soiling','mismatch','bifaciality'):
        power._num(p,key,0,0,100)
    for key in ('iam','albedo'):
        power._num(p,key,0,0,1)
    for key in ('motorWh','auxKw','windStow'):
        power._num(p,key,0)
    limit=power._num(p,'maxAngle',60,.1,90)
    power._num(p,'stowAngle',0,-limit,limit)
    if p['shared']<1 or int(p['shared'])!=p['shared']:
        raise ValueError('จำนวนโต๊ะต่อมอเตอร์ต้องเป็นจำนวนเต็มบวก')
    weather=p.get('weather')
    if not isinstance(weather,np.ndarray) or weather.flags.writeable:
        weather=prepare(weather)
    n=len(weather)
    step=int(p.get('interval',round(525600/n)))
    year=int(p.get('year',2024 if n*step==527040 else 2025))
    if step not in (60,15,10,5) or n*step!=(365+calendar.isleap(year))*1440:
        raise ValueError('จำนวนแถวไม่ตรงกับปีและความละเอียดเวลา')
    z,az,up,season,month=_sun(power._num(p,'lat',14,-90,90),power._num(p,'lon',101,-180,180),
        power._num(p,'tz',7,-12,14),year,step,tuple(p[s+'Start'] for s in ('summer','rain','winter')))
    ghi,dni,dhi,temp,wind=weather.T
    rows,cols=int(p.get('rows',2)),int(p.get('cols',10))
    count=len(g['tables'])
    panels=rows*cols*count
    wp=power._num(p,'wp',600,1,2000)
    warnings=[]
    spec={**p.get('equipment',{}),'powerCoeff':p['powerCoeff'],'inverterEfficiency':p['inverterEfficiency']}
    e=power._electrical(dict(p,equipment=spec),g,panels,wp,power._num(p,'ratio',1.25,.1,5),not detail,warnings)
    if not e['valid']:
        raise ValueError('จัดสตริงไม่ได้')
    dc=(panels-e['spares'])*wp/1000
    pitch=power._num(p,'pitch',6,.01,1000)
    length=rows*(p.get('panelLength',2.4) if p.get('orientation','portrait')=='portrait' else p.get('panelWidth',1.134))
    gcr=length/pitch
    rotation,facing=_surface(p,kind,z,az,season,wind,gcr)
    tilt=np.abs(rotation)
    cos=np.cos(np.radians(tilt))
    sin=np.sin(np.radians(tilt))
    lateral=np.sin(np.radians(z))*np.cos(np.radians(az-facing))
    incidence=up*cos+lateral*sin
    day=up>0
    sky=dhi*(1+cos)/2
    ground=ghi*p['albedo']*(1-cos)/2
    mask=pv.shading.sky_diffuse_passias(pv.shading.masking_angle_passias(tilt,gcr/(2 if paired else 1)))
    def beam(c):
        return dni*np.maximum(0,c-p['iam']*(1-c))
    direct=beam(incidence)
    if paired:
        # Conserve available direct flux through horizontal aperture of each ridge.
        other=up*cos-lateral*sin
        direct=(direct+beam(other))/2
        intercept=(np.maximum(0,incidence)+np.maximum(0,other))/2
    else:
        intercept=np.maximum(0,incidence)
    fraction=np.minimum(1,up/(gcr*np.maximum(intercept,1e-10)))
    clear=np.where(day,direct+sky+ground,0)
    poa=np.where(day,direct*fraction+sky*(1-mask)+ground,0)
    rear=0
    if p['bifaciality']:
        # Infinite-sheds rear POA including view of partially shaded ground.
        if paired:
            raise ValueError('ยังไม่มีแบบจำลองรังสีด้านหลังสำหรับแผงหลังชนกัน')
        height=g.get('axisHeight',p.get('clearance',.8)+length*np.max(sin)/2)
        rear=np.zeros(n)
        for ix in np.array_split(np.flatnonzero(day),max(1,n//2000)):
            if len(ix)==0: continue
            rear[ix]=pv.bifacial.infinite_sheds.get_irradiance_poa(
                180-np.broadcast_to(tilt,n)[ix],(np.broadcast_to(facing,n)[ix]+180)%360,z[ix],az[ix],
                gcr,height,pitch,ghi[ix],dhi[ix],dni[ix],p['albedo'])['poa_global']
        rear*=p['bifaciality']/100
        clear+=rear
        poa+=rear
    tracker_up=p['trackingAvailability']/100*(1-p['downtime']/100) if active else 1
    scale=step/60*tracker_up*(1-p['acLoss']/100)*p['availability']/100
    efficiency=(1-p['mismatch']/100)*(1-p['dcLoss']/100)*p['inverterEfficiency']/100
    def convert(irr):
        cell=pv.temperature.faiman(irr,temp,wind)
        raw=pv.pvsystem.pvwatts_dc(irr*(1-p['soiling']/100),cell,dc,p['powerCoeff']/100)
        converted=np.maximum(raw*efficiency,0)
        limit=e['effectiveExportLimitKw']
        clipped=power._clip_by_unit(converted,e)
        delivery=clipped*scale
        if limit: delivery=np.minimum(delivery,limit*step/60)
        return delivery*(1-p['curtailment']/100),float((converted-clipped).sum()*step/60)
    potential,_=convert(clear)
    production,clip=convert(poa)
    shadow=potential-production
    motors=ceil(count/p['shared'])*(2 if kind=='dual' else 1) if active else 0
    motor=motors*p['motorWh']/1000*(n*step/1440)
    aux=p['auxKw']*n*step/60
    net=production-(motor+aux)/n
    def grouped(idx,values):
        return np.bincount(idx,weights=values).tolist()
    out=dict(annual=float(net.sum()),monthly=grouped(month,net),seasonal=grouped(season,net),
             seasonalShade=grouped(season,shadow),shade=float(100*shadow.sum()/max(1e-12,potential.sum())),
             dc=dc,ac=e['acKw'],motors=motors,motor=motor,aux=aux,spares=e['spares'],
             clipping=clip,gross=float(production.sum()),interval=step,year=year)
    if detail:
        profile=np.degrees(np.arctan2(up,np.abs(lateral)))
        def series(values):
            return np.broadcast_to(values,n).round(5).tolist()
        out.update(hourly=net.reshape(-1,60//step).sum(axis=1).tolist(),
                   poa=series(poa),angles=series(rotation),directions=series(facing),
                   stow=(wind>=p['windStow']).astype(int).tolist(),
                   elevation=series(90-z),sunAzimuth=series(az),profile=series(profile),
                   aoi=series(np.degrees(np.arccos(np.clip(incidence,-1,1)))),
                   shadowPitch=series(np.where(day,length*(cos+sin*np.abs(lateral)/np.maximum(1e-8,up)),0)),
                   electrical=e,warnings=warnings)
    return out
