"""Unlevered site screening in constant baht. See opt_fin.md for conventions."""
from math import isfinite
from scipy.optimize import brentq
import numpy as np

FIELDS = {
    'seasonalStructure': ['เพิ่มโครงปรับฤดู (บาท/Wp)',0,0,10000],
    'seasonalLabor': ['แรงงานปรับฤดู (บาท/ปี)',0,0,1e10],
    'cost': ['ราคาฐานรวม (บาท/Wp) ถ้าแยกครบใส่ 0',22,0,10000],
    'panelCost': ['เพิ่มค่าแผง (บาท/Wp)',0,0,10000],
    'mountCost': ['เพิ่มค่าโครง (บาท/Wp)',0,0,10000],
    'inverterCost': ['เพิ่มค่าอินเวอร์เตอร์ (บาท/Wp)',0,0,10000],
    'installCost': ['เพิ่มค่าติดตั้ง (บาท/Wp)',0,0,10000],
    'trackerCost': ['เพิ่มโครงติดตาม (บาท/Wp)',3,0,10000],
    'motorCost': ['มอเตอร์ (บาท/ตัว)',10000,0,1e9],
    'gridCost': ['เพิ่มค่าเชื่อมระบบ (บาท)',0,0,1e13],
    'landCost': ['เพิ่มค่าที่ดิน (บาท)',0,0,1e13],
    'civilFixed': ['เพิ่มงานโยธา (บาท)',0,0,1e13],
    'electricalCost': ['เพิ่มงานไฟฟ้า (บาท)',0,0,1e13],
    'motorReplacement': ['เปลี่ยนมอเตอร์ (บาท/ตัว)',10000,0,1e9],
    'motorYear': ['รอบเปลี่ยนมอเตอร์ (ปี)',10,1,100],
    'replacementPct': ['เปลี่ยนอินเวอร์เตอร์ (% CAPEX)',5,0,100],
    'inverterYear': ['ปีเปลี่ยนอินเวอร์เตอร์ครั้งเดียว',13,1,100],
    'price': ['ขายไฟ (บาท/kWh)',2.5,0,10000],
    'discount': ['อัตราคิดลด (%)',7,0,100],
    'opexPct': ['บำรุงรักษา (% CAPEX/ปี)',1.5,0,100],
    'lifetime': ['อายุโครงการ (ปี)',25,1,60],
    'degradation': ['การเสื่อม (%/ปี)',.5,0,100],
    'financePct': ['ค่าจัดหาเงินครั้งแรก (%)',0,0,100],
    'taxPct': ['ภาษีเงินสดบวก (%)',0,0,100],
    'maxPayback': ['คืนทุนส่วนเพิ่มไม่เกิน (ปี)',10,0,100],
    'minGain': ['เพิ่มผลผลิต/ไร่ขั้นต่ำ (%)',0,0,1000],
    'minNPV': ['NPV ขั้นต่ำ (บาท)',0,-1e13,1e13],
    'maxLCOE': ['LCOE ไม่เกิน (บาท/kWh)',2.5,0,10000],
}
DEFAULT = {k:v[1] for k,v in FIELDS.items()}


def extra_cost(p):
    rows=p.get('extraCosts',[])
    if not isinstance(rows,list) or len(rows)>100:
        raise ValueError('เพิ่มค่าใช้จ่ายได้ไม่เกิน 100 รายการ')
    total=0
    for row in rows:
        if not isinstance(row,dict) or not isinstance(row.get('name'),str) or not 1<=len(row['name'].strip())<=80:
            raise ValueError('ตรวจชื่อค่าใช้จ่ายเพิ่มเติม')
        qty,unit=row.get('quantity'),row.get('price')
        if type(qty) not in (float,int) or type(unit) not in (float,int) or not (0<qty<=1e9 and 0<=unit<=1e13 and qty*unit<=1e13):
            raise ValueError('ตรวจจำนวนและราคาต่อหน่วย')
        total+=qty*unit
    return total

