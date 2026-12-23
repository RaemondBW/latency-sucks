import {test} from 'node:test'
import assert from 'node:assert/strict'
import {transmission,impactMix} from '../src/audio.js'
import {resolveContact, carHalfWidth} from '../src/contact.js'
import {Race, routes, field, finish, flight, height, bearing, boosts, halfWidth, timing, Drive, cameraDefaults, physicsHz, lightsOut} from '../src/simulation.js'
import {readFileSync} from 'node:fs'

test('snapshot medians and vacuum floor',()=>{
  const observations=JSON.parse(readFileSync(new URL('./pings.json',import.meta.url)))
  for(const r of routes){
    assert.ok(r.light>=0&&r.rtt>r.light)
    if(r.id==='sf'){
      assert.equal(r.light,0)
      assert.equal(r.rtt,28)
    }else{
      const averages=observations[r.city].sort((a,b)=>a-b)
      assert.equal(averages.length,24)
      assert.ok(Math.abs((averages[11]+averages[12])/2-r.rtt)<1e-6)
    }
  }
  assert.equal(routes.find(r=>r.id==='mnl').light.toFixed(1),'74.8')
})

const manila=routes.find(r=>r.id==='mnl')
const tickMs=1000/physicsHz

test('control and video share one round trip including the SF cellular hop',()=>{
  for(const route of routes){
    const network=route.id==='sf'?28:route.rtt+28
    const profile=timing(route,'remote')
    assert.equal(profile.command,network/2+15)
    assert.equal(profile.delivery,network/2+10+30+30+20+8)
    assert.ok(Math.abs(profile.total-(network+15+98+500/30))<1e-6)
    assert.equal(timing(route,'ping').total,route.rtt)
    assert.equal(timing(route,'light').total,route.light)
    assert.equal(timing(route,'zero').total,0)
  }
})

test('controls and releases reach the car first and appear on the next delivered frame',()=>{
  for(const fps of [30,60]){
    const profile=timing(manila,'remote',{...cameraDefaults,fps})
    // Exercise every phase between a key press and a camera exposure.
    for(let phase=0;phase<physicsHz/fps;phase++){
      const d=new Drive(profile)
      for(let i=0;i<phase;i++)d.step()
      for(const down of [true,false]){
        const sent=d.car.time
        d.car.send('gas',down)
        while(!!d.car.input.gas!==down && d.car.time-sent<500)d.step()
        const acted=d.car.time
        assert.ok(acted>=sent+profile.command && acted<sent+profile.command+tickMs)
        assert.equal(!!d.screen.input.gas,!down)
        while(!!d.screen.input.gas!==down && d.car.time-sent<500)d.step()
        assert.equal(d.screen.input.gas,down)
        assert.ok(d.screen.time>=acted && d.screen.time<acted+1000/fps)
        const age=d.car.time-d.screen.time
        assert.ok(age>=profile.delivery && age<profile.delivery+tickMs)
      }
    }
  }
})

test('buffering adds exactly 100 ms of video delay without changing vehicle motion',()=>{
  const fast=new Drive(timing(manila,'remote'),()=>.5)
  const slow=new Drive(timing(manila,'remote',{...cameraDefaults,buffer:130}),()=>.5)
  for(const drive of [fast,slow])drive.car.send('gas',true)
  const history=[]
  for(let i=0;i<physicsHz*2;i++){
    fast.step()
    slow.step()
    assert.equal(fast.car.s,slow.car.s)
    history.push(fast.screen.s)
    if(i>=24)assert.equal(slow.screen.s,history[i-24])
  }
  assert.ok(slow.screen.s<fast.screen.s)
})

test('switching modes flushes queued frames without revealing a future state',()=>{
  const d=new Drive(timing(manila,'remote'))
  d.car.send('gas',true)
  for(let i=0;i<physicsHz;i++)d.step()
  const seen=d.screen.s
  assert.ok(d.car.s>seen)
  d.configure(timing(manila,'remote',{...cameraDefaults,buffer:200}))
  for(let i=0;i<40;i++)d.step()
  assert.equal(d.screen.s,seen)
  d.configure(timing(manila,'zero'))
  assert.equal(d.screen.s,d.car.s)
  assert.equal(d.frames.length,0)
  d.configure(timing(manila,'remote'))
  const frozen=d.screen.s
  d.step()
  assert.equal(d.screen.s,frozen)
})

