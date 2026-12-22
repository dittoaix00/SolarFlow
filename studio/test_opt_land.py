import json, math, unittest
from shapely import Polygon, union_all
from opt_land import layout, truncate


class Layout(unittest.TestCase):
    def test_baseline(self):
        for pitch,n in [(6,273),(7,237),(8,205)]:
            g=layout(dict(pitch=pitch))
            self.assertEqual(len(g['racks']),n)
            self.assertAlmostEqual(g['clearGap'],pitch-4.8*math.cos(math.radians(10)))
            self.assertAlmostEqual(g['area'],26244)
            smaller=truncate(g,15)
            self.assertEqual(len(smaller['racks']),15)
            self.assertEqual(len(g['tables']),n)
            self.assertAlmostEqual(smaller['utilization'],g['utilization']*15/n)

    def test_constraints(self):
        for p in [dict(pitch=5.9),dict(kind='eastwest',rows=3),dict(kind='dual'),
                  dict(kind='single',mechanicalGap=1.3),dict(avoidSteep=True),
                  dict(avoidFlood=True, floodLevel=2)]:
            with self.assertRaises(ValueError):
                layout(p)

    def test_placements(self):
        for k in ('south','north','east','west','eastwest','custom','seasonal',
                  'single','step3','step5','step7','dual'):
            with self.subTest(k=k):
                p=dict(kind=k,cols=4,pitch=8,padArea=173,drainWidth=.7,
                       azimuth=153 if k=='custom' else 180)
                g=layout(p)
                self.assertEqual(layout(dict(p,fast=True))['racks'],g['racks'])
                json.dumps(g,allow_nan=False)
                site=Polygon(g['polygon']).buffer(-7.999999)
                racks=[Polygon(r) for r in g['racks']]
                all_racks=union_all(racks)
                self.assertAlmostEqual(all_racks.area,g['civil']['rackArea'])
                self.assertAlmostEqual(Polygon(g['pad']).area,173)
                self.assertTrue(site.covers(all_racks))
                for key in ('roadPoly','pad'):
                    self.assertLess(all_racks.intersection(Polygon(g[key])).area,1e-6)
                if k=='eastwest':
                    a,b=g['faces'][0]
                    self.assertEqual(a[3],b[0])
                    self.assertGreater(a[0][0],b[3][0])
                    self.assertGreater(a[3][2],a[0][2])

    def test_exclusions(self):
        zone=[[25,30],[44,30],[44,50],[25,50]]
        g=layout(dict(exclusions=[zone],panelWidth=1.1,panelLength=2))
        self.assertAlmostEqual(g['width'],11)
        for r in g['racks']:
            self.assertEqual(Polygon(r).intersection(Polygon(zone)).area,0)
