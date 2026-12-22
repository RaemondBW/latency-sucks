import {carHalfWidth,resolveContact,crash} from './contact.js'

// Median of 24 hourly WonderNetwork average pings to San Francisco, Dec 17–18, 2026.
// The SF 5G preset uses an individual published SF → San Jose test (see README).
export const routes = [
  ['sf','San Francisco','Local 5G','🇺🇸',37.7749,-122.4194,28],
  ['nyc','New York','United States','🇺🇸',40.7128,-74.006,62.4225],
  ['mex','Mexico City','Mexico','🇲🇽',19.4326,-99.1332,63.743],
  ['tyo','Tokyo','Japan','🇯🇵',35.6762,139.6503,103.6525],
  ['lon','London','United Kingdom','🇬🇧',51.5074,-.1278,134.289],
  ['syd','Sydney','Australia','🇦🇺',-33.8688,151.2093,142.709],
  ['mnl','Manila','Philippines','🇵🇭',14.5995,120.9842,157.428],
  ['sin','Singapore','Singapore','🇸🇬',1.3521,103.8198,172.872]
].map(([id,city,country,flag,lat,lon,rtt])=>{
  const rad = Math.PI/180
  const h = Math.sin((lat-37.7749)*rad/2)**2 + Math.cos(lat*rad)*Math.cos(37.7749*rad)*Math.sin((lon+122.4194)*rad/2)**2
  const km = 12742*Math.asin(Math.sqrt(h))
  const source = id==='sf' ? 'https://cellularspeedtests.com/share/1505/t-mobile-5g-speedtest-1505/' :
    'https://wondernetwork.com/pings/'+encodeURIComponent(city)+'/San%20Francisco'
  return {id,city,country,flag,km,rtt,source,light:2*km/299.792458}
})

// A wired operator and a cellular car. The SF measurement already includes
// the car's access network. Each RTT covers both directions exactly once.
export const carLink = routes.find(route => route.id === 'sf')
export const cameraDefaults = Object.freeze({
  fps: 30, readout: 10, encode: 30, buffer: 30, decode: 20, display: 8, actuator: 15
})
export const physicsHz = 240
export const green = 6
const lightInterval = 450

// The camera samples actual simulation states. Half a frame is the average
// wait used in the UI only. Never queue that wait a second time.
export function timing(route, mode, camera = cameraDefaults) {
  if (mode === 'remote') {
    const city = route.id === carLink.id ? 0 : route.rtt
    const network = city + carLink.rtt
    const command = network / 2 + camera.actuator
    const frameWait = 500 / camera.fps
    const processing = camera.readout + camera.encode + camera.buffer + camera.decode + camera.display
    const delivery = network / 2 + processing
    const total = command + frameWait + delivery
    return {city, network, command, frameWait, processing, delivery, total, fps: camera.fps}
  }
  const total = {ping: route.rtt, light: route.light, zero: 0}[mode]
  if (total === undefined) throw new Error('Unknown delay mode')
  return {command: total, delivery: 0, frameWait: 0, total, fps: 0}
}

export const finish = 1800
export const splits = [420,890,1360,finish]
export const boosts = [178,583,1042,1492]
export const halfWidth = 8
const limit = halfWidth - carHalfWidth
const baseDrag = .0054
const smooth = x => (x=Math.min(1,Math.max(0,x)), x*x*(3-2*x))
const bends = [[55,190,.56],[230,380,-.52],[435,550,.24],[615,760,-.68],[775,904,.36],[960,1050,.69],[1120,1290,-.58],[1360,1470,.06],[1520,1680,.73]]
export function bearing(s){
  let angle=0
  for(const [start,end,target] of bends){
    if(s<start) break
    angle+=(target-angle)*smooth((s-start)/(end-start))
  }
  return angle
}
const rampLength = 40
const launchGrade = .26
export function height(s){
  return 6+4*smooth((s-30)/125)+9*smooth((s-300)/155)-12*smooth((s-520)/135)
   +14*smooth((s-700)/120)-12*smooth((s-850)/140)+9*smooth((s-1150)/120)-7*smooth((s-1430)/145)
   +launchGrade*Math.max(0,Math.min(rampLength,s-finish+rampLength))**2/(2*rampLength)
}