def capex(p,s):
    motors = s.get('motors',0)
    unit = (p.get('cost',22)+p.get('panelCost',0)+p.get('mountCost',0)
            +p.get('inverterCost',0)+p.get('installCost',0))
    if motors:
        unit += p.get('trackerCost',3)
    if p.get('kind')=='seasonal':
        unit += p.get('seasonalStructure',0)
    total = (s['dc']*1000*unit + motors*p.get('motorCost',10000)
             +p.get('gridCost',0)+p.get('landCost',0)+p.get('civilFixed',0)
             +p.get('electricalCost',0)+extra_cost(p))
    return total*(1+p.get('financePct',0)/100)


def _irr(flows):
    pos = [x>0 for x in flows if x]
    if not any(pos):
        return None
    if sum(a!=b for a,b in zip(pos,pos[1:])) == 1:
        def residual(rate):
            value = 0.
            for cf in reversed(flows):
                value = value/(1+rate)+cf
            return value
        lo = -.9999
        if residual(lo)<0:
            return None
        return 100*brentq(residual,lo,1+max(flows)/-flows[0])
    # Intermediate replacements may create several economically different roots.
    roots = np.polynomial.polynomial.polyroots(flows)
    valid = [z.real for z in roots if z.real>0 and abs(z.imag)<1e-8]
    if len(valid)==1:
        return float(100*(1/valid[0]-1))


def _case(v,s,capital,annual,*,energy=1,tariff=1,build=1,om=1,replace=1,fade=0,
          npv_only=False,ledger=False):
    c = capital*build
    op = (c*v['opexPct']*.01+v.get('extraLabor',0))*om
    motor_cost = s.get('motors',0)*v['motorReplacement']*replace
    price = v['price']*tariff
    tax = v['taxPct']*.01
    retention = max(0,1-(v['degradation']+fade)*.01)
    discount = 1/(1+v['discount']*.01)
    load = s.get('motor',0)+s.get('aux',0)
    gross = (annual+load)*energy
    pv_e = total_e = 0.
    pv_cost = c
    balance = npv = -c
    pb = dpb = None
    flows = [-c]
    rows = []
    factor = 1.
    for y in range(1,v['lifetime']+1):
        factor *= discount
        units = gross-load
        gross *= retention
        repl = motor_cost if y%v['motorYear']==0 and y<v['lifetime'] else 0.
        if y==v['inverterYear']:
            repl += c*v['replacementPct']*.01
        before = units*price-op-repl
        cash = before-max(0,before)*tax
        pv = cash*factor
        if not npv_only:
            if pb is None and balance<0<=balance+cash:
                pb = y-1-balance/cash
            if dpb is None and npv<0<=npv+pv:
                dpb = y-1-npv/pv
            balance += cash
            total_e += units
            pv_e += units*factor
            pv_cost += (op+repl)*factor
            flows.append(cash)
            if ledger:
                rows.append(dict(year=y,energy=units,revenue=units*price,opex=op,
                                 replacement=repl,tax=before-cash,cash=cash,discounted=pv))
        npv += pv
    if npv_only:
        return npv
    first = (annual+load)*energy-load
    out = dict(capex=c,opex=op,npv=npv,irr=_irr(flows),roi=100*balance/c,
               payback=pb,discountedPayback=dpb,lcoe=pv_cost/pv_e if pv_e>0 else None,
               revenue=first*price,cash=flows[1],annual=first,lifetimeEnergy=total_e,
               lifetimeCash=balance)
    if ledger:
        out['ledger'] = rows
    return out


CASES = {
    'Downside · ไฟ −15% ราคา −10% ทุน +20% O&M +25%': dict(energy=.85,tariff=.9,build=1.2,om=1.25),
    'Conservative · ไฟ −7% ราคา −5% ทุน +10% O&M +10%': dict(energy=.93,tariff=.95,build=1.1,om=1.1),
    'Base': {},
    'Optimistic · ไฟ +5% ราคา +5% ทุน −5% O&M −5%': dict(energy=1.05,tariff=1.05,build=.95,om=.95)
}


