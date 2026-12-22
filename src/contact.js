// The racing surface uses lateral x and distance along the road s, both in
// meters. At 240 Hz even a boosted car moves less than 0.4 m per step.
export const carHalfWidth = 1.31
const halfLength = 2.18
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value))

function axes(car) {
  const c = Math.cos(car.slip), s = Math.sin(car.slip)
  return [{x:c, s:-s}, {x:s, s:c}]
}

const dot = (a,b) => a.x*b.x + a.s*b.s
function radius(frame,axis) {
  return carHalfWidth*Math.abs(dot(frame[0],axis)) + halfLength*Math.abs(dot(frame[1],axis))
}

// Find the shallowest separating axis of the two rotated car footprints.
function overlap(a,b) {
  const delta = {x:b.x-a.x, s:b.s-a.s}
  const first = axes(a), second = axes(b)
  let hit = null
  for (const axis of [...first,...second]) {
    const distance = dot(delta,axis)
    const depth = radius(first,axis) + radius(second,axis) - Math.abs(distance)
    if (depth <= 0) return null
    if (!hit || depth < hit.depth) {
      const sign = distance < 0 ? -1 : 1
      hit = {x:axis.x*sign, s:axis.s*sign, depth}
    }
  }
  return hit
}

function velocity(car) {
  return {x:car.speed*Math.sin(car.slip), s:car.speed*Math.cos(car.slip)}
}

function applyImpulse(car,v,normal,impulse) {
  const lateral = v.x + normal.x*impulse
  const forward = Math.max(0,v.s + normal.s*impulse)
  car.slip = clamp(Math.atan2(lateral,forward),.65)
  car.speed = Math.hypot(lateral,forward)
}

// Share the correction, passing any travel blocked by a barrier to the
// other car. This keeps a side-by-side pair from getting wedged in a wall.
function separate(a,b,hit,limit) {
  const push = hit.x*(hit.depth+.001)
  const x1 = clamp(a.x-push/2,limit)
  const x2 = clamp(b.x+push+(x1-a.x),limit)
  a.x = clamp(a.x+(x2-b.x)-push,limit)
  b.x = x2
  const ds = hit.s*(hit.depth+.001)/2
  a.s = Math.max(0,a.s-ds)
  b.s = Math.max(0,b.s+ds)
}

// A hard hit cuts boost and limits power briefly. Measure the whole speed
// loss, including the impulse, so the feedback matches the speedometer.
export function crash(car,before,loss,severity) {
  if (car.crash && car.time-car.crash.time<250) return
  car.speed*=1-loss
  car.boost=0
  car.crash={time:car.time,duration:350+650*severity,lost:Math.max(0,before-car.speed)}
  car.impact=Math.max(car.impact,.35+.25*severity)
}

function carHit(car,before,front,closing) {
  // Leave the car being rear-ended with the momentum it received. The
  // striking car takes the heavier penalty. Side impacts affect both.
  if(front<-.6 || closing<=8)return
  const severity=Math.min(1,(closing-8)/20)
  crash(car,before,(front>.6 ? .46 : .32)*severity,severity)
}

export function resolveContact(a,b,limit) {
  if (a.done || b.done || Math.abs(a.s-b.s)>5.2 || Math.abs(a.x-b.x)>5.2) return
  const hit = overlap(a,b)
  if (!hit) return
  const va = velocity(a), vb = velocity(b)
  const closing = dot(va,hit)-dot(vb,hit)
  if (closing>0) {
    // Equal masses with a small rebound. A glancing hit keeps most speed,
    // while a rear-end impact transfers momentum into the leading car.
    const speedA=a.speed, speedB=b.speed
    const impulse = closing*.62
    applyImpulse(a,va,hit,-impulse)
    applyImpulse(b,vb,hit,impulse)
    if (closing>.65 && (!a.contact || a.time-a.contact.time>160)) {
      const strength = Math.min(1,.2+closing/16)
      a.contact = {time:a.time,strength,side:hit.x,front:hit.s}
      b.contact = {time:b.time,strength,side:-hit.x,front:-hit.s}
      a.impact = Math.max(a.impact,.15+.2*strength)
      b.impact = Math.max(b.impact,.15+.2*strength)
    }
    carHit(a,speedA,hit.s,closing)
    carHit(b,speedB,-hit.s,closing)
  }
  // A deflection can rotate the footprints slightly. Recheck after it.
  separate(a,b,hit,limit)
  const residual = overlap(a,b)
  if (residual) separate(a,b,residual,limit)
}
