export function plan(canvas,notify){
 const ctx=canvas.getContext('2d'),layers={heat:'',panels:true,boundary:true,electric:false,dimensions:true,usable:true,grid:true,terrain:false,ortho:true,drains:true}
 let incident=null,aerial=null,W,H,S,OX,OY,zoom=1,dx=0,dy=0,g,p,s,anchor=null,tool='pan',pts=[],selected=-1
 const to=([x,y])=>[OX+x*S,OY-y*S],from=([x,y])=>[(x-OX)/S,(OY-y)/S]
 function draw(){
 if(!g)return
 const d=Math.min(3,devicePixelRatio||1)
 W=canvas.clientWidth;H=canvas.clientHeight
 if(!W||!H)return
 canvas.width=W*d;canvas.height=H*d;ctx.setTransform(d,0,0,d,0,0)
 const xs=g.polygon.map(a=>a[0]),ys=g.polygon.map(a=>a[1]),L=Math.min(...xs),R=Math.max(...xs),B=Math.min(...ys),T=Math.max(...ys)
 const mobile=W<600
 S=zoom*Math.min((W-(mobile?80:170))/(R-L),(H-(mobile?130:215))/(T-B))
 S=Math.max(.01,S);OX=W/2-(L+R)*S/2+dx;OY=H/2+(B+T)*S/2+dy+(mobile?4:-4)
 function shape(a,fill,line,width=1,closed=true){
 ctx.beginPath();a.forEach((v,i)=>i?ctx.lineTo(...to(v)):ctx.moveTo(...to(v)));if(closed)ctx.closePath()
 if(fill){ctx.fillStyle=fill;ctx.fill()}if(line){ctx.lineWidth=width;ctx.strokeStyle=line;ctx.stroke()}
 }
 const seg=(a,b,color,w)=>shape([a,b],null,color,w,false)
 function dot(x,y,r,c){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()}
 function label(txt,x,y,angle=0,bg='#f9fcf3ed',color='#234c41'){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.font='650 '+(mobile?10:12)+'px "Manrope Variable", "Noto Sans Thai Variable", sans-serif'
 ctx.textAlign='center';ctx.textBaseline='middle'
 const w=ctx.measureText(txt).width+10;ctx.beginPath();ctx.roundRect(-w/2,-10,w,20,4);ctx.fillStyle=bg;ctx.fill();ctx.fillStyle=color;ctx.fillText(txt,0,0);ctx.restore()
 }
 ctx.fillStyle='#e5ebe4';ctx.fillRect(0,0,W,H)
 if(!p.polygon){
 let seed=124;const rand=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296)
 ctx.save();ctx.globalAlpha=.75
 for(let x=-5;x<6;x++)for(let y=-4;y<6;y++){
 let X=x*72-19,Y=y*54-17
 shape([[X,Y],[X+71,Y],[X+71,Y+53],[X,Y+53]],['#d8e4cf','#cdddbd','#e4e7d3','#dfe6d7','#d8e2cc'][Math.floor(rand()*5)])
 for(let i=0;i<22;i++)seg([X+i*3.2+1,Y+1],[X+i*3.2+1,Y+52],'#7f9b6515',Math.max(.5,.65*S))
 }
 const path=[[-200,-34],[70,-34],[155,-30],[182,-7],[188,111],[209,192],[350,270]]
 ctx.lineJoin='round'
 for(let [c,w] of [['#c4ccbb',11],['#fbfaf3',10],['#e7e6dc',.4]])shape(path,null,c,S*w,false)
 for(let j=0;j<1150;j++){
 let x=-180+rand()*520,y=-120+rand()*410,r=(.7+rand()*2.5)*S
 if(Math.min(Math.abs((x+19)%72),Math.abs((y+17)%54))>5||Math.abs(y+33)<7||Math.abs(x-186)<8)continue
 let [u,v]=to([x,y]);dot(u+2,v+3,r,'#6e86543a');dot(u,v,r,['#98b387','#abc399','#b6caa2','#a1bf93'][j%4])
 }
 ctx.restore()
 }
 if(layers.ortho&&aerial?.naturalWidth&&p.orthophoto){
 const [x,y,X,Y]=p.orthophoto.bounds
 ctx.drawImage(aerial,...to([x,Y]),(X-x)*S,(Y-y)*S)
 }
 if(layers.grid){
 const grid=10**Math.floor(Math.log10(140/S)),[a,b]=from([0,H]),[c,e]=from([W,0])
 for(let x=Math.floor(a/grid)*grid;x<c;x+=grid)seg([x,b],[x,e],'#24434014',.7)
 for(let y=Math.floor(b/grid)*grid;y<e;y+=grid)seg([a,y],[c,y],'#24434014',.7)
 }
 ctx.save();ctx.shadowColor='#223b302f';ctx.shadowBlur=13;ctx.shadowOffsetY=6;shape(g.polygon,aerial&&layers.ortho?'#cedeb844':'#cedeb8');ctx.restore()
 if(layers.usable)for(let a of g.usable)shape(a,aerial&&layers.ortho?'#b7cf9d44':'#b7cf9d')
 if(layers.terrain&&g.civil.surface){
 let {bounds:[x,y,x2,y2],size,z}=g.civil.surface,arr=z.flat(),samples=arr.filter(Number.isFinite),lo=Math.min(...samples),hi=Math.max(...samples)
 ctx.save();shape(g.polygon);ctx.clip()
 arr.forEach((v,i)=>{if(!Number.isFinite(v))return;ctx.fillStyle='hsl('+(196-165*(v-lo)/(hi-lo||1))+' 55% 62%)';ctx.fillRect(...to([x+i%size*(x2-x)/(size-1),y+Math.floor(i/size)*(y2-y)/(size-1)]),S*(x2-x)/(size-1)+1,-S*(y2-y)/(size-1)-1)});ctx.restore()
 }
 for(let a of p.exclusions||[])shape(a,'#ce6a477d','#ad4d2a',1.5)
 shape(g.roadPoly,'#f0ede1','#b2ac97')
 const a=g.racks[0],u=[(a[1][0]-a[0][0])/g.width,(a[1][1]-a[0][1])/g.width]
 function local(r,fn){
 ctx.save();ctx.translate(...to(r[0]));ctx.transform(u[0],-u[1],-u[1],-u[0],0,0);fn();ctx.restore()
 }
 // Infinite sheds assumes equal exposure for all racks. The fixed colour domain
 // compares cases without inventing irradiance differences between rows.
 const heat=layers.heat, poa=heat==='poa'
 const value=poa?incident:s.annual/(s.panels||g.racks.length*p.cols*p.rows)
 const max=poa?2400:1400
 const stops=['#2c3265','#206a8d','#269b8e','#8bc959','#ffdf4a']
 const level=Math.min(1,Math.max(0,value/max))*(stops.length-1)
 const base=Math.min(stops.length-2,Math.floor(level))
 const color=heat&&Number.isFinite(value)?'rgb('+[1,3,5].map(i=>{
   const channel=j=>parseInt(stops[j].slice(i,i+2),16)
   return Math.round(channel(base)+(level-base)*(channel(base+1)-channel(base)))
 }).join(',')+')':null
 if(layers.panels)g.racks.forEach((r,i)=>local(r,()=>{
 let w=g.width*S,h=g.depth*S
 if(p.kind==='dual'){
   // The square is reserved rotational clearance. Draw modules at rest.
   ctx.fillStyle='#284b3d22';ctx.fillRect(0,0,w,h)
   ctx.translate((w-g.tableWidth*S)/2,(h-g.tableLength*S)/2)
   w=g.tableWidth*S;h=g.tableLength*S
 }
 if(color){
   ctx.fillStyle=color;ctx.fillRect(0,0,w,h)
   ctx.strokeStyle=selected===i?'#fefefe':'#1c3b4359'
   ctx.lineWidth=selected===i?2:.6;ctx.strokeRect(0,0,w,h)
   if(h>25&&w>45){
     ctx.fillStyle='#ffffff66'
     for(let j=1;j<p.cols;j++)ctx.fillRect(w*j/p.cols,0,.5,h)
     for(let j=1;j<p.rows;j++)ctx.fillRect(0,h*j/p.rows,w,.5)
   }
   return
 }
 ctx.fillStyle='#26392c55';ctx.fillRect(.45*S,-.42*S,w,h)
 ctx.fillStyle=i===selected?'#ed9f33':i%7===0?'#244762':'#234666';ctx.fillRect(.1,.1,w-.2,h-.2)
 ctx.fillStyle='#42678b';ctx.fillRect(0,h*.52,w,h*.44)
 ctx.fillStyle='#b7cedccc'
 if(w>12){for(let j=0;j<=p.cols;j++)ctx.fillRect(w*j/p.cols,0,.45,h);for(let j=0;j<=p.rows;j++)ctx.fillRect(0,h*j/p.rows,w,.6)}
 }))
 shape(g.pad,'#f2b14f','#896529')
 let center=g.pad.reduce(([x,y],[a,b])=>[x+a/g.pad.length,y+b/g.pad.length],[0,0])
 let [px,py]=to(center);ctx.fillStyle='#fff8e6';ctx.fillRect(px-3*S,py-2*S,6*S,4*S)
 if(layers.drains)for(let d of g.civil.drains||[])shape(d.points,null,'#127da4',2,false)
 if(layers.electric){
 for(let r of s.electrical.routes)shape(r.points||[r.start,r.end],null,r.type==='AC'?'#ffbe42':'#fd8864bb',r.type==='AC'?2.2:1.2,false)
 for(let pt of s.electrical.inverterPoints||[]){dot(...to(pt),4.8,'#fff');dot(...to(pt),3.6,'#a84822')}
 for(let pt of s.electrical.transformerPoints||[]){dot(...to(pt),6,'#fff');dot(...to(pt),4.5,'#d78811')}
 }
 if(layers.boundary)shape(g.polygon,null,'#196350',2)
 if(layers.dimensions){
 let sign=Math.sign(g.polygon.reduce((v,[x,y],i)=>{let [a,b]=g.polygon[(i+1)%g.polygon.length];return v+x*b-y*a},0))
 g.polygon.forEach((a,i)=>{
 let b=g.polygon[(i+1)%g.polygon.length],[x,y]=to(a),[X,Y]=to(b),angle=Math.atan2(Y-y,X-x),dist=Math.hypot(X-x,Y-y)
 dot(x,y,3.1,'#105743');dot(x,y,1.6,'white')
 if(dist>61)label((dist/S).toFixed(1)+' m',(x+X)/2-sign*Math.sin(angle)*15,(y+Y)/2+sign*Math.cos(angle)*15,Math.abs(angle)>Math.PI/2?angle+Math.PI:angle)
 })
 }
 if(pts.length){
 shape(pts,tool==='exclude'?'#bd4f353a':null,'#c94c2a',2,tool==='exclude')
 for(let v of pts)dot(...to(v),4,'#bf552e')
 if(pts.length===2){let [a,b]=pts;label(Math.hypot(a[0]-b[0],a[1]-b[1]).toFixed(2)+' m',...to([(a[0]+b[0])/2,(a[1]+b[1])/2]))}
 }
 // Screen-space annotations remain legible while panning the site.
 ctx.save()
 const font='"Manrope Variable","Noto Sans Thai Variable",sans-serif'
 const card=(x,y,w,h)=>{
   ctx.fillStyle='#fcfefaf2';ctx.beginPath();ctx.roundRect(x,y,w,h,9);ctx.fill()
   ctx.fillStyle='#174d40';ctx.font='650 '+(mobile?10:11)+'px '+font
 }
 const left=mobile?8:18,top=mobile?54:67
 const north=W-left-16
 card(north-16,top,32,46)
 ctx.textAlign='center';ctx.fillText('N',north,top+15)
 ctx.beginPath();ctx.moveTo(north,top+18);ctx.lineTo(north+8,top+39)
 ctx.lineTo(north,top+35);ctx.lineTo(north-8,top+39);ctx.fill()
 ctx.textAlign='left'
 if(layers.dimensions&&Number.isFinite(p.pitch)){
   const gap=g.clearGap??(p.pitch-g.depth)
   const b=mobile?65:86,t=left+11
   card(left,top,b+(mobile?133:159),46)
   const start=t+b*g.depth/p.pitch, end=t+b
   ctx.fillStyle='#234666'
   ctx.fillRect(t,top+18,start-t,10);ctx.fillRect(end,top+18,7,10)
   const bar=(x1,x2,y,col)=>{
     ctx.fillStyle=col;ctx.fillRect(x1,y,x2-x1,1.5)
     for(let x of [x1,x2])ctx.fillRect(x,y-3,1.5,7)
   }
   bar(t,end,top+10,'#174d40');ctx.fillText('Pitch  '+p.pitch.toFixed(2)+' ม.',end+18,top+15)
   bar(start,end,top+35,gap+1e-8<p.gap?'#ad3718':'#087862')
   ctx.fillText('ช่องว่าง  '+gap.toFixed(2)+' ม.',end+18,top+37)
 }
 if(heat){
   const y=H-76,w=Math.min(mobile?193:275,W-left-125)
   card(left,y,w,68)
   ctx.fillText(color?(poa?'POA สุทธิ  ':'ไฟสุทธิ  ')+Math.round(value).toLocaleString('en-US')+
     (poa?' kWh/m²/ปี':' kWh/แผง/ปี'):'ไม่มีข้อมูล',left+9,y+16,w-18)
   ctx.fillText('เฉลี่ยทั้งผัง • ไม่แยกเงารายโต๊ะ',left+9,y+33,w-18)
   const x=left+21,end=left+w-48
   const gradient=ctx.createLinearGradient(x,0,end,0)
   stops.forEach((c,i)=>gradient.addColorStop(i/(stops.length-1),c))
   ctx.fillStyle=gradient;ctx.fillRect(x,y+45,end-x,9)
   ctx.fillStyle='#174d40';ctx.fillText('0',left+8,y+54);ctx.fillText(max+'+',end+5,y+54)
 }
 ctx.restore()
 let m=[.1,.2,.5,1,2,5,10,20,50,100,200,500,1000,2000].filter(n=>n*S<80).pop()||.1
 let y=H-(heat?104:mobile?18:33);ctx.fillStyle='#1e443a';ctx.fillRect(20,y,m*S,2);ctx.fillRect(20,y-4,2,6);ctx.fillRect(20+m*S,y-4,2,6);ctx.font='bold 11px Manrope Variable';ctx.fillText(m+' m',20,y-8)
 }
 function fit(){dx=dy=0;zoom=1;draw()}
 function scale(m,x=canvas.clientWidth/2,y=canvas.clientHeight/2){
 const z=Math.max(.5,Math.min(24,zoom*m))
 dx=(dx+W/2-x)*z/zoom+x-W/2;dy=(dy+H/2-y)*z/zoom+y-H/2;zoom=z;draw()
 }
 const fingers=new Map();let distance
 const location=e=>{const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
 canvas.onpointerdown=e=>{if(!g)return;canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,location(e));anchor=[...location(e),dx,dy];if(fingers.size===2){let [a,b]=[...fingers.values()];distance=Math.hypot(a[0]-b[0],a[1]-b[1]);anchor=null}}
 canvas.onpointermove=e=>{
 if(!fingers.has(e.pointerId))return
 let [x,y]=location(e);fingers.set(e.pointerId,[x,y])
 if(fingers.size===2){let [a,b]=[...fingers.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(distance&&d)scale(d/distance,(a[0]+b[0])/2,(a[1]+b[1])/2);distance=d}
 else if(anchor){dx=anchor[2]+x-anchor[0];dy=anchor[3]+y-anchor[1];draw()}
 }
 canvas.onpointerup=e=>{
 let [x,y]=location(e)
 if(anchor&&Math.hypot(x-anchor[0],y-anchor[1])<5){
 const point=from([x,y])
 if(tool==='pan'){
 selected=g.racks.findIndex(([a])=>{const [x,y]=[point[0]-a[0],point[1]-a[1]],b=g.racks[0],c=(b[1][0]-b[0][0])/g.width,d=(b[1][1]-b[0][1])/g.width;return x*c+y*d>=0&&x*c+y*d<=g.width&&y*c-x*d>=0&&y*c-x*d<=g.depth})
 if(selected>=0)notify('โต๊ะ '+(selected+1)+'  ·  '+(p.rows*p.cols)+' แผง  ·  '+(p.rows*p.cols*p.wp/1000).toFixed(2)+' kWp')
 }else{if(tool==='measure'&&pts.length===2)pts=[];pts.push(point)}
 draw()
 }
 anchor=null;fingers.delete(e.pointerId)
 }
 canvas.onpointercancel=e=>{anchor=null;fingers.delete(e.pointerId)}
 canvas.onwheel=e=>{e.preventDefault();scale(e.deltaY>0?.88:1.14,...location(e))}
 new ResizeObserver(draw).observe(canvas)
 return {layers,draw,fit,scale,set(data,q,reset){({g,s}=data);if(q.orthophoto!==p?.orthophoto){aerial=null;if(q.orthophoto){aerial=new Image();aerial.onload=draw;aerial.src=q.orthophoto.src}}
 incident=s.poa?.length?s.poa.reduce((a,b)=>a+b,0)*(s.interval||60)/60000:null;p=q;selected=-1;pts=[];reset?fit():draw()},mode(t){tool=t;pts=[];canvas.style.cursor=t==='pan'?'grab':'crosshair';draw()},points:()=>pts.slice(),undo(){pts.pop();draw()}}
}
