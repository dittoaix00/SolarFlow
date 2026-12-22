from pathlib import Path
import json, unittest
import opt_search as opt
import opt_sun, weather_import

ROOT = Path(__file__).resolve().parent
Q = dict(pitches=[6,9,1],tilts=[10,10,1],azimuths=[190,190,1],
         tables=[[2,10],[2,4]],kinds=opt.KINDS,weights=[30,25,15,10,20])


def site():
    weather = weather_import.pvgis((ROOT/'checks/PVGIS-demo-14-101.json').read_bytes(),opt.DEFAULT)['weather']
    return opt.Site(weather=opt_sun.prepare(weather),params={})


class Search(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = site()
        cls.events = list(opt.search({},Q,cls.site))
        cls.final = cls.events[-1]

    def test_baselines(self):
        cases = json.loads((ROOT/'demo/data.json').read_text(encoding='utf8'))
        for case in cases:
            r = opt.evaluate(dict(pitch=case['p']['pitch']),self.site)
            self.assertEqual(r['tables'],len(case['g']['racks']))
            self.assertEqual(r['panels'],20*r['tables'])
            self.assertEqual(r['dc'],case['s']['kw'])
            # New physical model has different losses. Sanity gate, not calibration.
            self.assertLess(abs(r['annual']/case['s']['kwh']-1),.05)

    def test_sweep_and_replay(self):
        result = self.final
        self.assertEqual(len(opt.grid(5,9,.1)),41)
        self.assertEqual(len(opt.grid(5,30,1)),26)
        self.assertEqual(self.events[-2]['done'],96)
        items = result['items']
        self.assertEqual(len(items)+result['rejected'],96)
        self.assertEqual(set(r['kind'] for r in items),set(opt.KINDS))
        self.assertTrue(result['rejected'])
        for r in items:
            self.assertGreaterEqual(r['clearGap']+1e-7,opt.DEFAULT['gap'])
            self.assertAlmostEqual(r['annual'],sum(r['monthly']),places=5)
            self.assertAlmostEqual(r['annual'],sum(r['seasonal']),places=5)
            self.assertEqual(r['panels'],r['tables']*r['rows']*r['cols'])
            self.assertAlmostEqual(r['rai'],26244/1600)
        for kind in opt.KINDS:
            with self.subTest(kind=kind):
                r = next(v for v in items if v['kind']==kind)
                d = opt.evaluate({k:r[k] for k in opt.KEYS},self.site,detail=True)
                self.assertEqual(len(d['g']['racks']),r['tables'])
                self.assertAlmostEqual(sum(d['s']['hourly']),r['annual'],places=5)
                for k in ['dc','annual','capex','npv','shade','clearGap','panels']:
                    self.assertAlmostEqual(d['s'][k],r[k],places=5,msg=k)
                json.dumps(d,allow_nan=False)

    def test_ranking(self):
        items = self.final['items']
        winners = self.final['winners']
        self.assertEqual(items[winners['annual']]['annual'],max(r['annual'] for r in items))
        self.assertEqual(items[winners['lcoe']]['lcoe'],min(r['lcoe'] for r in items))
        eligible = [r for r in items if r['eligible']]
        self.assertTrue(eligible)
        for k in ['score','conservative','viable']:
            field = 'annual' if k=='viable' else k
            self.assertEqual(items[winners[k]][field],max(r[field] for r in eligible))
        for r in items:
            dominated = any(x['capex']<=r['capex'] and x['annual']>=r['annual'] and
                            (x['capex']<r['capex'] or x['annual']>r['annual']) for x in items)
            self.assertEqual(r['pareto'],not dominated)
            if 'decision' in r and not r['decision']['go']:
                self.assertFalse(r['eligible'])
        with self.assertRaises(ValueError):
            opt.rank(items,[0]*5,opt.DEFAULT)

    def test_limits(self):
        for kind in ('south','single'):
            p = dict(kind=kind,pitch=8,shared=3)
            # 100 tables, 1200 kWp
            cap = opt.evaluate(dict(p,comparison='capacity',capacity=1200),self.site)
            self.assertEqual(cap['dc'],1200)
            budget = opt.evaluate(dict(p,comparison='budget',budget=cap['capex']),self.site)
            self.assertEqual(budget['tables'],100)
            self.assertEqual(budget['capex'],cap['capex'])
            with self.assertRaises(ValueError):
                opt.evaluate(dict(p,comparison='capacity',capacity=1200,budget=cap['capex']-1),self.site)
        for p in (dict(comparison='capacity',capacity=1201),dict(comparison='budget',budget=1),
                  dict(pitch=5),dict(comparison='capacity')):
            with self.assertRaises(ValueError):
                opt.evaluate(p,self.site)

    def test_cache(self):
        a = opt.evaluate({},self.site)
        hits = opt.cached.cache_info().hits
        b = opt.evaluate(dict(price=1),self.site)
        self.assertGreater(opt.cached.cache_info().hits,hits)
        self.assertEqual(a['annual'],b['annual'])
        self.assertGreater(a['npv'],b['npv'])

