import {flight} from './simulation.js'

// Speed at the top of each gear in m/s. Hysteresis keeps a steady throttle
// near a shift point from flipping the gearbox back and forth.
const redline = [17, 27, 38, 50, 63, 80]
export function transmission(speed,gear,throttle) {
  while (gear<redline.length-1 && speed>redline[gear]) gear++
  while (gear>0 && speed<redline[gear-1]*.86) gear--
  const rpm = Math.max(throttle ? 2450 : 1250, 8100*speed/redline[gear])
  return {gear,rpm}
}

const tau = Math.PI*2
const clamp = x => Math.min(1,Math.max(0,x))
const random = () => Math.random()*2-1

function buffer(ctx,seconds,generate) {
  const data=ctx.createBuffer(1,Math.round(ctx.sampleRate*seconds),ctx.sampleRate)
  generate(data.getChannelData(0),ctx.sampleRate)
  return data
}

// Synthesize a loop at 3000 RPM. Each crank cycle has eight firing pulses
// with uneven bank pressure, exhaust resonances and a noisy intake transient.
function motorLoop(ctx,intake) {
  return buffer(ctx,.8,(data,rate)=>{
    const pattern=intake ? [1,.48,.6,.93,.51,.94,.74,.45] : [1,.42,.84,.36,.54,.92,.31,.7]
    for(let pulse=0;pulse<160;pulse++){
      const start=Math.round((pulse+random()*.035)*data.length/160)
      const pressure=pattern[pulse%8]*(1+random()*.13)
      for(let i=0;i<rate*.032;i++){
        const t=i/rate
        const ring=intake
          ? Math.sin(tau*380*t)+.52*Math.sin(tau*785*t)+.7*random()
          : Math.sin(tau*102*t)+.48*Math.sin(tau*195*t)+.25*Math.sin(tau*310*t)+.15*random()
        const env=(1-Math.exp(-t*4800))*Math.exp(-t*(intake?520:200))
        data[(start+i+data.length)%data.length]+=ring*pressure*env
      }
    }
    for(let i=0;i<data.length;i++)data[i]=Math.tanh(data[i]*1.5)
  })
}

// Two different impact sounds. The rail has a ringing metallic tail, while
// car contact has a low body thump followed by a short cluster of rattles.
function crash(ctx,wall) {
  return buffer(ctx,wall ? .68 : .43,(data,rate)=>{
    let low=0
    for(let i=0;i<data.length;i++){
      const t=i/rate,noise=random()
      low+=.16*(noise-low)
      const thump=Math.sin(tau*(53*t+.78*(1-Math.exp(-80*t))))*Math.exp(-t*18)
      const metal=wall
        ? (.17*Math.sin(tau*667*t)+.1*Math.sin(tau*1042*t)+.08*Math.sin(tau*1640*t))*Math.exp(-t*9)
        : (.27*Math.sin(tau*165*t)+.12*Math.sin(tau*307*t))*Math.exp(-t*16)
      const gravel=low*(1.3+.6*Math.sin(t*157))*Math.exp(-t*12)
      data[i]=Math.tanh(.85*thump+metal+gravel+noise*.56*Math.exp(-t*58))
    }
  })
}