test('the delayed camera follows the jump while the race clock stays frozen',()=>{
  const d=new Drive(timing(manila,'remote'))
  d.car.send('gas',true)
  for(let i=0;i<physicsHz*60 && !d.car.done;i++)d.step()
  assert.equal(d.car.done,true)
  const finishTime=d.car.elapsed
  assert.equal(d.screen.done,false)
  for(let i=0;i<physicsHz && !d.screen.done;i++)d.step()
  assert.ok(d.screen.done)
  assert.equal(d.screen.elapsed,finishTime)
  assert.equal(d.screen.s,finish)
  const result=d.result()
  assert.equal(result.player,finishTime)
  assert.ok(result.margin<0)
  assert.ok(d.screen.airtime<d.car.airtime)
  for(let i=0;i<physicsHz;i++)d.step()
  assert.ok(flight(d.screen).y>height(finish))
  for(let i=0;i<6*physicsHz&&!d.screen.landed;i++)d.step()
  assert.ok(d.screen.landed)
  assert.ok(Math.abs(flight(d.screen).y)<1e-6)
  assert.equal(d.screen.elapsed,finishTime)
  assert.deepEqual(d.result(),result)
  assert.equal(d.frames.length,0)
})

test('a win shows at the line without skipping the jump, even if the rival finishes after splashdown',()=>{
  for(const mode of ['zero','remote']){
    for(const gap of [45,480]){
      const d=new Drive(timing(manila,mode),()=>.5)
      Object.assign(d.car,{s:finish-1,speed:55})
      Object.assign(d.car.rival,{s:finish-gap,speed:55})
      d.car.send('gas',true)
      for(let i=0;i<physicsHz && !d.screen.done;i++)d.step()
      assert.ok(d.screen.done && d.screen.airtime<.04)
      const player=d.screen.elapsed
      const before=d.car.airtime
      assert.deepEqual(d.result(),{player,ai:null,margin:null})
      assert.equal(d.car.airtime,before)
      assert.ok(!d.car.rival.done)
      for(let i=0;i<physicsHz*12 && !d.screen.rival.done;i++)d.step()
      assert.equal(d.screen.landed,gap===480)
      const result=d.result()
      assert.equal(result.player,player)
      assert.ok(result.ai>player && result.margin===result.ai-player)
      for(let i=0;i<physicsHz*6 && !d.complete;i++)d.step()
      assert.ok(d.complete)
      assert.deepEqual(d.result(),result)
      assert.equal(d.frames.length,0)
    }
  }
})

test('every control edge is delayed, including the offset since the last frame',()=>{
  for(const key of ['gas','left','right','brake']){
    const race=new Race(157.428)
    race.send(key,true,10)
    race.send(key,false,20)
    for(let i=1;i<=180;i++){
      race.step(.001)
      assert.equal(!!race.input[key],i>=168&&i<178)
    }
  }
})

test('a zero-delay press applies on the next simulation step',()=>{
  const r=new Race(0)
  r.send('gas',true)
  r.step(1/240)
  assert.ok(r.speed>0)
  r.send('brake',true)
  r.step(1/240)
  assert.equal(r.speed,0)
})

test('a mid-run switch drains pending transitions in order and marks a mixed run',()=>{
  const r=new Race(157)
  r.send('gas',true)
  r.send('right',true)
  r.step(.05)
  r.send('right',false)
  r.changeDelay(28)
  r.step(.001)
  assert.ok(r.input.right&&r.input.gas&&r.mixed)
  r.step(.028)
  assert.equal(r.input.right,false)
  assert.equal(r.queue.length,0)
})

test('the boost lane only accelerates the car inside the pad',()=>{
  for(const x of [0,5]){
    const r=new Race(0)
    Object.assign(r,{s:boosts[0]-.1,speed:50,x})
    r.send('gas',true)
    r.step(1/240)
    assert.equal(r.boost>0,x===0)
  }
})

test('steering changes position, barriers contain the car and the finish stops the clock',()=>{
  const r=new Race(28)
  r.send('gas',true)
  r.send('left',true)
  for(let i=0;i<180;i++)r.step(1/240)
  assert.ok(r.x<0)
  r.send('left',false)
  for(let i=0;i<60*240&&!r.done;i++){
    r.step(1/240)
    assert.ok(Math.abs(r.x)<halfWidth)
  }
  assert.equal(r.s,finish)
  assert.equal(r.checkpoint,4)
  const time=r.elapsed
  r.step(.5)
  assert.equal(r.elapsed,time)
})

