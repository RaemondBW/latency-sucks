import * as T from 'three'
import {world,point} from './world.js'
import {bearing,height} from './simulation.js'
import {buildCar} from './car.js'

export function createRenderer(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(57,1,.12,3600)
  const sky=world(scene)
  const {car,update}=buildCar()
  scene.add(car,new T.HemisphereLight(0xffebff,0x877099,1.4))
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
    const {s,x,slip,speed}=race
    const slope=Math.atan((height(s+2)-height(s-2))/4)
    car.position.copy(point(s,x))
    car.rotation.set(slope,-bearing(s)-slip,-race.yaw*.046,'YXZ')
    update(race)
    const portrait=Math.max(0,1.38-camera.aspect)
    const back=8.45+portrait*2.4
    camera.position.copy(point(s-back,x*.94-slip*1.63,3.48+portrait*.96))
    camera.position.y=height(s)+3.48+portrait*.96-Math.sin(slope)*back+race.impact*.18*Math.sin(race.time*.06)
    camera.lookAt(point(s+11,x*.68+slip*2,.67))
    camera.rotateZ(.024*race.yaw)
    camera.fov=54+Math.min(8,speed*.112)+race.boost*4
    camera.updateProjectionMatrix()
    sky.position.copy(camera.position)
    renderer.render(scene,camera)
  }
}
