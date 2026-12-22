import * as T from 'three'
import {batch,V} from './world.js'

export function buildCar({paint=0xff4422,bright=0xff692f,accent=0xf59837,compact=false}={}){
  const car=new T.Group(),b=batch(),wheels=[]
  const carbon=0x201d2e, ink=0x111320, silver=0xbfc0bd,white=0xfff0d4
  const box=(x,y,z,w,h,d,c)=>b.box(V(x,y,z),w,h,d,c)
  function hull(rings,color){
    let prev
    for(const [z,width,y,roof,topWidth] of rings){
      const r=[[-width,y],[width,y],[width,roof-.11],[topWidth,roof],[-topWidth,roof],[-width,roof-.11]].map(([x,h])=>V(x,h,z))
      if(prev)for(let i=0;i<6;i++){
        const j=(i+1)%6
        b.quad(prev[i],prev[j],r[j],r[i],color,[.55,.75,1.14,1.32,1.5,.85][i])
      }
      if(!prev||z===rings.at(-1)[0])for(let i=2;i<6;i++)b.tri(r[0],r[i-1],r[i],color,.8)
      prev=r
    }
  }
  box(0,.13,.07,1.78,.12,3.34,ink)
  hull([[-2.24,.2,.27,.46,.16],[-.95,.41,.21,.69,.32],[.3,.68,.2,.74,.53],[1.75,.63,.22,.61,.49]],paint)
  hull([[-.98,.29,.59,.76,.22],[-.18,.45,.62,1.09,.25],[.36,.42,.61,1.11,.28],[.97,.34,.6,.74,.2]],0x24213a)
  hull([[-.16,.21,1.05,1.2,.15],[.34,.24,1.02,1.21,.18],[1.43,.21,.65,.84,.14]],bright)
  b.quad(V(-.061,1.217,.34),V(.061,1.217,.34),V(.061,.848,1.43),V(-.061,.848,1.43),white)
  box(0,.2,-2.04,2.32,.09,.44,paint)
  box(0,.31,-2.06,2.05,.05,.28,carbon)
  for(const k of [-1,1]){
    box(k*1.15,.17,-2.06,.055,.26,.52,carbon)
    box(k*.72,.24,0,.47,.29,1.88,paint)
    box(k*.76,.534,.02,.2,.012,1.65,white)
    box(k*.65,.68,-.47,.22,.12,.16,bright)
    b.rod(V(k*.4,.64,-.33),V(k*.66,.7,-.46),.026,ink)
    for(const z of [-1.33,1.34]){
      const rear=z>0,r=rear?.477:.417,width=rear?.56:.43
      const wheel=new T.Group()
      wheel.position.set(k*1.03,r,z)
      for(const d of [-1,1]){
        b.rod(V(k*.42,.21,z+d*.41),V(k*1.05,.4,z),.043,ink)
        b.rod(V(k*.44,.55,z+d*.42),V(k*1.05,.41,z),.035,silver)
      }
      if(compact){
        // Batch the field's wheels into the chassis to keep draw calls low.
        const hub=dx=>V(k*(1.03+dx),r,z)
        b.rod(hub(-width/2),hub(width/2),r,0x232231,r,18)
        for(const side of [-1,1]){
          const face=width/2*side
          for(const [radius,color,offset] of [[r,ink,0],[r*.77,accent,.005],[r*.65,carbon,.01],[r*.25,silver,.015]]){
            const center=hub(face+offset*side)
            const edge=i=>center.clone().add(V(0,Math.sin(i*Math.PI/9)*radius,Math.cos(i*Math.PI/9)*radius))
            for(let i=0;i<18;i++)b.tri(center,edge(i),edge(i+1),color)
          }
        }
        continue
      }
      const tire=new T.Mesh(new T.CylinderGeometry(r,r,width,32),new T.MeshStandardMaterial({color:0x252432,roughness:.71}))
      tire.rotation.z=Math.PI/2
      wheel.add(tire)
      for(const off of [-.43,-.21,.21,.43]){
        const stripe=new T.Mesh(new T.CylinderGeometry(r+.002,r+.002,.017,32),new T.MeshBasicMaterial({color:0x12131d}))
        stripe.rotation.z=Math.PI/2
        stripe.position.x=off*width
        wheel.add(stripe)
      }
      for(const side of [-1,1]){
        for(const [rad,color,offset] of [[.91,0x171420,0],[.82,accent,.003],[.77,0x151421,.005],[.55,0x535366,.008],[.3,0x171725,.01]]){
          const rim=new T.Mesh(new T.CircleGeometry(r*rad,32),new T.MeshBasicMaterial({color,side:T.DoubleSide}))
          rim.rotation.y=Math.PI/2
          rim.position.x=side*(width/2+.003+offset)
          wheel.add(rim)
        }
      }
      wheels.push(wheel)
      car.add(wheel)
    }
    box(k*.43,.56,1.55,.065,.6,.21,carbon)
    box(k*1.13,.92,1.58,.067,.39,.62,paint)
    box(k*1.13,1.31,1.58,.07,.025,.63,white)
    box(k*.5,.42,1.81,.19,.16,.24,ink)
    b.rod(V(k*.47,.5,1.87),V(k*.47,.5,1.98),.095,0x89828c)
    b.rod(V(k*.47,.5,1.96),V(k*.47,.5,1.99),.071,ink)
  }
  box(0,1.04,1.53,2.24,.1,.39,carbon)
  box(0,1.15,1.78,2.24,.095,.18,paint)
  for(const k of [-1,1])box(k*.86,1.15,1.78,.13,.098,.189,white)
  box(0,.15,1.74,1.42,.15,.49,carbon)
  for(let i=-3;i<=3;i++)box(i*.195,.09,1.87,.028,.2,.4,ink)
  box(0,.34,1.8,.78,.27,.16,ink)
  box(0,.6,1.72,1.08,.07,.15,bright)
  car.add(b.mesh())
  const tail=new T.MeshBasicMaterial({color:0xff3c27})
  for(let i=-2;i<=2;i++){
    const mesh=new T.Mesh(new T.BoxGeometry(.111,.109,.03),tail)
    mesh.position.set(i*.133,.49,1.896)
    car.add(mesh)
  }
  const canvas=document.createElement('canvas')
  canvas.width=128;canvas.height=128
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(64,64,24,64,64,64)
  g.addColorStop(0,'rgba(10,6,20,.9)');g.addColorStop(.62,'rgba(10,6,20,.73)');g.addColorStop(1,'rgba(10,6,20,0)')
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
  const shadow=new T.Mesh(new T.PlaneGeometry(4.35,6.55),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false}))
  shadow.rotation.x=-Math.PI/2
  shadow.position.set(.18,.082,.15)
  car.add(shadow)
  const jets=new T.Group()
  const cone=new T.ConeGeometry(.14,1,10).rotateX(Math.PI/2).translate(0,0,.5)
  for(const side of [-1,1]){
    for(const [size,color,opacity] of [[1.45,0x27fffa,.64],[.8,0xf4fff4,.95]]){
      const flame=new T.Mesh(cone,new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}))
      flame.position.set(side*.47,.5,1.99)
      flame.scale.setScalar(size)
      jets.add(flame)
    }
  }
  car.add(jets)
  const streaks=new T.BufferGeometry()
  const coords=new T.Float32BufferAttribute(new Float32Array(12*6),3)
  streaks.setAttribute('position',coords)
  const sparks=new T.LineSegments(streaks,new T.LineBasicMaterial({color:0xffda65}))
  sparks.frustumCulled=false
  car.add(sparks)
  const foam=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity:.87}),230)
  const ripple=new T.Mesh(new T.RingGeometry(.84,1,48),new T.MeshBasicMaterial({
    color:0xb8edff,transparent:true,depthWrite:false
  }))
  ripple.rotation.x=-Math.PI/2
  ripple.position.y=.06
  for(let i=0;i<foam.count;i++)foam.setColorAt(i,new T.Color([0x92dffc,0xdbffff,0xfff5ee][i%3]))
  const drop=new T.Object3D()
  foam.frustumCulled=false
  const model=new T.Group()
  model.add(car,foam,ripple)
  function update(race,splash){
    shadow.visible=!race.done
    jets.visible=race.boost>0
    jets.scale.z=Math.min(1,race.boost*5)*(1.75+.24*Math.sin(race.time*.084))
    const hit=(race.contact?.time ?? -1)>(race.wall?.time ?? -1)?race.contact:race.wall
    const age=hit && (race.time-hit.time)/1000
    sparks.visible=!!hit && age<.27
    if(sparks.visible){
      for(let i=0;i<12;i++){
        for(let j=0;j<2;j++){
          const t=Math.max(0,age-.035*j)
          coords.setXYZ(2*i+j,hit.side*1.25+Math.sin(i*11)*t*4,
            .4+(2+i%7)*t-12*t*t,-(hit.front||0)*2+(6+i)*t)
        }
      }
      coords.needsUpdate=true
    }
    foam.visible=ripple.visible=splash>=0
    car.position.y=foam.visible ? -splash*6 : 0
    if(foam.visible){
      // Cancel the chassis pitch so the spray fans out across the water.
      model.rotation.x=0
      ripple.scale.setScalar(1.4+10*splash)
      ripple.material.opacity=.8-splash
      for(let i=0;i<foam.count;i++){
        const radius=.7+splash*(3+i%9)
        const size=(.05+(i%8)*.025)*(1-splash)
        drop.position.set(Math.sin(i*2.4)*radius,splash*(3+i%11-10*splash),Math.cos(i*2.4)*radius)
        drop.rotation.set(.45*Math.cos(i*2.4),0,-.45*Math.sin(i*2.4))
        drop.scale.set(size,size*(3-3*splash),size)
        drop.updateMatrix()
        foam.setMatrixAt(i,drop.matrix)
      }
      foam.instanceMatrix.needsUpdate=true
    }
    for(const w of wheels)if(w.position.z<0)w.rotation.y=-race.yaw*.41
    tail.color.set(race.input.brake?0xffeee1:race.boost?0x47ffff:0xff3020)
  }
  return {car:model,update}
}