test('the launch requires a new press after the delivered lights-out frame at every camera phase',()=>{
  for(const fps of [30,60]){
    const profile=timing(manila,'remote',{...cameraDefaults,fps})
    const frameTicks=physicsHz/fps
    for(let phase=0;phase<frameTicks;phase++){
      const d=new Drive(profile,()=>.5)
      for(let i=0;i<phase;i++)d.step()
      d.send('gas',true,7)
      const lights=new Set()
      while(d.car.lights!==lightsOut && d.tick<physicsHz*4){
        lights.add(d.screen.lights)
        assert.equal(d.car.elapsed,0)
        assert.equal(d.car.rival.s,0)
        assert.equal(d.car.s,0)
        d.step()
      }
      const start=d.tick
      assert.deepEqual([...lights],[0,1,2,3,4,5])
      assert.equal(d.car.rival.start,d.car.start)
      assert.ok(d.car.rival.speed>0)
      assert.equal(d.screen.rival.speed,0)
      assert.equal(d.car.queue.length,0)
      // Even a press after the rival starts is too early if the camera
      // still shows red.
      d.send('gas',false)
      d.send('gas',true)
      while(d.screen.lights!==lightsOut && d.tick<physicsHz*5)d.step()
      const visible=d.tick
      assert.equal(visible,Math.ceil(start/frameTicks)*frameTicks+Math.ceil(profile.delivery/tickMs))
      assert.equal(d.screen.rival.time,d.screen.time)
      assert.ok(d.screen.rival.s>0 && d.screen.rival.s<d.car.rival.s)
      assert.equal(d.car.queue.length,0)
      d.send('gas',true) // repeated keydown while still held
      const reactionTicks=physicsHz/4
      for(let i=0;i<reactionTicks;i++)d.step()
      assert.equal(d.car.speed,0)
      assert.equal(d.car.launchDelay,null)
      d.send('gas',false)
      d.send('gas',true)
      assert.equal(d.car.queue.length,1)
      assert.equal(d.car.queue[0].sent,d.car.time)
      while(!d.car.speed && d.tick<physicsHz*6)d.step()
      const launch=d.tick
      assert.equal(launch-visible,reactionTicks+Math.ceil(profile.command/tickMs))
      for(let i=0;i<physicsHz;i++)d.step()
      assert.equal(d.screen.launchDelay,(launch-start)*1000/physicsHz)
    }
  }
})

test('holding from the grid never launches the car, even at zero lag',()=>{
  for(const mode of ['zero','light','ping','remote']){
    const profile=timing(manila,mode)
    const d=new Drive(profile,()=>.5)
    d.send('gas',true,7)
    for(let i=0;i<physicsHz*5;i++)d.step()
    assert.equal(d.screen.lights,lightsOut)
    assert.ok(d.screen.rival.s>0)
    assert.equal(d.car.s,0)
    assert.equal(d.car.launchDelay,null)
    d.send('gas',false)
    d.send('gas',true)
    const sent=d.car.time
    for(let i=0;i<physicsHz && !d.car.speed;i++)d.step()
    assert.ok(d.car.speed>0)
    assert.ok(Math.abs(d.car.time-sent-profile.command)<=tickMs+1e-6)
  }
})

test('analog steering, direction changes and centering all respect command latency',()=>{
  const d=new Drive(timing(manila,'remote'),()=>.5)
  d.send('gas',true)
  d.send('gas',false)
  for(let i=0;i<physicsHz*4;i++)d.step()
  d.send('gas',true)
  for(let i=0;i<physicsHz;i++)d.step()
  const ticks=Math.ceil(d.profile.command/tickMs)
  let previous=0
  for(const value of [.4,-1,0]){
    d.send('steer',value)
    for(let i=1;i<ticks;i++)d.step()
    assert.equal(d.car.input.steer??0,previous)
    const yaw=d.car.yaw
    d.step()
    assert.equal(d.car.input.steer,value)
    assert.equal(d.car.input.gas,true)
    const expected=yaw+(value*.94-yaw)*(1-Math.exp(-10/physicsHz))
    assert.ok(Math.abs(d.car.yaw-expected)<1e-8)
    previous=value
  }
  for(let i=0;i<physicsHz;i++)d.step()
  assert.equal(d.screen.input.steer,0)
  assert.ok(Math.abs(d.car.yaw)<.001)
})