// The timing line is the lip of the ramp. Keep race distances frozen there
// and project each car from its own exit velocity down to the bay.
export function flight(car){
  const t=car.airtime
  const forward=car.speed*Math.cos(car.slip)/Math.hypot(1,launchGrade)
  const up=forward*launchGrade, gravity=9.81
  const h=height(finish)
  const landing=(up+Math.sqrt(up**2+2*gravity*h))/gravity
  const travel=Math.min(t,landing)
  return {
    s:finish+forward*travel,
    x:car.x+car.speed*Math.sin(car.slip)*travel,
    y:h+up*travel-gravity*travel**2/2,
    pitch:Math.atan(launchGrade)-travel*.17,
    splash:t-landing
  }
}
// All control transitions, including releases, run on the simulation clock.
export class Race {
  constructor(delay){
    this.delay=delay
    this.time=0
    this.start=null
    this.gridAt=null
    this.launchDelay=null
    this.elapsed=0
    this.queue=[]
    this.input={}
    this.s=0
    this.x=0
    this.speed=0
    this.slip=0
    this.yaw=0
    this.checkpoint=0
    this.boost=0
    this.impact=0
    this.crash=null
    this.wall=null
    this.contact=null
    this.scrape=0
    this.done=false
    this.airtime=0
    this.landed=false
    this.mixed=false
  }
  get lights(){
    if(this.gridAt===null || this.time<this.gridAt)return 0
    if(this.time>=this.start)return green
    return Math.min(green-1,1+Math.floor((this.time-this.gridAt)/lightInterval))
  }
  get recovery(){
    return this.crash ? Math.max(0,1-(this.time-this.crash.time)/this.crash.duration) : 0
  }
  changeDelay(ms){
    if(ms===this.delay)return
    if(this.start!==null)this.mixed=true
    this.delay=ms
    for(const event of this.queue)event.at=event.sent+ms
  }
  send(key,down,offsetMs=0){
    if(this.done)return
    const sent=this.time+offsetMs
    if(this.start===null&&key==='gas'&&down)this.start=sent
    this.queue.push({key,down,sent,at:sent+this.delay})
  }
  step(dt, paired=false){
    if(this.landed)return
    this.time+=dt*1000
    if(this.done){
      this.airtime+=dt
      this.landed=flight(this).splash>=.55
      this.impact=Math.max(0,this.impact-dt)
      return
    }
    while(this.queue.length&&this.queue[0].at<=this.time){
      const {key,down}=this.queue.shift()
      this.input[key]=down
    }
    if(this.start===null || this.time<this.start)return
    this.elapsed=Math.max(0,this.time-this.start)
    const {gas,brake,left,right}=this.input
    this.boost=Math.max(0,this.boost-dt)
    this.impact=Math.max(0,this.impact-dt)
    const acceleration=brake?-38:gas?20*(1-.9*this.recovery):-6
    this.speed=Math.max(0,this.speed+dt*(acceleration-baseDrag*this.speed**2+(this.boost?35:0)))
    const steer=Number(!!right)-Number(!!left)
    const turn=Math.min(1,this.speed/10)
    this.yaw+=(steer*turn*.94-this.yaw)*(1-Math.exp(-dt*10))
    const last=this.s
    this.s+=this.speed*dt*Math.cos(this.slip)
    this.slip+=(this.yaw-this.slip*1.85)*dt-(bearing(this.s)-bearing(last))
    this.x+=Math.sin(this.slip)*dt*this.speed
    this.scrape=Math.max(0,this.scrape-dt)
    if(Math.abs(this.x)>limit){
      this.x=Math.sign(this.x)*limit
      if(!this.scrape){
        // Speed into the rail matters more than speed along it.
        const normal=this.speed*Math.abs(Math.sin(this.slip))
        const severity=Math.min(1,normal/18)
        const loss=.12+.66*severity**1.25
        this.wall={time:this.time,side:Math.sign(this.x),strength:.2+.8*severity}
        this.impact=.18+.14*severity
        if(normal>=7)crash(this,this.speed,loss,severity)
        else this.speed*=1-loss
      }
      this.scrape=.32
      this.slip=-Math.sign(this.x)*.13
      this.yaw=0
    }
    if(!paired)this.progress(last)
  }
  progress(last){
    if(this.done)return
    if(!this.recovery && Math.abs(this.x)<3.8){
      for(const pos of boosts)if(last<pos&&this.s>=pos)this.boost=1.05
    }
    if(this.s>=splits[this.checkpoint])this.checkpoint++
    if(this.s>=finish){
      this.s=finish
      this.done=true
      this.scrape=0
      this.yaw=0
    }
  }
}

