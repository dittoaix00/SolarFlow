"""Bundle the same offline Python engines with pure-Python dependencies for Pyodide."""
import ast,zipfile,importlib.metadata as md
from pathlib import Path
root=Path(__file__).resolve().parent
docs=root.parent/'docs'
src=(root/'opt_server.py').read_text(encoding='utf8')
funcs=[ast.get_source_segment(src,node) for node in ast.parse(src).body if isinstance(node,ast.FunctionDef) and node.name in ('native','dumps','pvgis','store_weather')]
with zipfile.ZipFile(docs/'engine.zip','w',zipfile.ZIP_DEFLATED) as z:
    for name in 'opt_land opt_fin opt_search opt_sun power land routing intake weather_import browser_engine'.split():
        z.write(root/(name+'.py'),name+'.py')
    z.writestr('shared.py','\n'.join(funcs))
    z.write(root/'checks/PVGIS-demo-14-101.json','sample.json')
    for pkg in ('pvlib','defusedxml'):
        d=md.distribution(pkg)
        for f in d.files:
            if (str(f).startswith(pkg+'/') and f.suffix=='.py') or 'license' in f.name.lower() or f.name=='METADATA':
                z.write(d.locate_file(f),str(f))


import opt_search,opt_fin,json
(docs/'config.json').write_text(json.dumps(dict(defaults=opt_search.DEFAULT,fields=opt_fin.FIELDS,kinds=opt_search.KINDS),ensure_ascii=False),encoding='utf8')
