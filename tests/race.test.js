import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Race, routes, finish, boosts, halfWidth, responseMs} from '../src/simulation.js'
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

test('remote drive includes SF cellular once per round trip and preserves comparison modes',()=>{
  for(const route of routes){
    const network=route.id==='sf'?28:route.rtt+28
    assert.equal(responseMs(route,'remote'),network+75)
    assert.equal(responseMs(route,'ping'),route.rtt)
    assert.equal(responseMs(route,'light'),route.light)
    assert.equal(responseMs(route,'zero'),0)
  }
})

test('the car responds to press and release within one physics step of the modeled delay',()=>{
  for(const [city,expected] of [['sf',103],['mex',166.743],['mnl',260.428]]){
    const r=new Race(responseMs(routes.find(route=>route.id===city),'remote'))
    for(const down of [true,false]){
      const sent=r.time
      r.send('gas',down)
      while(r.time-sent<expected && !!r.input.gas!==down) r.step(1/240)
      assert.equal(r.input.gas,down)
      assert.ok(r.time-sent>=expected && r.time-sent<expected+1000/240)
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
