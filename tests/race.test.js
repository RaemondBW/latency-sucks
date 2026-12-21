import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Race, routes, finish, boosts, halfWidth, timing, Drive, cameraDefaults, physicsHz} from '../src/simulation.js'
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
  const fast=new Drive(timing(manila,'remote'))
  const slow=new Drive(timing(manila,'remote',{...cameraDefaults,buffer:130}))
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

test('race clock stops at the car and the result waits for the finish frame',()=>{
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
  assert.equal(d.frames.length,0)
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

test('rival starts on the throttle timestamp, before a delayed player, and shares the camera',()=>{
  const d=new Drive(timing(manila,'remote'))
  for(let i=0;i<physicsHz;i++)d.step()
  assert.equal(d.car.rival.s,0)
  d.car.send('gas',true,10)
  d.step()
  d.step()
  assert.equal(d.car.rival.s,0)
  d.step()
  assert.equal(d.car.rival.start,d.car.start)
  assert.equal(d.car.rival.delay,0)
  assert.ok(d.car.rival.speed>0)
  assert.equal(d.car.speed,0)
  assert.equal(d.screen.rival.speed,0)
  for(let i=0;i<physicsHz;i++)d.step()
  assert.ok(d.screen.rival.s>0)
  assert.ok(d.screen.rival.s<d.car.rival.s)
  assert.equal(d.screen.rival.time,d.screen.time)
  assert.equal(d.result(),null)
})

function raceAgainstRival(mode,choice) {
  const d=new Drive(timing(manila,mode),()=>choice)
  d.car.send('gas',true)
  let usedBoost=false
  for(let i=0;i<60*physicsHz&&!d.screen.done;i++){
    d.step()
    if(d.car.rival.boost>0)usedBoost=true
  }
  const result=d.result()
  assert.ok(result)
  assert.ok(usedBoost)
  assert.equal(d.car.rival.s,finish)
  assert.equal(d.car.rival.checkpoint,4)
  assert.equal(result.margin,result.ai-result.player)
  assert.deepEqual(d.result(),result)
  return result
}

test('the AI has no latency and no pace adjustment based on the player',()=>{
  const remote=raceAgainstRival('remote',.5)
  const zero=raceAgainstRival('zero',.5)
  assert.equal(remote.ai,zero.ai)
  assert.ok(remote.player>zero.player)
})

test('randomized braking and cornering allow either car to win without affecting player physics',()=>{
  const slower=raceAgainstRival('remote',.02)
  const faster=raceAgainstRival('remote',.9)
  assert.equal(slower.player,faster.player)
  assert.ok(slower.margin>0)
  assert.ok(faster.margin<0)
})
