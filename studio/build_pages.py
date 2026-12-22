"""Build read-only Pages results from a full local run without any customer inputs."""
from pathlib import Path
import json
import opt_search as opt, opt_server as server
out=Path('../docs')
p,site,meta=server.parse({'p':{}})
q=json.loads(Path('checks/optimizer-run.json').read_text(encoding='utf8'))['q']
for result in opt.search(p,q,site): pass
items=result['items']
def key(x):return '_'.join(str(float(x[k])) if k!='kind' else x[k] for k in opt.KEYS)
baseline=[opt.evaluate(dict(p,pitch=d),site) for d in (6,7,8)]
selected=[items[i] for i in result['winners'].values() if i!=None]+baseline
for kind in q['kinds']:
    group=[x for x in items if x['kind']==kind]
    if group:selected.append(max(group,key=lambda x:x['npv']))
def save(name,obj): (out/name).write_text(server.dumps(obj),encoding='utf8')
files={}
for x in selected:
    ident=key(x)
    if ident in files:continue
    details=opt.evaluate({**p,**{k:x[k] for k in opt.KEYS}},site,True)
    assert abs(details['s']['annual']-x['annual'])<.01
    files[ident]=f'case-{len(files)}.json'
    save(files[ident],dict(details,meta=meta,baseline=baseline))
result['base']=dict(result['base'])
for x in items:
    for k in list(x):
        if k not in opt.KEYS+['annual','npv','lcoe','capex','shade','panels','pareto','motors','eligible','irr','payback','score','decision']:del x[k]
        elif type(x[k])==float:x[k]=round(x[k],6)
    if key(x) not in files:x.pop('decision',None)
save('results.json',dict(result,files=files,defaults=p,q=q))
print(len(files),len(items))
