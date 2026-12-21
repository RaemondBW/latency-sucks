import * as T from 'three'
import {bearing,height,finish,halfWidth,boosts,splits} from './simulation.js'

const up=new T.Vector3(0,1,0)
export const V=(...p)=>new T.Vector3(...p)
const path=[V(0,height(0),0)]
for(let i=1;i<=finish+260;i++){
  const a=bearing(i-.5)
  path.push(path[i-1].clone().add(V(Math.sin(a),height(i)-height(i-1),-Math.cos(a))))
}
export function point(s,x=0,y=0){
  const i=Math.floor(s), a=bearing(s)
  // Beyond the lip the flight path continues along the final straight.
  const p=s>finish ? path[finish].clone().addScaledVector(V(Math.sin(a),0,-Math.cos(a)),s-finish)
    : s<0 ? V(0,height(0),-s) : path[i].clone().lerp(path[i+1],s-i)
  return p.add(V(Math.cos(a)*x,y,Math.sin(a)*x))
}
export function batch(){
  const pos=[],cols=[]
  const c=new T.Color()
  function tri(a,b,d,color,f=1){
    c.set(color).multiplyScalar(f)
    for(const v of [a,b,d]){
      pos.push(v.x,v.y,v.z)
      cols.push(c.r,c.g,c.b)
    }
  }
  function quad(a,b,c,d,color,f){
    tri(a,b,c,color,f)
    tri(a,c,d,color,f)
  }
  function box(p,w,h,d,color,angle=0){
    const X=V(Math.cos(angle)*w/2,0,Math.sin(angle)*w/2)
    const Z=V(-Math.sin(angle)*d/2,0,Math.cos(angle)*d/2)
    const corner=(x,z)=>p.clone().addScaledVector(X,x).addScaledVector(Z,z)
    const b=[corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1)]
    const t=b.map(v=>v.clone().addScaledVector(up,h))
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(b[i],t[i],t[j],b[j],color,[.72,.56,.84,1.1][i])
    }
    quad(...t,color,1.48)
    quad(...b,color,.5)
  }
  function rod(a,b,r,col,r2=r,n=6){
    const dir=b.clone().sub(a).normalize()
    const offset=dir.clone().cross(Math.abs(dir.y)>.95?V(1,0,0):up).normalize()
    const corner=(p,r,i)=>p.clone().addScaledVector(offset.clone().applyAxisAngle(dir,i*2*Math.PI/n),r)
    for(let i=0;i<n;i++)quad(corner(a,r,i),corner(a,r,i+1),corner(b,r2,i+1),corner(b,r2,i),col,.9+.35*Math.cos(i*2*Math.PI/n))
  }
  function mesh(mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(cols,3))
    return new T.Mesh(geo,mat)
  }
  return {tri,quad,box,rod,mesh}
}
function backdrop(scene,rand){
  const sky=new T.Mesh(new T.SphereGeometry(2800,48,26),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 v;
    void main(){
      vec3 d=normalize(v);
      float h=d.y;
      vec3 color=mix(vec3(1.,.72,.42),vec3(1.,.42,.48),smoothstep(-.02,.17,h));
      color=mix(color,vec3(.39,.29,.68),smoothstep(.09,.43,h));
      color=mix(color,vec3(.1,.1,.33),smoothstep(.33,.82,h));
      float sun=distance(d,normalize(vec3(-.395,.159,-1.)));
      color+=vec3(.27,.3,.06)*exp(-sun*5.);
      color=mix(color,vec3(1.,.97,.72),1.-smoothstep(.080,.082,sun));
      gl_FragColor=vec4(color,1.);
    }`
  }))
  scene.add(sky)
  const clouds=batch()
  for(let i=0;i<95;i++){
    const x=rand()*4000-2000,y=90+rand()*460,z=-1600
    const w=60+rand()*320
    for(let j=0;j<6;j++){
      const px=x+rand()*w,py=y+rand()*20,sz=rand()*w*.65
      clouds.tri(V(px-sz,py,z),V(px+sz,py+rand()*6,z),V(px,py+rand()*13,z),y<250?'#ffca89':'#ff969c')
    }
  }
  const cloud=clouds.mesh()
  cloud.material.fog=false
  cloud.material.transparent=true
  cloud.material.opacity=.44
  sky.add(cloud)
  const water=new T.Mesh(new T.PlaneGeometry(5000,5000),new T.ShaderMaterial({
    vertexShader:`varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 p;void main(){
      vec3 d=normalize(p-cameraPosition);float r=fract(sin(dot(floor(p.xz*vec2(.32,2.4)),vec2(78.23,18.54)))*43758.5);
      vec3 c=mix(vec3(.12,.29,.48),vec3(.93,.59,.66),exp(d.y*13.));
      c+=r*.08+vec3(.64,.38,.12)*smoothstep(.75,1.,r)*exp(-abs(d.x+.32)*4.);
      gl_FragColor=vec4(c,1.);}`
  }))
  water.rotation.x=-Math.PI/2
  water.position.z=-850
  scene.add(water)
  return sky
}

function bridge(b){
  const red=0xde4329, trim=0xff7540
  const at=(t,y,x=0)=>V(-165+.26*t+.966*x,y,-264-.966*t+.26*x)
  const beam=(t,y,w,h,d,c)=>b.box(at(t,y),w,h,d,c,.263)
  for(const t of [0,205]){
    beam(t,-1,28,6,22,0x69506a)
    for(const side of [-1,1]){
      for(let tier=0;tier<3;tier++){
        const y=4+tier*23,w=4.8-tier*.62
        b.box(at(t,y,side*9),w,23,6,red,.263)
        b.box(at(t,y,side*9-w*.38),.45,23,6.3,trim,.263)
      }
      b.box(at(t,73,side*9),2.9,2,5,0xbd3127,.263)
      b.box(at(t,75,side*9),.7,1,1,0xffc179)
    }
    for(const y of [10,19,34,45,55,64,70])beam(t,y,18,2.1,4,red)
  }
  beam(100,17,18,2.8,565,0xb83c35)
  for(const x of [-9,9]){
    const cable=t=>73-49*(1-((t<0?t+102.5:t>205?t-307.5:t-102.5)/102.5)**2)
    for(let i=-100;i<305;i+=5){
      b.rod(at(i,cable(i),x),at(i+5,cable(i+5),x),.55,red)
      b.rod(at(i,19,x),at(i,cable(i),x),.16,0xbb392c)
      b.rod(at(i,17,x),at(i+5,19,x),.29,red)
    }
    b.rod(at(-165,20,x),at(360,20,x),.35,trim)
  }
}

function city(b,rand,sky){
  const colors=[0x5b557a,0x464a73,0x4b4571,0x766184,0x7a678a,0x56577b]
  function tower(x,z,h,w,kind){
    // Keep building footprints outside the playable corridor, including hairpins.
    for(let i=0;i<path.length;i+=5){
      if(Math.abs(path[i].z-z)<w/2+12)x=Math.max(x,path[i].x+16+w/2)
    }
    const col=colors[Math.floor(rand()*colors.length)]
    b.box(V(x,0,z),w,h,w,col)
    const tint=rand()>.45?0xf79978:0xc78187
    b.box(V(x-w*.501,0,z),.22,h,w,tint)
    if(kind===1){
      b.rod(V(x,h,z),V(x,h+50,z),w*.7,0xb28b94,.3,4)
      b.rod(V(x,h+50,z),V(x,h+57,z),.15,0xffddab)
    }else if(kind===2){
      b.rod(V(x,0,z),V(x,h*1.4,z),w*.95,0x615984,w*.5,12)
      for(let i=0;i<6;i++)b.rod(V(x,h*1.4+i,z),V(x,h*1.4+i+1,z),w*.5-i*.45,0xc196a6,w*.5-(i+1)*.45,12)
    }else if(rand()<.42)b.box(V(x,h,z),w*.65,rand()*7,w*.63,col)
    for(let j=7;j<h;j+=3.5){
      if(rand()>.55)b.box(V(x,j,z+w*.505),w*.94,.65,.08,0x393953)
      for(let k=1;k<5;k++)if(rand()>.78)b.box(V(x+w*(k/5-.5),j,z+w*.51),w*.115,1.2,.12,rand()>.25?0xffba76:0xffe299)
    }
  }
  b.box(V(255,-1,-324),390,4,450,0x50435c)
  for(let i=0;i<65;i++)tower(140+rand()*200,-271-rand()*205,24+rand()*52,11+rand()*16)
  tower(111,-318,45,15,1)
  tower(157,-305,74,20,2)
  for(let i=0;i<40;i++)tower(86+rand()*68,-113-rand()*110,9+rand()*18,8+rand()*12)
  for(let i=0;i<105;i++){
    const s=330+rand()*1430,p=point(s,rand()*115+58)
    tower(p.x,p.z,rand()*56+10,10+rand()*15)
  }
  const hills=batch()
  for(let i=0;i<3;i++){
    let prev
    for(let j=-30;j<=30;j++){
      const x=j*110,z=-1170-i*155
      const p=V(x,23+rand()*55+i*28+27*Math.sin(j*.85),z)
      if(prev)hills.quad(V(x-110,-30,z),prev,p,V(x,-30,z),[0xbd7d90,0xdd8990,0xffa582][i])
      prev=p
    }
  }
  const horizon=hills.mesh()
  horizon.material.fog=false
  sky.add(horizon)
}
function palm(b,base,h,rand){
  const top=base.clone().add(V((rand()-.5)*h*.24,h,0))
  b.rod(base,top,h*.032,0x513342,h*.016)
  for(let i=0;i<12;i++){
    const a=i*2.4,len=(.26+rand()*.21)*h
    const dir=V(Math.cos(a),0,Math.sin(a)),cross=V(-dir.z,0,dir.x)
    const tip=i%3===0?.28:-.19
    let last=top,wide=0
    const col=[0x18394a,0x253748,0x365059,0x192c40][i%4]
    for(let j=1;j<=5;j++){
      const t=j*.2,next=top.clone().addScaledVector(dir,len*t)
      next.y+=len*(Math.sin(t*Math.PI)*.26+tip*t)
      const w=len*.14*Math.sin(t*Math.PI)**.57
      for(const side of [-1,1]){
        const edge=(p,size)=>p.clone().addScaledVector(cross,side*size).addScaledVector(up,-size*.64)
        b.quad(last,next,edge(next,w),edge(last,wide),col,side===1?1:1.45)
        if(j>1)b.tri(edge(last,wide),next,edge(next,w*1.17).addScaledVector(dir,len*.056),col)
      }
      last=next
      wide=w
    }
  }
}
function asphalt(rand){
  const data=new Uint8Array(512*512*4)
  for(let i=0;i<data.length;i+=4){
    const v=185+rand()*65
    data.set([v,v,v,255],i)
  }
  const tex=new T.DataTexture(data,512,512)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=tex.needsUpdate=true
  tex.anisotropy=4
  return tex
}
function course(scene,b,rand){
  const road=batch(),uv=[]
  const W=halfWidth
  const band=(s,t,x,u,y,v,c,target=b)=>target.quad(point(s,x,y),point(t,x,y),point(t,u,v),point(s,u,v),c)
  for(let s=-24;s<finish;s+=2){
    const t=s+2
    band(s,t,-W,W,0,0,0x4c485f,road)
    uv.push(0,s/14,0,t/14,1,t/14,0,s/14,1,t/14,1,s/14)
    band(s,t,-W-2,W+2,-.4,-.4,0x313048)
    for(const k of [-1,1]){
      const line=(x,u,y,v,c)=>band(s,t,x*k,u*k,y,v,c)
      line(W+.95,W+.95,-9,0,0x333044)
      line(W,W+.96,0,0,0x323549)
      line(W,W,0,1.05,0x34354b)
      line(W,W-.02,.68,.89,Math.floor(s/6)%2===0?0xff6137:0xffddba)
      line(W,W+.54,1.05,1.05,0xffc292)
      line(W+.54,W+.54,1.05,0,0x46425b)
      line(W-.82,W,.025,.15,s%4===0?0xf74736:0xfff2dd)
      line(W-1.14,W-.98,.024,.024,0xfff2de)
      line(W-1.54,W-1.45,.024,.024,0xefad5c)
      if(s%8===0)band(s,s+3,k*2.56,k*2.7,.02,.02,0xffecdb)
      if(s%24===0){
        b.box(point(s,k*8.25,1.05),.28,.42,.29,0x24243d)
        b.box(point(s,k*8.25,1.47),.22,.17,.24,0xffefb2)
      }
      if(s%16===0)b.box(point(s,k*7.97),.18,1.11,.28,0x23273a,bearing(s))
    }
    if(s%60===0){
      b.box(point(s,0,-height(s)-1),4,height(s)+.8,3.5,0x594659)
    }
  }
  const mesh=road.mesh(new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,map:asphalt(rand)}))
  mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  scene.add(mesh)
  for(const z of [6,finish-2]){
    for(let i=-12;i<12;i++)for(let j=0;j<3;j++)
      band(z+j*.56,z+(j+1)*.56,i*.56,(i+1)*.56,.045,.045,(i+j)%2?0xffedd9:0x202031)
    for(const s of [z-.19,z+1.72])band(s,s+.13,-6.75,6.75,.04,.04,0xffedd9)
  }
  for(const z of boosts){
    band(z-2,z+10,-4,4,.055,.055,0x162e49)
    for(let j=0;j<3;j++)for(const k of [-1,1]){
      let s=z+3*j
      b.quad(point(s-1,3.7*k,.07),point(s+.6,3.7*k,.07),point(s+2.8,0,.07),point(s+1.2,0,.07),0x43ffe3)
    }
  }
  for(let s=21;s<finish-12;s+=18){
    const side=s<100?1:rand()>.55?1:-1
    palm(b,point(s,side*(10+rand()*3),-3),11+rand()*6,rand)
    if(s%36===21&&s>65){
      const p=point(s,-side*8.51),top=p.clone().add(V(0,7,0)),lamp=point(s,-side*6.3,7.65)
      b.rod(p,top,.095,0x30283e)
      b.rod(top,lamp,.088,0x30283e)
      b.box(lamp,1.15,.14,.38,0xffebb7,bearing(s))
    }
  }
  for(const [start,side] of [[58,-1],[235,1],[447,-1],[630,1],[788,-1],[970,-1],[1130,1],[1368,-1],[1530,-1]]){
    for(let i=0;i<7;i++){
      const s=start+i*9
      b.rod(point(s,side*10.32,-height(s)),point(s,side*10.32,2),.13,0x282436)
      const p=(x,y,offset=.06)=>point(s-x*.5-offset,side*(10.32-x*.93),y)
      b.quad(p(-2,1.05,0),p(2,1.05,0),p(2,3.56,0),p(-2,3.56,0),0x292639)
      for(const x of [-1.7,-.15])for(const y of [1.28,3.33])
        b.quad(p(x,y),p(x+.72,y),p(x+1.54,2.3),p(x+.82,2.3),0xff9034)
    }
  }
  for(const s of splits){
    const c=s===finish?0xff7137:0x5fffe6
    for(const k of [-1,1]){
      b.box(point(s,k*8.4),1.2,7.7,1.2,0x25273c,bearing(s))
      b.box(point(s,k*7.75),.16,6.5,1.25,c,bearing(s))
    }
    b.box(point(s,0,6.4),17.5,1.7,1.3,0x262639,bearing(s))
    b.box(point(s,0,6.3),16,.17,1.42,c,bearing(s))
    const canvas=document.createElement('canvas')
    canvas.width=1024;canvas.height=128
    const ctx=canvas.getContext('2d')
    ctx.textAlign='center'
    ctx.fillStyle='#fff8ed'
    ctx.font='italic 900 86px Arial'
    ctx.fillText(s===finish?'FINISH':'CHECKPOINT  0'+(splits.indexOf(s)+1),512,94)
    const label=new T.Mesh(new T.PlaneGeometry(11,1.42),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true}))
    label.position.copy(point(s-.75,0,7.25))
    label.rotation.y=-bearing(s)
    scene.add(label)
  }
}
export function world(scene){
  let seed=415
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const sky=backdrop(scene,rand),b=batch()
  scene.fog=new T.FogExp2(0xffab94,.00212)
  bridge(b)
  city(b,rand,sky)
  course(scene,b,rand)
  scene.add(b.mesh())
  return sky
}