test('releasing controls before lights-out leaves the player parked while the field races',()=>{
  const d=new Drive(timing(manila,'remote'),()=>.5)
  const ahead=d.car.traffic[0].s
  d.send('gas',true)
  d.send('left',true)
  for(let i=0;i<physicsHz;i++)d.step()
  assert.equal(d.car.traffic[0].s,ahead)
  d.send('gas',false)
  d.send('left',false)
  for(let i=0;i<physicsHz*3;i++)d.step()
  assert.equal(d.screen.lights,lightsOut)
  assert.ok(d.screen.elapsed>0 && d.screen.rival.s>0 && d.screen.traffic[0].s>ahead)
  assert.equal(d.car.s,0)
  assert.equal(d.car.launchDelay,null)
  assert.ok(!d.car.input.gas && !d.car.input.left)
  const expected=d.car.elapsed+d.profile.command
  d.send('gas',true)
  for(let i=0;i<physicsHz;i++)d.step()
  assert.ok(d.screen.speed>0)
  assert.ok(Math.abs(d.screen.launchDelay-expected)<tickMs)
})

test('rival clears traffic in under 30 seconds with all four boosts at varied corner speeds',()=>{
  const times=[]
  for(const choice of [.05,.5,.95]){
    const d=new Drive(timing(manila,'remote'),()=>choice)
    const ai=d.car.rival
    d.send('gas',true)
    d.send('gas',false)
    const pads=[]
    for(let i=0;i<physicsHz*40&&!ai.done;i++){
      const before=ai.s
      d.step()
      if(before<boosts[pads.length] && ai.s>=boosts[pads.length]){
        assert.ok(ai.boost>0 && ai.input.gas)
        pads.push(ai.s)
      }
    }
    assert.equal(pads.length,boosts.length)
    assert.equal(ai.checkpoint,4)
    assert.ok(ai.done && ai.elapsed<30000)
    assert.equal(ai.contact,null)
    assert.equal(ai.wall,null)
    times.push(ai.elapsed)
  }
  assert.ok(times[0]>times[2])
})

test('a clean line can beat the rival and both cars jump independently',()=>{
  const d=new Drive(timing(manila,'zero'),()=>.95)
  const car=d.car
  d.send('gas',true)
  d.send('gas',false)
  for(let i=0;i<physicsHz*4 && d.screen.lights!==lightsOut;i++)d.step()
  d.send('gas',true)
  for(let i=0;i<physicsHz*45&&!car.landed;i++){
    // 30 Hz keyboard steering. Stay centered and keep the throttle open.
    if(i%8===0){
      const yaw=(bearing(car.s+car.speed*.18)-bearing(car.s))/.18-.15*car.x-3.6*car.slip
      d.send('right',yaw>car.yaw+.08)
      d.send('left',yaw<car.yaw-.08)
    }
    d.step()
  }
  assert.equal(car.passed,field.length)
  assert.ok(car.landed && car.rival.done)
  assert.ok(car.rival.airtime>0 && car.rival.airtime<car.airtime)
  const result=d.result()
  assert.ok(result.margin>0 && result.margin<1000)
  assert.equal(result.margin,result.ai-result.player)
  assert.deepEqual(d.result(),result)
})

test('the AI commits to a pass and takes the open side of a boost',()=>{
  const d=new Drive(timing(manila,'zero'),()=>.5)
  const car=d.car,ai=car.rival
  Object.assign(car,{s:118,x:1,speed:33})
  Object.assign(ai,{s:105,x:0,speed:52})
  car.send('gas',true)
  for(let i=0;i<physicsHz*2&&ai.s<boosts[0];i++)d.step()
  assert.ok(ai.s>car.s && ai.x>car.x)
  assert.ok(ai.boost && !ai.contact)
})

test('a hard rear-end hit penalizes the striking car and pushes the leader forward',()=>{
  const a=new Race(0),b=new Race(0)
  const limit=halfWidth-carHalfWidth
  Object.assign(a,{s:100,speed:55,boost:.8})
  Object.assign(b,{s:104,speed:30,x:3,boost:.8})
  resolveContact(a,b,limit)
  assert.equal(a.contact,null)
  b.x=0
  resolveContact(a,b,limit)
  assert.equal(a.contact.front,1)
  assert.equal(b.contact.front,-1)
  assert.ok(b.s-a.s>=4.36 && b.speed>a.speed)
  assert.equal(b.speed,45.5)
  assert.equal(b.crash,null)
  assert.equal(b.boost,.8)
  assert.ok(a.speed<26)
  assert.equal(a.boost,0)
  assert.equal(a.crash.lost,55-a.speed)
})

