import json
from pathlib import Path
import unittest
import numpy as np
import pvlib as pv
import opt_sun as engine
import weather_import

root=Path(__file__).parent

class SolarTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.archive=json.loads((root/'demo/data.json').read_text(encoding='utf8'))
        d=cls.archive[0]
        w=weather_import.pvgis((root/'checks/PVGIS-demo-14-101.json').read_bytes(),d['p'])
        cls.p=dict(d['p'],weather=engine.prepare(w['weather']))
        cls.g=d['g']

    def test_reference(self):
        for d in self.archive:
            p=dict(d['p'],weather=self.p['weather'])
            self.assertAlmostEqual(engine.simulate(dict(p,iam=0),d['g'])['annual'], d['s']['kwh'])
        ref=json.loads((root/'checks/yield-benchmark.json').read_text(encoding='utf8'))['results'][0]
        self.assertEqual((ref['tilt'],ref['pitch'],ref['kw']),(10,6,3276))
        self.assertLess(abs(engine.simulate(self.p,self.g)['annual']/1000/ref['pvwattsMWh']-1),.02)

    def test_tracking(self):
        for kind in ['single','step3','step5','step7','dual','eastwest','seasonal','north','west','east']:
            p=dict(self.p,kind=kind,shared=5,auxKw=.25)
            s=engine.simulate(p,self.g,True)
            json.dumps(s,allow_nan=False)
            self.assertAlmostEqual(s['annual'],s['gross']-s['motor']-2190)
            for key in ('seasonal','monthly','hourly'):
                self.assertAlmostEqual(s['annual'],sum(s[key]),places=5)
            if kind.startswith('step'):
                # Backtracking at high GCR need not reach the mechanical limits.
                available=set(np.linspace(-60,60,int(kind[-1])))
                self.assertLessEqual(set(s['angles']),available)
                free=engine.simulate(dict(p,backtrack=False),self.g,True)
                self.assertEqual(set(free['angles']),available)
            if kind=='seasonal':
                self.assertEqual(set(s['angles']),{5,10,25})
            if kind=='single':
                self.assertAlmostEqual(s['motor'],55*365*.02)
                self.assertEqual(s['annual'],engine.simulate(dict(p,rainWeight=.3),self.g)['annual'])
                z,a,*_=engine._sun(14,101,7,2025,60,('02-15','05-15','10-15'))
                angle=pv.tracking.singleaxis(z,a,axis_azimuth=0,max_angle=60,gcr=.8)['tracker_theta']
                np.testing.assert_allclose(s['angles'],np.where(s['stow'],0,np.nan_to_num(angle)),atol=1e-5)
                self.assertEqual(set(engine.simulate(dict(p,windStow=0),self.g,True)['angles']),{0})

    def test_solar_profile(self):
        s=engine.simulate(self.p,self.g,True)
        z,a,*_=engine._sun(14,101,7,2025,60,('02-15','05-15','10-15'))
        np.testing.assert_allclose(np.array(s['aoi'])[z<90],pv.irradiance.aoi(10,180,z,a)[z<90],atol=1e-5)
        i=9
        self.assertGreater(s['profile'][i],s['elevation'][i])
        expected=4.8*(np.cos(np.radians(10))+np.sin(np.radians(10))/np.tan(np.radians(s['profile'][i])))
        self.assertAlmostEqual(s['shadowPitch'][i],expected,places=4)
        self.assertGreater(engine.simulate(dict(self.p,bifaciality=70),self.g)['annual'],s['annual'])

    def test_leap_and_short_intervals(self):
        for step in (5,10,15,60):
            # Calendar/aggregation fixture only, not a high-resolution resource estimate.
            w=np.repeat(np.vstack((self.p['weather'],self.p['weather'][-24:])),60//step,axis=0)
            s=engine.simulate(dict(self.p,weather=w,year=2024),self.g,True)
            self.assertEqual(s['interval'],step)
            self.assertEqual(len(s['hourly']),8784)
            self.assertAlmostEqual(s['annual'],sum(s['hourly']),places=5)
        with self.assertRaises(ValueError):
            engine.simulate(dict(self.p,year=2024),self.g)
