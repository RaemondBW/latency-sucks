import './style.css'
import {Race,routes,responseMs,carLink,videoMs} from './simulation.js'
import {createRenderer} from './render.js'

const $=s=>document.querySelector(s)
const all=s=>document.querySelectorAll(s)
const storage={
  get(key){try{return localStorage.getItem('latency-v1:'+key)}catch{return null}},
  set(key,value){try{localStorage.setItem('latency-v1:'+key,value)}catch{/* Private browsing */}}
}
let route=routes.find(r=>r.id===storage.get('route'))||routes.find(r=>r.id==='mnl')
// The previous build saved "ping" even on a first visit. Start existing
// players on remote drive once, preserving their city and previous records.
const labels={remote:'REMOTE DRIVE',ping:'PING ONLY',light:'LIGHT SPEED',zero:'ZERO LAG'}
const savedMode=storage.get('responseMode')
let mode=Object.hasOwn(labels,savedMode)?savedMode:'remote'
const delay=(r=route)=>responseMs(r,mode)
const ms=r=>mode==='light'?delay(r).toFixed(1):Math.round(delay(r))
const bestKey=()=>mode==='zero'?'zero':mode+route.id
const format=value=>{
  const n=Math.floor(value)
  return [Math.floor(n/60000),Math.floor(n/1000)%60].map(v=>String(v).padStart(2,'0')).join(':')+'.'+String(n%1000).padStart(3,'0')
}
let race=new Race(delay()),render,dirty=true,previous=performance.now(),debt=0
let flashUntil=0
try{render=createRenderer($('#game'))}catch(error){$('#failure').hidden=false;console.error(error)}
const controls={KeyW:'gas',ArrowUp:'gas',KeyA:'left',ArrowLeft:'left',KeyS:'brake',ArrowDown:'brake',KeyD:'right',ArrowRight:'right'}
const held=new Map()
const keys=['ESC 1 2 3 4 5 6 7 8 9 0 − + ⌫','TAB Q W E R T Y U I O P [ ] ＼','CAPS A S D F G H J K L ; ’ ENTER','SHIFT Z X C V B N M , . / ↑ END','CTRL ALT ⌘ SPACE ALT ← ↓ →']
for(const row of keys){
  const el=document.createElement('div')
  el.className='row'
  for(const label of row.split(' ')){
    const key=document.createElement('span')
    key.textContent=label
    key.style.flex=label==='SPACE'?7:label.length>1?1.58:1
    const action=controls['Key'+label]||{'↑':'gas','←':'left','↓':'brake','→':'right'}[label]
    key.className='key'+(action?' control':'')
    if(action)key.dataset.key=action
    el.append(key)
  }
  $('.keyboard').append(el)
}
function press(source,key,down){
  if(!$('#veil').hidden||race.done)return
  const active=()=>[...held.values()].includes(key)
  const was=active()
  if(down)held.set(source,key)
  else held.delete(source)
  if(was===active())return
  // Include time since the last physics tick so a slow frame cannot erase input lag.
  race.send(key,down,Math.min(250,Math.max(0,performance.now()-previous))+debt*1000)
  all('[data-key="'+key+'"]').forEach(el=>el.classList.toggle('pressed',down))
}
function release(){
  for(const [source,key] of held)press(source,key,false)
  held.clear()
  all('.pressed').forEach(k=>k.classList.remove('pressed'))
}
for(const el of all('#touch button,#drive')){
  el.onpointerdown=e=>{
    if(e.button!==0)return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    press(e.pointerId,el.dataset.key||'gas',true)
  }
  el.onlostpointercapture=el.onpointercancel=el.onpointerup=e=>press(e.pointerId,el.dataset.key||'gas',false)
  el.oncontextmenu=e=>e.preventDefault()
}
function restart(){
  release()
  race=new Race(delay())
  $('#veil').hidden=$('#routes').hidden=$('#result').hidden=true
  $('#location').setAttribute('aria-expanded','false')
  flashUntil=0
  dirty=true
  previous=performance.now()
  showBest()
  hud()
}
function showBest(){
  const best=storage.get(bestKey())
  $('#best span').textContent=race.mixed?'MIXED RUN':best?format(+best):'--:--.---'
}
function finishRun(){
  release()
  const prev=Number(storage.get(bestKey()))
  const record=!race.mixed&&(!prev||prev>race.elapsed)
  if(record)storage.set(bestKey(),race.elapsed)
  showBest()
  $('#result strong').textContent=format(race.elapsed)
  $('#result p').textContent=race.mixed?'Mixed settings · Unranked':route.city+' · '+ms(route)+' ms · '+(record?'Personal best':'Best '+format(prev))
  $('#veil').hidden=$('#result').hidden=false
  $('#again').focus({preventScroll:true})
}
function openMenu(){
  release()
  $('#veil').hidden=$('#routes').hidden=false
  $('#result').hidden=true
  $('#location').setAttribute('aria-expanded','true')
  $('.close').focus({preventScroll:true})
}
function closeMenu(){
  $('#routes').hidden=true
  $('#location').setAttribute('aria-expanded','false')
  if(race.done)restart()
  else $('#veil').hidden=true
  previous=performance.now()
}
function sync(){
  if(race.start!==null&&(storage.get('route')!==route.id||storage.get('responseMode')!==mode))race.mixed=true
  storage.set('route',route.id)
  storage.set('responseMode',mode)
  race.changeDelay(delay())
  showBest()
  $('#flag').textContent=route.flag
  $('#city').textContent=route.city
  $('#delay').textContent=ms(route)
  $('.where small').textContent=labels[mode]
  $('.ping').style.color=delay()<45?'#64efba':delay()<110?'#ffda7c':'#ffa464'
  all('.modes button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
  $('.list').replaceChildren()
  for(const r of routes){
    const row=document.createElement('button')
    row.innerHTML='<span>'+r.flag+'</span>'+r.city+'<i>'+r.country+'</i><b>'+ms(r)+' ms</b>'
    row.setAttribute('aria-pressed',r===route)
    row.onclick=()=>{route=r;sync();closeMenu()}
    $('.list').append(row)
  }
  const local=route.id===carLink.id
  if(mode==='remote'){
    const cityLink=local?'':Math.round(route.rtt)+' ms city ping + '
    $('.details').innerHTML='<div>Estimated response<b>'+ms(route)+' ms</b></div>'+
      cityLink+carLink.rtt+' ms car 5G + '+videoMs+' ms video.<br>'+
      'Wired driver · Car on <a href="'+carLink.source+'" target="_blank" rel="noopener">San Francisco 5G</a>'
    return
  }
  const description=mode==='zero'?'No simulated delay. Use this as a baseline.':
    mode==='light'?'Ideal round trip along the Earth’s surface at 299,792 km/s in vacuum. Local distance is approximated as zero.':
    (local?'A San Francisco T-Mobile 5G test to San Jose, Nov 2025.':'Median of 24 hourly WonderNetwork ping averages, Dec 17–18, 2026.')+
    ' <a href="'+route.source+'" target="_blank" rel="noopener">Source</a> Full round-trip delay simulates sending controls and seeing the response.'
  $('.details').innerHTML='<div>'+Math.round(route.km).toLocaleString('en-US')+' km to SF<b>'+route.light.toFixed(1)+' ms at light speed</b></div>'+description
}
all('.modes button').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;sync()})
$('#location').onclick=$('#change').onclick=openMenu
$('.close').onclick=closeMenu
$('#veil').onclick=()=>{if(!$('#routes').hidden)closeMenu()}
$('#reset').onclick=$('#again').onclick=restart
$('#expand').onclick=()=>{$('main').classList.toggle('full');dirty=true}
let audio,osc,gain,sound=false
$('#audio').onclick=()=>{
  if(!audio){
    audio=new AudioContext()
    osc=audio.createOscillator()
    gain=audio.createGain()
    gain.gain.value=0
    osc.type='triangle'
    osc.connect(gain).connect(audio.destination)
    osc.start()
  }
  audio.resume()
  sound=!sound
  const label='Turn sound '+(sound?'off':'on')
  $('#audio').title=label+' (M)'
  $('#audio').setAttribute('aria-label',label)
  $('#waves').setAttribute('d',sound?'M15 8q4 4 0 8m3-11q7 7 0 14':'m16 9 6 6m0-6-6 6')
}
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return
  const code=e.code
  if(controls[code]){
    if(!$('#routes').hidden)return
    e.preventDefault()
    if(!e.repeat)press(code,controls[code],true)
  }else if(!e.repeat){
    if(code==='Escape'){
      if(!$('#routes').hidden)closeMenu()
      else if(race.done)restart()
      else{$('main').classList.remove('full');dirty=true}
    }
    if(code==='KeyR')restart()
    if(code==='KeyM')$('#audio').click()
    if(code==='KeyF')$('#expand').click()
  }
})
window.addEventListener('keyup',e=>{if(controls[e.code])press(e.code,controls[e.code],false)})
window.addEventListener('blur',release)
document.addEventListener('visibilitychange',()=>{
  release()
  previous=performance.now()
  if(document.hidden&&audio)gain.gain.value=0
})
new ResizeObserver(()=>{dirty=true}).observe($('#game'))
const rev=Array.from({length:16},()=>{
  const i=document.createElement('i')
  $('#rev').append(i)
  return i
})
function hud(){
  const active=race.start!==null
  $('#drive').style.visibility=active?'hidden':''
  $('#timer').textContent=format(race.elapsed)
  $('#speed b').textContent=String(Math.round(race.speed*3.6)).padStart(3,'0')
  $('#checkpoint').hidden=!active
  $('#checkpoint').textContent='CP 0'+Math.min(3,race.checkpoint)+' / 03'
  $('#flash').hidden=race.time>=flashUntil
  $('#distance').hidden=!active
  $('#distance').textContent=(race.speed*race.delay/1000).toFixed(1)+' m before response'
  rev.forEach((el,i)=>el.classList.toggle('on',i<=race.speed/5))
}
function frame(now){
  const dt=Math.min(.25,(now-previous)/1000)
  previous=now
  if($('#veil').hidden&&!document.hidden){
    const prev=race.checkpoint,boost=race.boost
    debt+=Math.max(0,dt)
    while(debt>=1/240){
      race.step(1/240)
      debt-=1/240
    }
    if(prev!==race.checkpoint||(!boost&&race.boost)){
      $('#flash').textContent=race.boost?'BOOST':'CHECKPOINT  0'+race.checkpoint
      flashUntil=race.time+900
    }
    if(race.start!==null){dirty=true;hud()}
    if(race.done)finishRun()
  }
  if(audio){
    osc.frequency.setTargetAtTime(44+race.speed*2.1+(race.speed%17)*3.1,audio.currentTime,.06)
    gain.gain.setTargetAtTime(sound&&$('#veil').hidden&&!document.hidden?(race.input.gas?.13:.04):0,audio.currentTime,.06)
  }
  if(dirty&&render){render(race);dirty=false}
  requestAnimationFrame(frame)
}
sync()
hud()
requestAnimationFrame(frame)