test('side contact pushes both cars apart without pushing a car through the wall',()=>{
  const a=new Race(0),b=new Race(0)
  const limit=halfWidth-carHalfWidth
  Object.assign(a,{s:10,x:limit-2.5,speed:40,slip:.08})
  Object.assign(b,{s:10,x:limit,speed:40})
  resolveContact(a,b,limit)
  assert.ok(b.x<=limit && b.x-a.x>=2*carHalfWidth)
  assert.ok(a.contact.side>.9 && b.contact.side<-.9)
  assert.ok(a.slip<.08 && b.slip>0)
  assert.equal(a.crash,null)
  assert.equal(b.crash,null)
})

test('collision feedback waits for the delivered frame',()=>{
  const d=new Drive(timing(manila,'remote'),()=>.5)
  d.car.send('gas',true)
  d.car.send('right',true)
  for(let i=0;i<physicsHz*2&&!d.car.contact;i++)d.step()
  const hit=d.car.contact
  assert.ok(hit)
  assert.equal(d.screen.contact,null)
  for(let i=0;i<physicsHz&&!d.screen.contact;i++)d.step()
  assert.equal(d.screen.contact,hit)
  assert.ok(d.car.time-hit.time>=d.profile.delivery)
})

test('a wall hit slows the car once and continued contact scrapes',()=>{
  const car=new Race(0)
  const limit=halfWidth-carHalfWidth
  Object.assign(car,{s:25,x:-limit,speed:40,slip:-.18})
  car.send('gas',true)
  car.step(1/physicsHz)
  const hit=car.wall
  const after=car.speed
  assert.ok(after<30 && hit.side===-1 && car.scrape>0)
  car.slip=-.1
  car.step(1/physicsHz)
  assert.equal(car.wall,hit)
  assert.ok(Math.abs(car.speed-after)<.1)
})

test('engine revs drop on upshift without hunting between gears',()=>{
  const before=transmission(17,0,true)
  const after=transmission(17.1,before.gear,true)
  assert.ok(after.rpm<before.rpm)
  assert.equal(transmission(16.9,after.gear,true).gear,1)
  assert.equal(transmission(11,after.gear,false).gear,0)
})

test('the rolling field launches with the race and uses the same delayed video feed',()=>{
  const d=new Drive(timing(manila,'remote'),()=>.5)
  const start=d.car.traffic.map(driver=>driver.s)
  assert.equal(start.length,field.length)
  assert.ok(start.every((s,i)=>s>0 && (!i || s>start[i-1])))
  d.car.send('gas',true,50)
  for(let i=0;i<10;i++)d.step()
  assert.deepEqual(d.car.traffic.map(driver=>driver.s),start)
  for(let i=0;i<physicsHz;i++)d.step()
  for(const [i,driver] of d.screen.traffic.entries()){
    assert.equal(driver.time,d.screen.time)
    assert.ok(driver.s>start[i] && driver.s<d.car.traffic[i].s)
  }
})

test('a pass counts once after clearing the car and appears with the video',()=>{
  const d=new Drive(timing(manila,'remote'),()=>.5)
  const car=d.car,first=car.traffic[0]
  car.s=first.s+4.3
  car.speed=55
  car.send('gas',true)
  d.step()
  assert.equal(car.passed,0)
  for(let i=0;i<4;i++)d.step()
  assert.equal(car.passed,1)
  assert.equal(d.screen.passed,0)
  for(let i=0;i<physicsHz/3;i++)d.step()
  assert.equal(d.screen.passed,1)
  assert.equal(d.screen.lastPass,field[0].name)
  first.s=car.s+8
  for(let i=0;i<physicsHz/2;i++)d.step()
  assert.ok(car.s>first.s+4.5)
  assert.equal(car.passed,1)
})

test('traffic collides with the player and with other drivers',()=>{
  for(const playerDriving of [true,false]){
    const d=new Drive(timing(manila,'zero'),()=>.5)
    const [first,second]=d.car.traffic
    const [rear,front]=playerDriving?[d.car,first]:[first,second]
    rear.s=front.s-4.4
    rear.speed=50
    rear.x=front.x
    d.car.send('gas',true)
    d.step()
    assert.ok(rear.contact && front.contact)
    assert.ok(rear.speed<50 && front.speed>front.cruise)
  }
})

