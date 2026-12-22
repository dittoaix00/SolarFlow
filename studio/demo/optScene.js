import * as T from 'three'
import {timePicker} from './optTime'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'

const rad=Math.PI/180
const v=(...a)=>new T.Vector3(...a)
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
// Interpolate pvlib unit vectors rather than bearings to avoid 359°→0° jumps.
function solarVector(s,index){
  const direction=i=>{
    const a=s.sunAzimuth[i]*rad,e=s.elevation[i]*rad
    return v(Math.sin(a)*Math.cos(e), Math.sin(e), -Math.cos(a)*Math.cos(e))
  }
  const j=Math.floor(index),n=s.elevation.length
  return direction((j+n)%n).lerp(direction((j+1)%n),index-j).normalize()
}
function texture(n,paint){
  const cv=document.createElement('canvas')
  cv.width=cv.height=n
  paint(cv.getContext('2d'),n)
  const tex=new T.CanvasTexture(cv)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  return tex
}
function cells(ctx,n){
  ctx.fillStyle='#c3cfd6';ctx.fillRect(0,0,n,n)
  ctx.fillStyle='#192d41';ctx.fillRect(7,4,n-14,n-8)
  for(let i=0;i<6;i++)for(let j=0;j<24;j++){
    const x=10+i*82,y=5+j*20.9+(j>=12?2:0)
    ctx.fillStyle=['#254669','#1b385b','#203e61','#244064'][(i+3*j)%4]
    ctx.fillRect(x,y,80,20)
    ctx.fillStyle='#6686a6'
    for(let k=0;k<6;k++)ctx.fillRect(x+k*13+6,y,.8,20)
  }
}
export function scene(el,p,g,s){
  const canvas=document.createElement('canvas')
  let renderer
  try{
    renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  }catch{
    el.textContent='อุปกรณ์นี้เปิด WebGL 2 ไม่ได้ กรุณาเปิดการเร่งกราฟิกหรือกลับไปดูผัง 2D'
    return ()=>el.replaceChildren()
  }
  el.innerHTML=`<style>
    .sf3view{position:absolute;inset:0;overflow:hidden;background:#cedfdf;isolation:isolate}
    .sf3view canvas{display:block;width:100%;height:100%;touch-action:none}
    .sf3view .sf3bar{position:absolute;bottom:10px;left:50%;transform:translateX(-50%);display:grid;grid-template-columns:auto minmax(52px,1fr) auto auto;align-items:center;gap:5px 10px;width:min(430px,calc(100% - 20px));box-sizing:border-box;background:#fcfdfbf0;backdrop-filter:blur(18px);color:#192e2c;padding:9px 11px;border:1px solid white;border-radius:14px;font:inherit;font-weight:600;font-size:12px;line-height:1.35;font-variant-numeric:tabular-nums;box-shadow:0 3px 18px #192e2c19}
    .sf3view input{display:block;min-width:0;width:100%;height:24px;padding:0;border:0;margin:0;accent-color:#104f43}
    .sf3view .sf3bar button{color:#104f43;background:#e7ece5;padding:3px 7px;border:none;height:auto;font-size:12px;cursor:pointer;border-radius:6px}
    .sf3view .sf3note{grid-column:1/-1;font-size:11px;color:#526965;font-weight:500}
  </style><div class="sf3view"><div class="sf3bar">
    <output></output><input type="hidden" value="900"><output></output><button type="button">มุมเดิม</button>
    <output></output><input type="range" aria-label="วันที่" min="1" max="365" value="35"><output style="grid-column:span 2"></output>
    <span class="sf3note"></span>
  </div></div>`
  const host=el.querySelector('.sf3view'),[time,date]=host.querySelectorAll('input')
  const [clock,angle,month,mode]=host.querySelectorAll('output')
  host.prepend(canvas)
  const compass=document.createElement('div')
  compass.style.cssText='position:absolute;right:12px;top:12px;background:#fafdf1e8;border-radius:50%;width:42px;height:42px;text-align:center;color:#104f43;font:700 11px/14px sans-serif;pointer-events:none;box-shadow:0 1px 6px #192e2c20'
  compass.innerHTML='N<br><span style="color:#c35735;font-size:15px">▲</span><br>·'
  host.append(compass)
  const readout=document.createElement('div')
  readout.style.cssText='position:absolute;top:12px;left:12px;max-width:calc(100% - 86px);padding:6px 10px;background:#fcfdfbe6;border-radius:10px;color:#173e36;pointer-events:none;font-size:12px;font-variant-numeric:tabular-nums'
  host.append(readout)
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(42,1,.15,15000)
  const controls=new OrbitControls(cam,canvas)
  const X=g.polygon.map(a=>a[0]),Y=g.polygon.map(a=>a[1])
  const dx=Math.max(...X)-Math.min(...X),dy=Math.max(...Y)-Math.min(...Y)
  const ox=Math.min(...X)+dx/2,oy=Math.min(...Y)+dy/2,D=Math.max(dx,dy)
  const surf=g.civil?.surface,base=g.civil?.gradeOrigin?.[2]??0
  function ground(x,y){
    if(!surf)return 0
    const {bounds:[l,b,r,t],size:n,z}=surf
    const u=clamp((x-l)/(r-l),0,.999999)*(n-1),w=clamp((y-b)/(t-b),0,.999999)*(n-1)
    const i=Math.floor(u),j=Math.floor(w),k=j*n+i
    const values=[z[k],z[k+1],z[k+n],z[k+n+1]]
    const fill=values.find(a=>a!=null)??base
    const [A,B,C,F]=values.map(a=>a??fill)
    return T.MathUtils.lerp(T.MathUtils.lerp(A,B,u-i),T.MathUtils.lerp(C,F,u-i),w-j)-base
  }
  const point=([x,y],h=0)=>v(x-ox,ground(x,y)+h,oy-y)
  const newMat=(color,opts={})=>new T.MeshStandardMaterial({color,...opts})
  const white=newMat(0xedece3),steel=newMat(0x89969a),iron=newMat(0x354544)
  const cube=new T.BoxGeometry(),dummy=new T.Object3D()
  function batch(geometry,mat,n,cast=true){
    const mesh=new T.InstancedMesh(geometry,mat,n)
    mesh.castShadow=cast;mesh.receiveShadow=true;mesh.count=0;mesh.frustumCulled=false
    scene.add(mesh)
    return mesh
  }
  function put(mesh,pos,scale,yaw=0,tilt=0,color=null){
    dummy.position.copy(pos);dummy.scale.set(...scale)
    dummy.rotation.set(tilt,yaw,0,'YXZ');dummy.updateMatrix()
    mesh.setMatrixAt(mesh.count,dummy.matrix)
    if(color!=null)mesh.setColorAt(mesh.count,new T.Color(color))
    mesh.count++
  }
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1))
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  const haze=0xd9e6ea
  scene.background=new T.Color(haze);scene.fog=new T.FogExp2(haze,.157/D)
  cam.far=50*D
  const light=new T.DirectionalLight(0xffefcf,2.5),ambient=new T.HemisphereLight(0xe0f0ff,0xb5b69b,1.6)
  scene.add(light,ambient)
  light.castShadow=true
  const reach=D*.8
  Object.assign(light.shadow.camera,{left:-reach,right:reach,bottom:-reach,top:reach,near:D*.1,far:D*4})
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.mapSize.set(2048,2048);light.shadow.bias=-.00008;light.shadow.normalBias=.045
  renderer.shadowMap.autoUpdate=false
  let seed=73129
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const side=2.5*D
  const terrain=texture(3072,(c,n)=>{
    c.fillStyle='#8c9b67';c.fillRect(0,0,n,n)
    const k=n/side
    c.translate(n/2,n/2);c.scale(k,-k)
    function path(points,color){
      c.beginPath();for(const [x,y] of points)c.lineTo(x-ox,y-oy)
      c.closePath();c.fillStyle=color;c.fill()
    }
    path(g.polygon,'#a0ae72')
    for(const e of p.exclusions||[])path(e,'#ab926e')
    for(let i=0;i<85000;i++){
      c.fillStyle=i%2?'#3d552619':'#eee5af24'
      c.fillRect((rand()-.5)*side,(rand()-.5)*side,rand()*8/k,rand()*4/k)
    }
    path(g.roadPoly,'#939592');c.save();c.clip()
    const tx=g.rotation*rad
    c.rotate(tx)
    const local=g.roadPoly.map(([x,y])=>(x-ox)*Math.cos(tx)+(y-oy)*Math.sin(tx))
    const a=Math.min(...local),b=Math.max(...local)
    const drain=g.civil.drainWidth||0
    c.fillStyle='#637f84'
    for(const x of [a,b-drain])c.fillRect(x,-D,drain,2*D)
    c.fillStyle='#deddd5'
    for(const x of [a+drain+.2,b-drain-.32])c.fillRect(x,-D,.12,2*D)
    for(let i=-D;i<D;i+=6)c.fillRect((a+b)/2-.08,i,.16,3)
    c.restore()
    path(g.pad,'#c9c3b2')
  })
  const plane=new T.PlaneGeometry(side,side,surf?240:1,surf?240:1)
  plane.rotateX(-Math.PI/2)
  const positions=plane.attributes.position
  for(let i=0;i<positions.count;i++)positions.setY(i,ground(positions.getX(i)+ox,oy-positions.getZ(i)))
  plane.computeVertexNormals()
  const lawn=new T.Mesh(plane,newMat(0xffffff,{map:terrain}))
  lawn.receiveShadow=true;scene.add(lawn)
  const far=new T.Mesh(new T.PlaneGeometry(D*40,D*40),newMat(0x8c9b67))
  far.rotation.x=-Math.PI/2;far.position.y=Math.min(0,(g.civil?.elevationMin??base)-base)-.6;scene.add(far)
  // Decorative perimeter vegetation outside the parcel bounding rectangle.
  const trunks=batch(cube,iron,130),trees=batch(new T.DodecahedronGeometry(1,0),newMat(0xffffff,{flatShading:true}),520)
  for(let i=0;i<130;i++){
    let x=(rand()-.5)*D*2,y=(rand()-.5)*D*2
    if(Math.abs(x)<dx/2+6&&Math.abs(y)<dy/2+6)continue
    const size=1.4+rand()*2.3,q=point([x+ox,y+oy])
    put(trunks,q.clone().add(v(0,size,0)),[.28,size*2,.28])
    for(let j=0;j<4;j++)put(trees,q.clone().add(v(Math.sin(j*2)*size*.7,size*(1.2+j*.28),Math.cos(j*2)*size*.6)),
      [size*.82,size,size*.85],rand()*6,.2,[0x506e3c,0x607d43,0x748d48,0x829748][j])
  }
  const yaw=g.rotation*rad,rows=p.rows??2,cols=p.cols??10,landscape=p.orientation==='landscape'
  const mw=g.tableWidth/cols,mh=g.tableLength/rows
  const dual=g.kind==='dual',paired=g.kind==='eastwest',moving=dual||g.kind==='single'||g.kind.startsWith('step')
  const perFace=paired?rows/2:rows
  const moduleMap=texture(512,cells)
  if(landscape){moduleMap.center.set(.5,.5);moduleMap.rotation=Math.PI/2}
  const ns=g.racks.length,detailed=ns*rows*cols<=80000
  if(!detailed){
    moduleMap.wrapS=moduleMap.wrapT=T.RepeatWrapping
    moduleMap.repeat.set(landscape?perFace:cols,landscape?cols:perFace)
  }
  const panels=batch(cube,newMat(0xffffff,{map:moduleMap,metalness:.09,roughness:.31}),detailed?ns*rows*cols:ns*(paired?2:1))
  const posts=batch(cube,steel,ns*3+32)
  const centre=r=>[(r[0][0]+r[2][0])/2,(r[0][1]+r[2][1])/2]
  const east=v(Math.cos(yaw),0,-Math.sin(yaw)),south=v(Math.sin(yaw),0,Math.cos(yaw))
  // Open both ends of the service road. Posts and rails are illustrative.
  const xs=g.roadPoly.map(a=>point(a).dot(east))
  const left=Math.min(...xs),right=Math.max(...xs)
  const increment=Math.max(2.8,g.civil.fence/5000)
  const fence=batch(cube,iron,Math.ceil(g.civil.fence/increment)+g.polygon.length)
  const rails=[]
  g.polygon.forEach(([x,y],i)=>{
    const [u,w]=g.polygon[(i+1)%g.polygon.length]
    const n=Math.ceil(Math.hypot(u-x,w-y)/increment)
    const at=j=>point([x+(u-x)*j/n,y+(w-y)*j/n])
    for(let j=0;j<n;j++){
      const a=at(j),b=at(j+1),r=a.dot(east),q=b.dot(east)
      if(r>left&&r<right)continue
      put(fence,a.clone().add(v(0,.85,0)),[.085,1.7,.085])
      if(Math.max(r,q)>left&&Math.min(r,q)<right)continue
      for(const h of [.4,1,1.6])rails.push(a.x,a.y+h,a.z,b.x,b.y+h,b.z)
    }
  })
  const wires=new T.BufferGeometry()
  wires.setAttribute('position',new T.Float32BufferAttribute(rails,3))
  scene.add(new T.LineSegments(wires,new T.LineBasicMaterial({color:0x3d5040,transparent:true,opacity:.48})))
  const height=g.axisHeight+(paired?g.heightDiff:0)
  const hubs=g.racks.map(r=>{
    const q=point(centre(r),height)
    for(const f of dual?[0]:[-.32,.32]){
      const leg=q.clone().addScaledVector(east,g.tableWidth*f),h=Math.max(.15,leg.y-ground(leg.x+ox,oy-leg.z))
      leg.y-=h/2
      put(posts,leg,[.14,h,.14],yaw)
    }
    if(!dual)put(posts,q.clone().add(v(0,-.11,0)),[g.tableWidth*.94,.16,.18],yaw)
    return q
  })
  let lastYaw,lastTilt
  function setTilt(t,az){
    if(lastYaw===az&&lastTilt===t)return
    lastYaw=az;lastTilt=t
    panels.count=0
    for(const a of paired?[yaw,yaw+Math.PI]:[az]){
      const along=v(Math.cos(a),0,-Math.sin(a))
      const slope=v(Math.sin(a)*Math.cos(t),-Math.sin(t),Math.cos(a)*Math.cos(t))
      for(const hub of hubs){
        const mid=paired?hub.clone().addScaledVector(slope,perFace*mh/2):hub
        if(!detailed){put(panels,mid,[g.tableWidth,.08,perFace*mh],a,t);continue}
        for(let j=0;j<perFace;j++)for(let i=0;i<cols;i++){
          const q=mid.clone().addScaledVector(along,(i-(cols-1)/2)*mw).addScaledVector(slope,(j-(perFace-1)/2)*mh)
          put(panels,q,[mw-.012,.065,mh-.012],a,t)
        }
      }
    }
    panels.instanceMatrix.needsUpdate=true
  }
  const cabinets=batch(cube,white,8),dark=batch(cube,iron,48),pad=point(centre(g.pad))
  function part(mesh,x,h,z,w,d,l){
    const k=Math.sqrt(g.civil.padArea/120)
    put(mesh,pad.clone().addScaledVector(east,x*k).addScaledVector(south,z*k).add(v(0,h,0)),[w*k,d,l*k],yaw)
  }
  part(posts,0,.17,0,11.8,.35,9.8)
  part(cabinets,-1,1.75,-1,7,2.9,3.7);part(dark,-1,3.22,-1,7.4,.15,4)
  for(let j=0;j<4;j++){
    part(dark,-3.6+j*1.7,1.6,.9,1.44,2.4,.14)
    part(cabinets,-3.6+j*1.7,1.6,1,1.38,2.31,.09)
    for(let i=0;i<5;i++)part(dark,-3.6+j*1.7,2.05+i*.11,1.06,.97,.05,.06)
  }
  part(dark,4,1.4,0,1.65,2.2,3.9)
  for(let i=0;i<13;i++)part(posts,4,1.48,-1.8+i*.3,2,1.65,.08)
  const reset=()=>{
    const compact=host.clientHeight<500||cam.aspect<1.22
    controls.target.set(0,-D*(compact?.31:.18),0)
    cam.position.copy(v(.44,.93,1).normalize().multiplyScalar(D*(compact?2.36:1.88)/Math.min(1,cam.aspect)))
    controls.update()
  }
  controls.maxPolarAngle=Math.PI*.48;controls.minDistance=4;controls.maxDistance=D*5
  const paint=()=>{
    compass.style.transform='rotate('+controls.getAzimuthalAngle()+'rad)'
    renderer.render(scene,cam)
  }
  function updateSun(){
    const minutes=+time.value,day=+date.value
    const days=new Date(Date.UTC(s.year,1,29)).getUTCDate()===29?366:365
    const pos=(day-1+minutes/1440)*s.elevation.length/days
    const idx=clamp(Math.floor(pos+1e-9),0,s.elevation.length-1)
    const sun=solarVector(s,pos-.5),deg=Math.asin(sun.y)/rad
    const bearing=(Math.atan2(sun.x,-sun.z)/rad+360)%360
    light.position.copy(sun).multiplyScalar(2*D)
    const high=clamp(sun.y*3,0,1)
    light.color.setHex(0xffb26d).lerp(new T.Color(0xfff2df),high)
    light.intensity=sun.y>0?2.5*Math.min(1,sun.y*6):0
    ambient.intensity=.45+1.2*clamp((sun.y+.08)*4,0,1)
    scene.background.setHex(0x52647b).lerp(new T.Color(haze),clamp((sun.y+.09)*4,0,1))
    scene.fog.color.copy(scene.background)
    clock.textContent=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
    month.textContent=new Date(Date.UTC(s.year,0,day)).toLocaleDateString('th-TH',{day:'numeric',month:'short',timeZone:'UTC'})
    angle.textContent=deg>0?'สูง '+Math.round(deg)+'°':'ลับฟ้า'
    let tilt=s.angles[idx],dir=s.directions[idx]
    const wind=moving&&s.stow?.[idx],limit=p.maxAngle??60
    if(moving&&!wind){
      if(deg<=0){
        tilt=p.stowAngle??0
        dir=dual?180:g.azimuth+(tilt<0?90:-90)
      }else if(dual){
        tilt=Math.min(limit,90-deg);dir=bearing
      }else{
        let a=Math.atan2(sun.dot(south),sun.y)
        if(p.backtrack!==false)a-=Math.sign(a)*Math.acos(clamp(Math.cos(a)/g.gcr,0,1))
        tilt=clamp(a/rad,-limit,limit)
        if(g.kind.startsWith('step')&&limit){
          const step=2*limit/(Number(g.kind.slice(4))-1)
          tilt=step*Math.round(tilt/step)
        }
        dir=g.azimuth+(tilt<0?90:-90)
      }
    }
    setTilt(Math.abs(tilt)*rad,(180-dir)*rad)
    mode.textContent=(wind?'พักลม ':moving?'Tracker ':'เอียง ')+Math.abs(tilt).toFixed(1)+'°'
    readout.style.top='58px'
    readout.style.maxWidth='calc(100% - 24px)'
    const profile=Math.atan2(sun.y,Math.abs(Math.cos((bearing-dir)*rad)*Math.cos(deg*rad)))
    const shadow=g.tableLength*(Math.cos(tilt*rad)+Math.abs(Math.sin(tilt*rad))/Math.tan(profile))
    readout.textContent='☀ '+(deg>0?'ทิศ '+bearing.toFixed(1)+'° · สูง '+deg.toFixed(1)+'°':'ลับฟ้า')+' · '+mode.textContent+
      (deg>0&&!moving&&g.kind!=='eastwest'?' · โปรไฟล์ '+(profile/rad).toFixed(1)+'° · ไร้เงาขณะนี้ ≈ '+shadow.toFixed(2)+' ม.':'')
    renderer.shadowMap.needsUpdate=true;paint()
  }
  host.querySelector('.sf3note').textContent=(surf?'ผิวดินประมาณจาก XYZ':'พื้นราบสมมติ')+' · เงาและบริบทจำลอง · ลากหมุน จีบนิ้วซูม'
  const resize=()=>{
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()
    reset();paint()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  host.querySelector('button').onclick=reset
  time.oninput=date.oninput=updateSun
  const cleanup=timePicker(host,time,{...p,year:s.year})
  resize();updateSun()
  controls.addEventListener('change',paint)
  return ()=>{
    if(typeof cleanup==='function')cleanup()
    observer.disconnect();controls.dispose()
    scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();o.dispose?.()})
    renderer.dispose();renderer.forceContextLoss();el.replaceChildren()
  }
}

