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
export function height(s){
  return 6+4*smooth((s-30)/125)+9*smooth((s-300)/155)-12*smooth((s-520)/135)
   +14*smooth((s-700)/120)-12*smooth((s-850)/140)+9*smooth((s-1150)/120)-7*smooth((s-1430)/145)
}
// All control transitions, including releases, run on the simulation clock.
export class Race {
  constructor(delay){
    this.delay=delay
    this.time=0
    this.start=null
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
    this.done=false
    this.mixed=false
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
  step(dt){
    if(this.done)return
    this.time+=dt*1000
    while(this.queue.length&&this.queue[0].at<=this.time){
      const {key,down}=this.queue.shift()
      this.input[key]=down
    }
    if(this.start===null)return
    this.elapsed=Math.max(0,this.time-this.start)
    const {gas,brake,left,right}=this.input
    this.boost=Math.max(0,this.boost-dt)
    this.impact=Math.max(0,this.impact-dt)
    const acceleration=brake?-38:gas?20:-6
    this.speed=Math.max(0,this.speed+dt*(acceleration-.0054*this.speed**2+(this.boost?35:0)))
    const steer=Number(!!right)-Number(!!left)
    const turn=Math.min(1,this.speed/10)
    this.yaw+=(steer*turn*.94-this.yaw)*(1-Math.exp(-dt*10))
    const last=this.s
    this.s+=this.speed*dt*Math.cos(this.slip)
    this.slip+=(this.yaw-this.slip*1.85)*dt-(bearing(this.s)-bearing(last))
    this.x+=Math.sin(this.slip)*dt*this.speed
    const limit=halfWidth-1.13
    if(Math.abs(this.x)>limit){
      this.x=Math.sign(this.x)*limit
      if(!this.impact)this.speed*=.68
      this.impact=.32
      this.slip=-Math.sign(this.x)*.13
      this.yaw=0
    }
    for(const pos of boosts)if(last<pos&&this.s>=pos&&Math.abs(this.x)<3.8)this.boost=1.05
    if(this.s>=splits[this.checkpoint])this.checkpoint++
    if(this.s>=finish){
      this.s=finish
      this.done=true
    }
  }
}

// Pick a driving style and a different speed and line through each turn.
// None of these decisions depend on the player's position or latency.
class Rival extends Race {
  constructor(random) {
    super(0)
    this.x = 3.5
    this.cruise = 52 + random()*8
    const pace = 36 + random()*7
    this.plan = bends.map(([start,end,heading],i) => {
      const direction = Math.sign(heading - (bends[i-1]?.[2] ?? 0))
      return {
        start, end,
        brakeAt: start - 10 - random()*35,
        speed: i === 0 ? 45 + random()*7 : pace + random()*10 - 5,
        apex: direction * (1 + random()*4),
        exit: -direction * (1 + random()*4),
      }
    })
    this.corner = 0
  }

  step(dt) {
    if (this.done) return
    if (this.start === null || this.time + dt*1000 < this.start) {
      super.step(dt)
      return
    }
    if (this.s > this.plan[this.corner]?.end) this.corner++
    const turn = this.plan[this.corner]
    let target = this.cruise
    let line = this.plan[this.corner-1]?.exit ?? 3.5
    if (turn) {
      const progress = (this.s-turn.start)/(turn.end-turn.start)
      if (this.s >= turn.brakeAt && progress < .66) target = turn.speed
      // Ease from the previous exit to the inside of the bend and back out.
      line += (turn.apex-line)*smooth((progress+.1)/.46)
      line += (turn.exit-line)*smooth((progress-.42)/.48)
    }
    // Anticipate road curvature and correct lateral displacement and heading.
    const advance = this.speed*.18
    const yaw = (bearing(this.s+advance)-bearing(this.s))/.18
      + .15*(line-this.x) - 3.6*this.slip
    this.input.right = yaw > this.yaw+.015
    this.input.left = yaw < this.yaw-.015
    this.input.gas = this.boost > 0 || this.speed < target
    this.input.brake = !this.boost && this.speed > target+5
    super.step(dt)
  }
}

// Hold the data needed to render a frame, including a copy of the controls.
// The renderer can then draw the delivered view without storing GPU images.
function capture(car) {
  const {s,x,slip,speed,yaw,boost,impact,checkpoint,time,elapsed,done,input} = car
  return {s,x,slip,speed,yaw,boost,impact,checkpoint,time,elapsed,done,input:{...input},
    rival:car.rival && capture(car.rival)}
}

export class Drive {
  constructor(profile, random = Math.random) {
    this.car = new Race(profile.command)
    this.car.rival = new Rival(random)
    this.tick = 0
    this.screen = capture(this.car)
    this.configure(profile)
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

  step() {
    if (this.screen.done) return
    const {car,profile} = this
    this.tick++
    if (!car.done) {
      car.rival.start = car.start
      car.rival.step(1 / physicsHz)
    }
    car.step(1 / physicsHz)
    if (!profile.fps || car.start === null) return

    // Keep the receiver clock ticking after the car crosses the finish until
    // the operator sees the final camera frame.
    const now = this.tick * 1000 / physicsHz
    if (!this.finalCaptured && this.tick % (physicsHz / profile.fps) === 0) {
      this.frames.push({arrives: now + profile.delivery, frame: capture(car)})
      this.finalCaptured = car.done
    }
    while (this.frames.length && this.frames[0].arrives <= now) {
      this.screen = this.frames.shift().frame
    }
  }

  // When the player wins, complete the independent rival's remaining drive
  // without making the player wait at the finish line.
  result() {
    if (!this.screen.done) return null
    const {rival,elapsed} = this.car
    while (!rival.done) rival.step(1 / physicsHz)
    return {player:elapsed, ai:rival.elapsed, margin:rival.elapsed-elapsed}
  }
}
