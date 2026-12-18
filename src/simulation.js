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
export const videoMs = 20 + 30 + 25 // Capture, encode, decode (scenario estimates).

export function responseMs(route, mode) {
  switch (mode) {
    case 'remote': return (route.id === carLink.id ? 0 : route.rtt) + carLink.rtt + videoMs
    case 'ping': return route.rtt
    case 'light': return route.light
    case 'zero': return 0
    default: throw new Error('Unknown delay mode')
  }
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
