import json
from pathlib import Path
import unittest

from opt_fin import finance, capex, decision, _irr

S = dict(dc=1,annual=1000,seasonal=[300,500,200],motors=0,motor=0,aux=0)


class Finance(unittest.TestCase):
    def test_custom_costs(self):
        p=dict(cost=10,financePct=5,extraCosts=[dict(name='Fence',quantity=2.5,price=400)])
        self.assertAlmostEqual(finance(p,S)['capex'],11550)
        p['extraCosts'][0]['quantity']=-1
        with self.assertRaises(ValueError):
            capex(p,S)

    def test_baseline_reference(self):
        cases = json.loads(Path(__file__).with_name('demo').joinpath('data.json').read_text(encoding='utf8'))
        self.assertEqual(len(cases),3)
        for d in cases:
            r = d['s']
            f = finance(d['p'],dict(dc=r['kw'],annual=r['kwh']))
            for k in ('irr','payback','npv','lcoe','capex'):
                self.assertAlmostEqual(f[k],r[k],places=5,msg=k)

    def test_hand(self):
        p = dict(cost=1,discount=10,degradation=0,lifetime=2,opexPct=0,price=.6)
        f = finance(p,S,True)
        self.assertAlmostEqual(f['npv'],600/1.1+600/1.21-1000)
        self.assertAlmostEqual(f['payback'],1000/600)
        self.assertAlmostEqual(f['discountedPayback'],1+(1000-600/1.1)/(600/1.21))
        self.assertAlmostEqual(f['lcoe'],1000/(1000/1.1+1000/1.21))
        self.assertEqual(f['lifetimeCash'],200)
        self.assertAlmostEqual(f['irr'],13.0662386,places=5)
        self.assertIsNone(_irr([-100,230,-132]))

    def test_motor_and_cost(self):
        s = dict(S,motors=2,motor=50,aux=50)
        p = dict(cost=0,panelCost=5,motorYear=2,lifetime=4,financePct=10,degradation=10,
                 inverterYear=2,taxPct=10,price=2,opexPct=0)
        f = finance(p,s,True)
        self.assertAlmostEqual(capex(p,s),28000*1.1)
        self.assertEqual(f['cash'],1800)
        self.assertEqual(f['ledger'][1]['energy'],890)
        self.assertEqual(f['ledger'][1]['replacement'],20000+f['capex']*.05)
        self.assertEqual(f['ledger'][3]['replacement'],0)
        self.assertEqual(f['conservative'],finance(p,s)['conservative'])
        self.assertEqual(f['risk'][2]['npv'],f['npv'])
        self.assertEqual(len(f['sensitivity']),10)
        self.assertEqual(f['sensitivity'][2]['annual'],950)
        json.dumps(f,allow_nan=False)

    def test_go(self):
        p = dict(price=5)
        f = finance(p,S)
        t = dict(S,annual=2000,motors=1)
        ft = finance(p,t)
        result = decision(p,t,ft,S,f)
        self.assertTrue(result['go'])
        self.assertAlmostEqual(result['incrementalPayback'],13000/(5000-195))
        for k,v in dict(minGain=150,maxLCOE=.1,maxPayback=1,minNPV=1e9).items():
            self.assertFalse(decision({k:v},t,ft,S,f)['go'])
        bad = decision(p,S,f,S,f)
        self.assertFalse(bad['go'])
        self.assertIsNone(bad['incrementalPayback'])

    def test_limits(self):
        for p in [dict(lifetime=0),dict(motorYear=1.5),dict(cost=0),dict(discount=-1)]:
            with self.assertRaises(ValueError):
                finance(p,S)
        f = finance(dict(price=0),S)
        for k in ('payback','discountedPayback','irr'):
            self.assertIsNone(f[k])