export function raceAudio(ctx) {
  const volume=ctx.createGain()
  volume.gain.value=0
  const limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-13
  limiter.knee.value=10
  limiter.ratio.value=6
  limiter.attack.value=.003
  limiter.release.value=.15
  volume.connect(limiter).connect(ctx.destination)

  const exhaust=motorLoop(ctx,false),intake=motorLoop(ctx,true)
  const noise=buffer(ctx,1.5,data=>{for(let i=0;i<data.length;i++)data[i]=random()})
  const rail=crash(ctx,true),body=crash(ctx,false)
  const splash=buffer(ctx,.65,(data,rate)=>{
    let wave=0
    for(let i=0;i<data.length;i++){
      const t=i/rate
      wave+=.08*(random()-wave)
      data[i]=(wave*3+random()*.4)*Math.min(1,t*80)*Math.exp(-t*5)
    }
  })
  const shift=buffer(ctx,.09,(data,rate)=>{
    for(let i=0;i<data.length;i++){
      const t=i/rate
      data[i]=(Math.sin(tau*125*t)+random()*.35)*Math.exp(-t*52)
    }
  })
  function play(data,pan,level,rate=1) {
    const source=ctx.createBufferSource(),gain=ctx.createGain(),panner=ctx.createStereoPanner()
    source.buffer=data
    source.playbackRate.value=rate
    gain.gain.value=level
    panner.pan.value=pan
    source.connect(gain).connect(panner).connect(volume)
    source.start()
  }
  function loop(data,type,hz,q=.7) {
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
    const gain=ctx.createGain(),panner=ctx.createStereoPanner()
    filter.type=type
    filter.frequency.value=hz
    filter.Q.value=q
    source.buffer=data
    source.loop=true
    gain.gain.value=0
    source.connect(filter).connect(gain).connect(panner).connect(volume)
    source.start()
    return (level,rate=1,pan=0,cutoff=hz)=>{
      const now=ctx.currentTime
      gain.gain.setTargetAtTime(level,now,.028)
      source.playbackRate.setTargetAtTime(rate,now,.042)
      filter.frequency.setTargetAtTime(cutoff,now,.035)
      panner.pan.setTargetAtTime(pan,now,.035)
    }
  }
  function engine(rival) {
    const pipes=loop(exhaust,'lowpass',1600)
    const air=loop(intake,'bandpass',1250,.8)
    let gear=0,shiftEnd=0
    return (car,level,pan)=>{
      const throttle=car.input.gas && !car.input.brake
      if(!car.elapsed){gear=0;shiftEnd=0}
      const next=transmission(car.speed,gear,throttle)
      if(gear!==next.gear){
        if(!rival)play(shift,0,.15)
        gear=next.gear
        shiftEnd=car.time+95
      }
      const load=(throttle ? 1-.9*car.recovery : .4)*(car.time<shiftEnd ? .35 : 1)
      const rev=next.rpm/8100
      const pitch=next.rpm/3000*(rival ? .93 : 1)*(1+.008*Math.sin(car.time*.045))
      pipes(level*(.19+load*.28),pitch,pan,380+rev*650+load*1250)
      air(level*rev*load*.3,pitch,pan,650+rev*1200)
    }
  }
  const player=engine(false),opponent=engine(true),passing=engine(true)
  const road=loop(noise,'lowpass',620),scrape=loop(noise,'bandpass',2050,1.6)
  const skid=loop(noise,'bandpass',1260,14),turbo=loop(noise,'bandpass',2700,2.7)
  let splashed=false,audible=false,lastWall,lastContact,lastTime=-1
  function enable(on) {
    if(on===audible)return
    audible=on
    volume.gain.setTargetAtTime(on ? .76 : 0,ctx.currentTime,.012)
  }
  function update(car) {
    if(!audible || car.time===lastTime)return
    lastTime=car.time
    const speed=clamp(car.speed/75)
    player(car,car.done ? .55*Math.exp(-1.1*car.airtime) : 1,0)
    if(!car.done)splashed=false
    if(car.done && !splashed && flight(car).splash>=0){
      play(splash,0,1.35)
      splashed=true
    }
    const other=car.rival,dx=other.x-car.x,gap=other.s-car.s
    const distance=Math.hypot(dx,gap)
    const pan=dx/(distance+1)
    opponent(other,other.done?0:.55/(1+(distance/11)**2),pan)
    // Mix the nearest passing engine, keeping the number of audio loops fixed.
    let nearest=null,range=36
    for(const driver of car.traffic){
      if(driver.done)continue
      const distance=Math.hypot(driver.x-car.x,driver.s-car.s)
      if(distance<range){nearest=driver;range=distance}
    }
    if(nearest && !car.done){
      passing(nearest,.43*(1-range/36)**2,(nearest.x-car.x)/(range+1))
    }else passing(other,0,0)
    road(car.done ? (splashed ? 0 : .32*speed) : .18*speed**1.5,1,0,380+speed*980)
    skid(car.done ? 0 : clamp((Math.abs(car.slip)-.11)*4)*speed*.27,1,0,900+speed*420)
    turbo(.19*clamp(car.boost*3),1,0,1300+speed*1400)
    scrape(clamp(car.scrape*3)*speed*.47,1,Math.sign(car.x)*.75,900+speed*1900)
    if(car.wall && car.wall!==lastWall && car.time-car.wall.time<250)
      play(rail,car.wall.side*.65,.18+car.wall.strength*.76,.98+random()*.13)
    if(car.contact && car.contact!==lastContact && car.time-car.contact.time<250)
      play(body,car.contact.side*.7,.22+car.contact.strength*.85,.93+random()*.11)
    lastWall=car.wall
    lastContact=car.contact
  }
  return {enable,update}
}