test('a leading rival stays on its own pace through boosts and bends when the player slows',()=>{
  const stopped=new Drive(timing(manila,'zero'),()=>.5)
  const moving=new Drive(timing(manila,'zero'),()=>.5)
  for(const d of [stopped,moving]){
    d.car.send('gas',true)
    d.car.send('brake',true)
    for(let i=0;i<4*physicsHz;i++)d.step()
  }
  moving.car.send('brake',false)
  let boosted=false
  for(let i=0;i<5*physicsHz;i++){
    stopped.step()
    moving.step()
    const ai=moving.car.rival
    assert.equal(ai.speed,stopped.car.rival.speed)
    assert.equal(ai.s,stopped.car.rival.s)
    if(ai.boost>0){
      boosted=true
      assert.ok(ai.input.gas && !ai.input.brake)
    }
  }
  assert.ok(boosted && moving.car.s>100 && stopped.car.s===0)
})

test('the rival can finish while the player is still recovering from repeated crashes',()=>{
  const d=new Drive(timing(manila,'remote'),()=>.5)
  d.car.send('gas',true)
  for(let i=0;i<physicsHz*45&&!d.screen.rival.done;i++)d.step()
  assert.ok(d.screen.crash && d.screen.rival.done)
  assert.ok(d.screen.s<finish-100)
  assert.equal(d.result(),null)
})

test('soft taps stay muted while hard rail and body impacts have different mixes',()=>{
  const tap=impactMix(.25,false)
  const body=impactMix(1,false)
  const rail=impactMix(1,true)
  assert.equal(tap.crunch,0)
  assert.equal(tap.rail,0)
  assert.ok(tap.thud<body.thud/3)
  assert.ok(rail.rail>body.rail && body.crunch>rail.crunch)
  assert.ok(body.pitch<tap.pitch)
})

test('a direct wall hit costs much more than a scrape and briefly cuts power and boost',()=>{
  const hit=slip=>{
    const car=new Race(0)
    Object.assign(car,{s:20,x:halfWidth-carHalfWidth,speed:55,slip,boost:.9})
    car.send('gas',true)
    car.step(1/physicsHz)
    return car
  }
  const light=hit(.03),hard=hit(.35)
  assert.ok(light.speed>45 && light.boost>0 && !light.crash)
  assert.ok(hard.speed<13 && hard.crash.lost>42)
  assert.equal(hard.boost,0)
  assert.equal(hard.recovery,1)
  const after=hard.speed
  hard.send('left',true)
  hard.step(1/physicsHz)
  assert.ok(hard.yaw<0 && hard.speed-after<.02)
  hard.send('left',false)
  hard.x=0
  hard.s=boosts[0]-.01
  hard.step(1/physicsHz)
  assert.equal(hard.boost,0)
  for(let i=0;i<physicsHz;i++)hard.step(1/physicsHz)
  assert.equal(hard.recovery,0)
  hard.s=boosts[1]-.01
  hard.x=0
  hard.step(1/physicsHz)
  assert.ok(hard.boost>0)
})

test('hard side impacts cost both cars speed and boost',()=>{
  const a=new Race(0),b=new Race(0)
  Object.assign(a,{s:10,x:-1.3,speed:50,slip:.25,boost:.6})
  Object.assign(b,{s:10,x:1.3,speed:50,slip:-.25,boost:.6})
  resolveContact(a,b,halfWidth-carHalfWidth)
  for(const car of [a,b]){
    assert.ok(car.speed<40 && car.recovery>0)
    assert.equal(car.boost,0)
  }
})

test('crash warning and recovery arrive on the same frame as the speed loss',()=>{
  const d=new Drive(timing(manila,'remote'),()=>.5)
  Object.assign(d.car,{s:20,x:halfWidth-carHalfWidth,speed:55,slip:.35})
  d.car.send('gas',true)
  d.step()
  const hit=d.car.crash
  assert.ok(hit)
  assert.equal(d.screen.crash,null)
  for(let i=0;i<physicsHz&&!d.screen.crash;i++)d.step()
  assert.equal(d.screen.crash,hit)
  assert.ok(d.screen.speed<13 && d.screen.recovery>.9)
  assert.ok(d.screen.recovery>d.car.recovery)
})