// Each of these drivers is already on a run when the player launches.
// Stagger their pace as well as their positions to spread passes along the route.
export const field = [
  {name:'PIP',   color:0xffca20, start:36,  pace:22},
  {name:'NOVA',  color:0xe52b99, start:87,  pace:26},
  {name:'JET',   color:0x487aff, start:167, pace:28},
  {name:'MOSS',  color:0x95df37, start:250, pace:31},
  {name:'ACE',   color:0x9161ff, start:365, pace:32},
  {name:'KAI',   color:0xfff3de, start:498, pace:34},
  {name:'SOL',   color:0xff395f, start:666, pace:36}
]

function steer(car,line,correction) {
  const advance = car.speed*.18
  const yaw = (bearing(car.s+advance)-bearing(car.s))/.18
    + correction*(line-car.x) - 3.6*car.slip
  car.input.right = yaw > car.yaw+.015
  car.input.left = yaw < car.yaw-.015
}

class Driver extends Race {
  constructor(spec,index,random) {
    super(0)
    this.s = spec.start + (random()-.5)*12
    this.checkpoint = splits.findIndex(pos=>pos>this.s)
    this.side = index%2 ? 1 : -1
    this.lane = 4.4+random()*1.1
    this.x = this.side*this.lane
    this.phase = random()*Math.PI*2
    this.speed = this.cruise = spec.pace+random()*3-1.5
    this.takeBoost = random()<.45
    this.passed = false
  }

  step(dt) {
    if (!this.done && this.start!==null && this.time+dt*1000>=this.start) {
      // Hold a predictable side through the bend, leaving the middle open.
      const turn = bearing(this.s+35)-bearing(this.s)
      let line = this.side*this.lane + turn*2 + .65*Math.sin(this.s/51+this.phase)
      if(this.takeBoost){
        const pad = boosts.find(pos=>pos>=this.s)
        if(pad)line += (this.side*3.25-line)*smooth((65-pad+this.s)/48)
      }
      steer(this,line,.27)
      const target = this.cruise+2*Math.sin(this.s/75+this.phase)-5*Math.abs(turn)
      this.input.gas = this.speed<target
      this.input.brake = this.speed>target+5
    }
    super.step(dt,true)
  }
}

// The head-to-head rival reacts to the player and the slower cars ahead.
class Rival extends Race {
  constructor(random) {
    super(0)
    this.x = 3.5
    this.passSpacing = 3.05 + random()*.3
    this.passSide = 0
    this.pad = 0
    // Reserve some of the available .94 rad/s of steering for corrections.
    // The peak slope of the smoothstep used in bearing() is 1.5.
    const cornerYaw = .66 + random()*.14
    this.plan = bends.map(([start,end,heading],i) => {
      const angle = heading - (bends[i-1]?.[2] ?? 0)
      const direction = Math.sign(angle)
      const curvature = 1.5*Math.abs(angle)/(end-start)
      return {
        start, end,
        liftAt: start + random()*14,
        direction,
        speed: (cornerYaw + random()*.04 - .02)/curvature,
        apex: direction * (1 + random()*4),
        exit: -direction * (1 + random()*4),
      }
    })
    this.corner = 0
  }

