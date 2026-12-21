import * as T from 'three'
import {world,point} from './world.js'
import {bearing,height} from './simulation.js'
import {buildCar} from './car.js'

function positionCar(model,state){
  const {s,x,slip,yaw}=state
  const slope=Math.atan((height(s+2)-height(s-2))/4)
  model.car.position.copy(point(s,x))
  model.car.rotation.set(slope,-bearing(s)-slip,-yaw*.046,'YXZ')
  model.update(state)
  return slope
}

export function createRenderer(canvas,tag,playerTag){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(57,1,.12,3600)
  const sky=world(scene)
  const player=buildCar()
  const opponent=buildCar({paint:0x00aebe,bright:0x10e6df,accent:0x59ffe3})
  const materials=new Set()
  opponent.car.traverse(part=>{
    if(part.isMesh)materials.add(part.material)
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
    const {s,x,slip,speed,rival}=race
    const slope=positionCar(player,race)
    const gap=rival.s-s
    // Non-contact racing. Fade the rival when it would obscure the driver.
    const clearance=Math.max(Math.abs(x-rival.x)/3.4,Math.max(0,gap)/5)
    const opacity=T.MathUtils.smoothstep(gap,-5,-1)*T.MathUtils.smoothstep(clearance,.25,.98)
    opponent.car.visible=opacity>.04 && gap<450 && !rival.done
    if(opponent.car.visible){
      positionCar(opponent,rival)
      for(const mat of materials){
        mat.transparent=opacity<1 || !mat.depthWrite
        mat.opacity=opacity
      }
    }
    const portrait=Math.max(0,1.38-camera.aspect)
    const grid=1-T.MathUtils.smoothstep(s,5,65)
    const offset=grid*1.75
    const back=8.45+portrait*2.4+grid*Math.max(0,8/camera.aspect-9)
    camera.position.copy(point(s-back,x*.94-slip*1.63+offset))
    camera.position.y=height(s)+3.48+portrait*.96-Math.sin(slope)*back+race.impact*.18*Math.sin(race.time*.06)
    camera.lookAt(point(s+11,x*.68+slip*2+offset,.67))
    camera.rotateZ(.024*race.yaw)
    camera.fov=54+Math.min(8,speed*.112)+race.boost*4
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
    if(opponent.car.visible && gap<180 && opacity>.5){
      const pos=point(rival.s,rival.x,1.7).project(camera)
      if(Math.abs(pos.x)<.91 && pos.y<.47 && pos.y>-.42){
        tag.style.left=(pos.x+1)*50+'%'
        tag.style.top=(1-pos.y)*50+'%'
        tag.hidden=false
      }
    }
  }
}
