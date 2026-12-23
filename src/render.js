import * as T from 'three'
import {world,point} from './world.js'
import {bearing,height,flight,finish,field} from './simulation.js'
import {buildCar} from './car.js'

function positionCar(model,state,pose){
  const {s,x,slip,yaw}=state
  const front=Math.min(finish,s+2)
  const slope=state.done ? pose.pitch : Math.atan((height(front)-height(s-2))/(front-s+2))
  model.car.position.copy(point(pose.s,pose.x))
  if(state.done)model.car.position.y=pose.y
  model.car.rotation.set(slope,-bearing(s)-slip,-yaw*.046,'YXZ')
  model.update(state,pose.splash)
  return slope
}

export function createRenderer(canvas,tag,playerTag){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(57,1,.12,3600)
  const sky=world(scene)
  const player=buildCar()
  const opponent=buildCar({paint:0x00aebe,bright:0x10e6df,accent:0x59ffe3})
  const traffic=field.map(({name,color})=>{
    const paint=new T.Color(color)
    const model=buildCar({paint,bright:paint.clone().lerp(new T.Color(0xffffff),.25),accent:paint,compact:true})
    scene.add(model.car)
    const label=document.createElement('div')
    label.className='driverTag trafficTag'
    label.textContent=name
    label.style.setProperty('--tag','#'+paint.clone().lerp(new T.Color(0xffffff),.23).getHexString())
    tag.before(label)
    return {model,label}
  })
  scene.add(player.car,opponent.car,new T.HemisphereLight(0xffebff,0x877099,1.4))
  const sun=new T.DirectionalLight(0xffcfac,3.7)
  sun.position.set(-5,6,-4)
  scene.add(sun)
  let width,heightPx
  return race=>{
    const {clientWidth:w,clientHeight:h}=canvas
    if(w!==width||h!==heightPx){
      width=w;heightPx=h
      renderer.setPixelRatio(Math.min(2,window.devicePixelRatio,2200/w))
      renderer.setSize(w,h,false)
      camera.aspect=w/h
    }
    const {slip,speed,rival}=race
    const pose=race.done ? flight(race) : race
    const other=rival.done ? flight(rival) : rival
    const {s,x}=pose
    const slope=positionCar(player,race,pose)
    const gap=other.s-s
    opponent.car.visible=gap>-5.1 && gap<450 && !rival.landed
    if(opponent.car.visible)positionCar(opponent,rival,other)
    for(const [i,{model}] of traffic.entries()){
      const driver=race.traffic[i]
      const pose=driver.done ? flight(driver) : driver
      const distance=pose.s-s
      model.car.visible=distance>-4 && distance<280 && !driver.landed
      if(model.car.visible)positionCar(model,driver,pose)
    }
    const portrait=Math.max(0,1.38-camera.aspect)
    const grid=1-T.MathUtils.smoothstep(s,5,65)
    const offset=grid*1.75
    const back=8.45+portrait*2.4+grid*Math.max(0,8/camera.aspect-9)
    const sweep=T.MathUtils.smoothstep(race.airtime,.22,2.8)
    const angle=-sweep*1.32
    const radius=back+4*sweep
    const look=point(s+11,x*.68+slip*2+offset,.67)
    camera.position.copy(point(s-radius*Math.cos(angle),x+offset-(.06*x+slip*1.63)*(1-sweep)-radius*Math.sin(angle)))
    camera.position.y=player.car.position.y+3.48+portrait*.96-Math.sin(slope)*back+race.impact*.18*Math.sin(race.time*.06)
    if(s<finish && s+11>finish)look.y+=(s+11-finish)*Math.tan(slope)
    if(race.done){
      // Follow the launch, then swing out to frame the arc and the water.
      const rise=2.15+2.4*T.MathUtils.smoothstep(pose.splash,-.95,0)
      camera.position.y=T.MathUtils.lerp(camera.position.y,pose.y+rise+portrait,sweep)
      look.y=pose.y+.67+11*Math.tan(slope)
      look.lerp(player.car.position.clone().addScaledVector(camera.up,.65),T.MathUtils.smoothstep(race.airtime,0,1.4))
    }
    camera.lookAt(look)
    camera.rotateZ(.024*race.yaw+.028*race.recovery**3*Math.sin(race.time*.04))
    camera.fov=54+Math.min(8,speed*.112)+race.boost*4
    // Ease the landing into the open space next to the finish panel.
    if(race.done){
      const shift=T.MathUtils.smoothstep(race.airtime,0,.65)
      const vertical=window.matchMedia('(max-aspect-ratio:1/1)').matches
      camera.setViewOffset(w,h,vertical?0:-w*.18*shift,vertical?-h*.18*shift:0,w,h)
    }else if(camera.view?.enabled)camera.clearViewOffset()
    camera.updateProjectionMatrix()
    sky.position.copy(camera.position)
    renderer.render(scene,camera)
    playerTag.hidden=race.elapsed>0
    if(!playerTag.hidden){
      const pos=point(s,x,1.7).project(camera)
      playerTag.style.left=(pos.x+1)*50+'%'
      playerTag.style.top=(1-pos.y)*50+'%'
    }
    tag.hidden=true
    const occupied=[]
    if(opponent.car.visible && gap<180 && gap>-2 && !rival.done){
      const pos=point(other.s,other.x,1.7).project(camera)
      if(Math.abs(pos.x)<.91 && pos.y<.47 && pos.y>-.42){
        tag.style.left=(pos.x+1)*50+'%'
        tag.style.top=(1-pos.y)*50+'%'
        tag.querySelector('span').textContent=rival.boost?'BOOST':'0 ms'
        tag.hidden=false
        occupied.push(pos)
      }
    }
    // Label nearby drivers only. Avoid stacking tags on a distant pack.
    for(const [i,{model,label}] of traffic.entries()){
      const driver=race.traffic[i]
      label.hidden=true
      if(!model.car.visible || driver.done || driver.s<s-1 || driver.s-s>100)continue
      const pos=point(driver.s,driver.x,1.65).project(camera)
      if(Math.abs(pos.x)>.9 || pos.y>.44 || pos.y<-.42)continue
      if(occupied.some(p=>Math.abs(p.x-pos.x)<Math.max(.15,135/w) && Math.abs(p.y-pos.y)<.14))continue
      label.style.left=(pos.x+1)*50+'%'
      label.style.top=(1-pos.y)*50+'%'
      label.hidden=false
      occupied.push(pos)
    }
  }
}