  step(dt, player) {
    if (this.done || this.start === null || this.time + dt*1000 < this.start) {
      super.step(dt)
      return
    }
    if (this.s > this.plan[this.corner]?.end) this.corner++
    const turn = this.plan[this.corner]
    let target = Infinity
    let line = this.plan[this.corner-1]?.exit ?? 3.5
    if (turn) {
      const progress = (this.s-turn.start)/(turn.end-turn.start)
      if (this.s >= turn.liftAt && progress < .45) target = turn.speed
      // Ease from the previous exit to the inside of the bend and back out.
      line += (turn.apex-line)*smooth((progress+.1)/.46)
      line += (turn.exit-line)*smooth((progress-.42)/.48)
    }
    // Start lining up for the next boost well before reaching the pad.
    if (this.s >= (boosts[this.pad] ?? Infinity)) this.pad++
    const toPad = (boosts[this.pad] ?? Infinity) - this.s
    const approach = smooth((80-toPad)/57)
    if (toPad<80) line *= 1-approach
    let correction = .15, avoidRearEnd = false
    if (player && !player.done) {
      const gap = player.s-this.s
      const closing = Math.max(0,this.speed-player.speed)
      const passDistance = Math.min(65,9+closing*1.3)
      if (gap>=passDistance || gap < -6) this.passSide = 0
      if (gap>=-6 && gap<passDistance) {
        // Pick the inside lane when possible, then stick with the pass so
        // the AI doesn't weave as the human turns across its nose.
        if (!this.passSide) {
          const inside = turn?.direction ?? 1
          const preferred = Math.abs(this.x-player.x)>1.5 ? Math.sign(this.x-player.x) : inside
          this.passSide = player.x*preferred<limit-3 ? preferred : -preferred
        }
        // Lift briefly if the gap will close before we can pull alongside.
        const clearance = (this.x-player.x)*this.passSide
        avoidRearEnd = gap>4 && closing>4 && gap-4.4<closing*(.42-.11*clearance) && clearance<1.6
        // A rapidly closing car has less time to clear the rear bumper.
        if (gap>3) correction += Math.min(.28,closing*.017)
        // Leave room for the player's lateral motion as we draw alongside.
        const drift = player.speed*Math.sin(player.slip)*.2
        const spacing = this.passSpacing + Math.max(0,drift*this.passSide)
        if ((line-player.x)*this.passSide<spacing) line = player.x+this.passSide*spacing
      } else if (gap < -6 && gap > -20 && this.s>25 && toPad>80) {
        // Defend the inside before the player draws alongside.
        line += ((turn?.direction ?? 0)*2.4-line)*.65
      }
    }
    if (toPad<80) {
      // Share a pad when side by side, even if taking the pass wide would
      // otherwise steer the rival off the boost.
      const width = 2.85 + (limit-2.85)*(1-smooth((80-toPad)/38))
      line = Math.max(-width,Math.min(width,line))
    }
    // Pass slower drivers on the open side of their lane.
    for (const other of player?.traffic ?? []) {
      const ahead = other.s-this.s
      if (other.done || ahead < -5 || ahead>22+Math.max(0,this.speed-other.speed)) continue
      const side = Math.sign(other.x)
      const room = side*other.x-3.35
      if (line*side>room) line = room*side
      correction = Math.max(correction,.23)
    }
    line = Math.max(-limit+.45,Math.min(limit-.45,line))
    steer(this,line,correction)
    // Carry boost speed out of corners. Lift only on a tight entry and
    // save the brakes for a car we can't get around in time.
    this.input.gas = !avoidRearEnd && (this.boost>0 || toPad<42 || this.speed<target)
    this.input.brake = avoidRearEnd
    super.step(dt,!!player)
  }
}

// Hold the data needed to render a frame, including a copy of the controls.
// The renderer can then draw the delivered view without storing GPU images.
function capture(car) {
  const {s,x,slip,speed,yaw,boost,impact,checkpoint,time,elapsed,done,input} = car
  return {s,x,slip,speed,yaw,boost,impact,checkpoint,time,elapsed,done,input:{...input},
    lights:car.lights,launchDelay:car.launchDelay,
    crash:car.crash,recovery:car.recovery,wall:car.wall,contact:car.contact,scrape:car.scrape,airtime:car.airtime,landed:car.landed,
    rival:car.rival && capture(car.rival),traffic:car.traffic?.map(capture),passed:car.passed,lastPass:car.lastPass}
}