def finance(p,s,detail=False):
    v = {k:float(p.get(k,d)) for k,d in DEFAULT.items()}
    for k,x in v.items():
        label,_,low,high = FIELDS[k]
        if not low<=x<=high:
            raise ValueError(f'{label} ต้องอยู่ในช่วง {low}–{high}')
    for k in ('lifetime','motorYear','inverterYear'):
        if not v[k].is_integer():
            raise ValueError(FIELDS[k][0]+' ต้องเป็นจำนวนเต็ม')
        v[k] = int(v[k])
    v['kind']=p.get('kind')
    v['extraCosts']=p.get('extraCosts',[])
    v['extraLabor']=v['seasonalLabor'] if v['kind']=='seasonal' else 0
    capital = capex(v,s)
    if not isfinite(capital) or capital<=0 or not isfinite(s['annual']):
        raise ValueError('ต้องระบุต้นทุนโครงการเป็นบวกและผลผลิตที่คำนวณได้')
    args = (v,s,capital,s['annual'])
    out = _case(*args,ledger=detail)
    if not detail:
        out['conservative'] = _case(*args,npv_only=True,**list(CASES.values())[1])
        return out
    def scenario(name,options):
        return dict(name=name,adjustments=options,**_case(*args,ledger=True,**options))
    out['risk'] = [scenario(k,t) for k,t in CASES.items()]
    out['conservative'] = out['risk'][1]['npv']
    gross = s['annual']+s.get('motor',0)+s.get('aux',0)
    rainy = max(0,s['seasonal'][1])/gross if gross>0 else 0
    def reduce_points(fraction,points):
        return max(0,1-points/fraction) if fraction else 1
    tests = {
        'รังสีต่ำลง · สมมุติไฟ −10%': dict(energy=.90),
        'เมฆมากขึ้น · สมมุติไฟ −5%': dict(energy=.95),
        'เฉพาะฤดูฝน · ลด 10% ของไฟสุทธิฤดูฝน': dict(energy=1-.1*rainy),
        'ราคาขาย −10%': dict(tariff=.9),
        'CAPEX +10%': dict(build=1.1),
        'อัตรา OPEX +20%': dict(om=1.2),
        'ความพร้อม Tracker −5 จุด %': dict(energy=reduce_points(p.get('trackingAvailability',99),5) if s.get('motors') else 1),
        'ค่าเปลี่ยนมอเตอร์ +50%': dict(replace=1.5),
        'การเสื่อม +0.2 จุด %': dict(fade=.2),
        'จำกัดจ่ายไฟเพิ่ม 5 จุด %': dict(energy=reduce_points(100-p.get('curtailment',0),5)),
    }
    out['sensitivity'] = [scenario(k,t) for k,t in tests.items()]
    return out


def decision(p,s,f,base_s,base_f):
    """Compare year-one increments against the same parcel's fixed system."""
    cost = f['capex']-base_f['capex']
    benefit = (f['revenue']-base_f['revenue'])-(f['opex']-base_f['opex'])
    payback = max(0,cost)/benefit if benefit>0 else None
    gain = 100*(s['annual']/base_s['annual']-1) if base_s['annual']>0 else None
    reasons = []
    if payback is None:
        reasons.append('ผลประโยชน์ส่วนเพิ่มไม่เป็นบวก')
    elif payback>min(p.get('maxPayback',10),p.get('lifetime',25)):
        reasons.append('คืนทุนส่วนเพิ่มเกินเกณฑ์หรืออายุโครงการ')
    if gain is None or gain<p.get('minGain',0):
        reasons.append('ผลผลิตต่อไร่เพิ่มไม่ถึงเกณฑ์หรือฐานไม่เป็นบวก')
    if f['npv']<p.get('minNPV',0) or f['npv']<=base_f['npv']:
        reasons.append('NPV ต่ำกว่าเกณฑ์หรือไม่ดีกว่าแบบคงที่')
    if f['lcoe'] is None or f['lcoe']>p.get('maxLCOE',2.5):
        reasons.append('LCOE เกินเกณฑ์หรือไม่มีไฟสุทธิ')
    return dict(go=not reasons,reasons=reasons,gain=gain,incrementalCapex=cost,
                incrementalBenefit=benefit,incrementalPayback=payback)