export class Drive {
  constructor(profile, random = Math.random) {
    this.car = new Race(profile.command)
    this.gridInputs = new Set()
    this.greenTick = null
    this.car.rival = new Rival(random)
    this.car.traffic = field.map((spec,i)=>new Driver(spec,i,random))
    this.countdown = (green-1)*lightInterval+600+random()*750
    this.car.passed = 0
    this.car.lastPass = null
    this.cars = [this.car,this.car.rival,...this.car.traffic]
    this.positions = new Float64Array(this.cars.length)
    this.tick = 0
    this.screen = capture(this.car)
    this.configure(profile)
  }

  // Hold controls at the operator until green is visible. A press and
  // release during the countdown must never become a queued launch.
  send(key,down,offsetMs=0) {
    if (!this.gridInputs) {
      this.car.send(key,down,offsetMs)
      return
    }
    if (down) this.gridInputs.add(key)
    else this.gridInputs.delete(key)
    if (this.car.start===null && key==='gas' && down) {
      this.car.gridAt=this.car.time+offsetMs
      this.car.start=this.car.gridAt+this.countdown
    }
  }

  releaseGrid(offsetMs=0) {
    for (const key of this.gridInputs) this.car.send(key,true,offsetMs)
    this.gridInputs=null
  }

  configure(profile) {
    // Preserve the last visible frame while the new stream fills. Updating
    // menu settings must never expose a future frame or replay older frames.
    if (this.screen === this.car) this.screen = capture(this.car)
    this.profile = profile
    this.car.changeDelay(profile.command)
    this.frames = []
    this.finalCaptured = false
    if (!profile.fps) this.screen = this.car
  }

  advanceCars() {
    const {car,cars,positions} = this
    for(let i=0;i<cars.length;i++){
      positions[i]=cars[i].s
      cars[i].start=car.start
    }
    car.rival.step(1/physicsHz,car)
    for(const driver of car.traffic)driver.step(1/physicsHz)
    car.step(1/physicsHz,true)
    if (car.start!==null && car.time>=car.start) {
      if (this.greenTick===null) this.greenTick=this.tick
      if (car.launchDelay===null && car.input.gas && !car.input.brake) {
        car.launchDelay=(this.tick-this.greenTick)*1000/physicsHz
      }
      for(let i=0;i<cars.length;i++){
        for(let j=i+1;j<cars.length;j++)resolveContact(cars[i],cars[j],limit)
      }
      for(let i=0;i<cars.length;i++)cars[i].progress(positions[i])
      for(const [i,driver] of car.traffic.entries()){
        // Count each driver once, after clearing their front wing.
        if(!driver.passed && car.s-driver.s>4.5){
          driver.passed=true
          car.passed++
          car.lastPass=field[i].name
        }
      }
    }
  }

  step() {
    if (this.screen.landed) return
    const {car,profile} = this
    this.tick++
    // With a direct view, issue held controls at green itself. Zero lag
    // then launches both cars on exactly the same physics tick.
    if (!profile.fps && this.gridInputs && car.gridAt!==null && car.time+1000/physicsHz>=car.start) {
      this.releaseGrid(Math.max(0,car.start-car.time))
    }
    if (!car.landed) this.advanceCars()
    if (!profile.fps || car.start === null) return

    // Keep the receiver clock ticking after the car crosses the finish until
    // the operator sees the splashdown.
    const now = this.tick * 1000 / physicsHz
    if (!this.finalCaptured && this.tick % (physicsHz / profile.fps) === 0) {
      this.frames.push({arrives: now + profile.delivery, frame: capture(car)})
      this.finalCaptured = car.landed
    }
    while (this.frames.length && this.frames[0].arrives <= now) {
      this.screen = this.frames.shift().frame
    }
    // The video path already includes sampling, encoding and delivery.
    // The normal command queue adds the outbound leg exactly once.
    if (this.gridInputs && this.screen.lights===green) this.releaseGrid()
  }

  // After the jump, finish the rival's run with any remaining traffic.
  result() {
    if (!this.screen.done) return null
    const {rival,elapsed} = this.car
    while (!rival.done) this.advanceCars()
    return {player:elapsed, ai:rival.elapsed, margin:rival.elapsed-elapsed}
  }
}
