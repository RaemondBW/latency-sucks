import './style.css'
import {raceAudio} from './audio.js'
import {Drive,field,routes,timing,carLink,cameraDefaults,physicsHz,lightsOut} from './simulation.js'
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
const stages=[
  ['readout','Sensor readout',50],
  ['encode','Video encoding',100],
  ['buffer','Jitter buffer',200],
  ['decode','Video decoding',100],
  ['display','Display delay',50],
  ['actuator','Actuation',100]
]
const camera={...cameraDefaults}
try {
  const saved=JSON.parse(storage.get('camera'))
  if(saved?.fps===60)camera.fps=60
  for(const [key,,max] of stages){
    const value=saved?.[key]
    if(Number.isInteger(value)&&value>=0&&value<=max)camera[key]=value
  }
}catch{/* Keep defaults for invalid browser data. */}
const profile=(r=route)=>timing(r,mode,camera)
const ms=r=>mode==='light'?profile(r).total.toFixed(1):Math.round(profile(r).total)
function bestKey(){
  if(mode==='remote')return ['camera',route.id,...Object.values(camera)].join('-')
  return mode==='zero'?'zero':mode+route.id
}
const format=value=>{
  const n=Math.floor(value)
  return [Math.floor(n/60000),Math.floor(n/1000)%60].map(v=>String(v).padStart(2,'0')).join(':')+'.'+String(n%1000).padStart(3,'0')
}
let drive=new Drive(profile()),render,dirty=true,previous=performance.now(),debt=0
let flashUntil=0
try{render=createRenderer($('#game'),$('#rivalTag'),$('#playerTag'))}catch(error){$('#failure').hidden=false;console.error(error)}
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
// Include time since the last physics tick so a slow frame cannot erase input lag.
const inputOffset=()=>Math.min(250,Math.max(0,performance.now()-previous))+debt*1000
function press(source,key,down){
  if(!$('#veil').hidden||drive.car.done)return
  const active=()=>[...held.values()].includes(key)
  const was=active()
  if(down)held.set(source,key)
  else held.delete(source)
  if(was===active())return
  drive.send(key,down,inputOffset())
  if(down)startSound()
  all('[data-key="'+key+'"]').forEach(el=>el.classList.toggle('pressed',down))
}
const stick=$('#stick')
let steeringPointer=null,steeringValue=0
function steerTo(value){
  if(steeringValue===value)return
  steeringValue=value
  stick.setAttribute('aria-valuenow',value)
  stick.style.setProperty('--steer',value/100)
  drive.send('steer',value/100,inputOffset())
}
function moveStick(e){
  if(e.pointerId!==steeringPointer)return
  const {left,width}=stick.getBoundingClientRect()
  const travel=(width-stick.querySelector('i').offsetWidth)/2
  const x=(e.clientX-left-width/2)/travel
  // A small dead zone lets the thumb rest on the control without steering.
  const amount=Math.max(0,Math.min(1,(Math.abs(x)-.1)/.9))
  steerTo(Math.sign(x)*Math.round(100*amount))
}
function centerStick(){
  steeringPointer=null
  steerTo(0)
}
stick.onpointerdown=e=>{
  if(e.button!==0 || steeringPointer!==null || !$('#veil').hidden || drive.car.done)return
  e.preventDefault()
  steeringPointer=e.pointerId
  stick.setPointerCapture(e.pointerId)
  moveStick(e)
}
stick.onpointermove=moveStick
stick.onlostpointercapture=stick.onpointercancel=stick.onpointerup=e=>{
  if(e.pointerId===steeringPointer)centerStick()
}
stick.oncontextmenu=e=>e.preventDefault()

function release(){
  centerStick()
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
  drive=new Drive(profile())
  debt=0
  $('#camera').hidden=true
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
  $('#best span').textContent=drive.car.mixed?'MIXED RUN':best?format(+best):'--:--.---'
}
function crossLine(){
  release()
  const prev=Number(storage.get(bestKey()))
  const record=!drive.car.mixed&&(!prev||prev>drive.car.elapsed)
  if(record)storage.set(bestKey(),drive.car.elapsed)
  showBest()
  $('#result p').textContent=drive.car.mixed?'Mixed settings · Unranked':route.city+' · '+ms(route)+' ms · '+(record?'Personal best':'Best '+format(prev))
  showResult()
  $('#veil').hidden=$('#result').hidden=false
  $('#again').focus({preventScroll:true})
}
function showResult(){
  const {player,ai,margin}=drive.result()
  $('#result h2').textContent=margin===null || margin>0?'You win!':margin<0?'Rival wins':'Dead heat!'
  const gap=margin===null?'Rival on track':margin===0?'Same finish time':(Math.abs(Math.floor(player)-Math.floor(ai))/1000).toFixed(3)+' s apart'
  $('#margin').textContent=gap+' · '+drive.screen.passed+'/'+field.length+' passed'
  $('#times div:first-child strong').textContent=format(player)
  $('#times div:last-child strong').textContent=ai===null?'--:--.---':format(ai)
}
function openMenu(){
  release()
  $('#camera').hidden=true
  $('#veil').hidden=$('#routes').hidden=false
  $('#routes').scrollTop=0
  $('#result').hidden=true
  $('#location').setAttribute('aria-expanded','true')
  $('.close').focus({preventScroll:true})
}
function closeMenu(){
  $('#camera').hidden=true
  $('#routes').hidden=true
  $('#location').setAttribute('aria-expanded','false')
  if(drive.screen.done)restart()
  else $('#veil').hidden=true
  previous=performance.now()
}
let currentKey=bestKey()
function sync(){
  const changed=currentKey!==bestKey()
  if(changed && drive.car.start!==null)drive.car.mixed=true
  currentKey=bestKey()
  storage.set('route',route.id)
  storage.set('responseMode',mode)
  if(changed)drive.configure(profile())
  const {total,command,delivery,frameWait,network,city}=drive.profile
  showBest()
  $('#flag').textContent=route.flag
  $('#city').textContent=route.city
  $('#delay').textContent=ms(route)
  $('#playerTag span').textContent=ms(route)+' ms'
  $('.where small').textContent=mode==='remote'?'REMOTE · '+camera.fps+' FPS':labels[mode]
  $('.ping').style.color=total<45?'#64efba':total<110?'#ffda7c':'#ffa464'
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
  $('#tune').hidden=mode!=='remote'
  if(mode==='remote'){
    const video=delivery+frameWait
    $('.details').innerHTML='<div>Estimated response<b>'+ms(route)+' ms</b></div>'+
      Math.round(command)+' ms to act · '+Math.round(video)+' ms to see the result'
    $('#tune span').textContent=camera.fps+' FPS'
    $('.estimate span').textContent=route.city+' · Avg. response'
    $('.estimate b').textContent=ms(route)+' ms'
    $('.timebar i').style.width=(100*command/total)+'%'
    $('.legs span').textContent='Control '+command.toFixed(1)+' ms'
    $('.legs span:last-child').textContent='Video '+video.toFixed(1)+' ms'
    const cityLink=local?'':'<a href="'+route.source+'" target="_blank" rel="noopener">'+Math.round(city)+' ms city</a> + '
    $('#linkInfo').innerHTML=cityLink+'<a href="'+carLink.source+'" target="_blank" rel="noopener">'+carLink.rtt+' ms car 5G</a> · '+(network/2).toFixed(1)+' ms each way'
    all('[data-fps]').forEach(button=>button.setAttribute('aria-pressed',+button.dataset.fps===camera.fps))
    $('#wait').textContent=frameWait.toFixed(1)+' ms avg. wait'
    for(const [key] of stages){
      $('#'+key).value=camera[key]
      $('#'+key+'Value').textContent=camera[key]+' ms'
    }
    return
  }
  const description=mode==='zero'?'No simulated delay. Use this as a baseline.':
    mode==='light'?'Ideal round trip along the Earth’s surface at 299,792 km/s in vacuum. Local distance is approximated as zero.':
    (local?'A San Francisco T-Mobile 5G test to San Jose, Nov 2025.':'Median of 24 hourly WonderNetwork ping averages, Dec 17–18, 2026.')+
    ' <a href="'+route.source+'" target="_blank" rel="noopener">Source</a> Full round-trip delay simulates sending controls and seeing the response.'
  $('.details').innerHTML='<div>'+Math.round(route.km).toLocaleString('en-US')+' km to SF<b>'+route.light.toFixed(1)+' ms at light speed</b></div>'+description
}
function changeCamera(update){
  Object.assign(camera,update)
  storage.set('camera',JSON.stringify(camera))
  sync()
}
for(const [key,name,max] of stages){
  const row=document.createElement('label')
  row.innerHTML='<span>'+name+'</span><input type="range" min="0" max="'+max+'" id="'+key+'"><output id="'+key+'Value" for="'+key+'"></output>'
  $('#stages').append(row)
  $('#'+key).oninput=e=>changeCamera({[key]:+e.target.value})
}
all('[data-fps]').forEach(button=>button.onclick=()=>changeCamera({fps:+button.dataset.fps}))
$('#defaults').onclick=()=>changeCamera(cameraDefaults)
$('#tune').onclick=()=>{
  $('#routes').hidden=true
  $('#camera').hidden=false
  $('#camera').scrollTop=0
  $('#back').focus({preventScroll:true})
}
$('#back').onclick=()=>{
  $('#camera').hidden=true
  $('#routes').hidden=false
  $('#tune').focus()
}
all('.modes button').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;sync()})
$('#location').onclick=$('#change').onclick=openMenu
$('.close').onclick=closeMenu
$('#veil').onclick=()=>{if($('#result').hidden)closeMenu()}
$('#reset').onclick=$('#again').onclick=restart
$('#expand').onclick=()=>{$('main').classList.toggle('full');dirty=true}
let context,audio,sound=storage.get('sound')!=='off'
function startSound(){
  if(!sound || !window.AudioContext)return
  try{
    if(!context){
      context=new AudioContext()
      audio=raceAudio(context)
    }
    if(context.state==='suspended')context.resume().catch(()=>{})
  }catch(error){
    console.warn('Audio unavailable',error)
    context?.close()
    context=null
    sound=false
    soundButton()
  }
}
window.addEventListener('pointerup',()=>{
  if(context?.state==='suspended')startSound()
})
function soundButton(){
  const label='Turn sound '+(sound?'off':'on')
  $('#audio').title=label+' (M)'
  $('#audio').setAttribute('aria-label',label)
  $('#waves').setAttribute('d',sound?'M15 8q4 4 0 8m3-11q7 7 0 14':'m16 9 6 6m0-6-6 6')
}
soundButton()
$('#audio').onclick=()=>{
  sound=!sound
  storage.set('sound',sound?'on':'off')
  soundButton()
  if(sound)startSound()
  else audio?.enable(false)
}
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return
  const code=e.code
  if(controls[code]){
    if(!$('#veil').hidden)return
    e.preventDefault()
    if(!e.repeat)press(code,controls[code],true)
  }else if(!e.repeat){
    if(code==='Escape'){
      if(!$('#camera').hidden)$('#back').click()
      else if(!$('#routes').hidden)closeMenu()
      else if(drive.screen.done)restart()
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
  if(document.hidden)audio?.enable(false)
})
new ResizeObserver(()=>{dirty=true}).observe($('#game'))
const rev=Array.from({length:16},()=>{
  const i=document.createElement('i')
  $('#rev').append(i)
  return i
})
const prompts={
  start:['Tap <kbd>W</kbd> or <kbd>↑</kbd> to start','Tap to start'],
  wait:['Wait for lights out','Wait for lights out'],
  release:['Release the accelerator','Release ↑'],
  retry:['Release and press again','Lift & press ↑'],
  go:['Hold <kbd>W</kbd> or <kbd>↑</kbd> to go','Hold ↑ to go']
}
function hud(){
  const active=drive.car.start!==null
  const {lights,elapsed,launchDelay}=drive.screen
  const go=lights===lightsOut
  const showLights=launchDelay===null || elapsed<1050
  $('#startLights').hidden=!showLights
  if(showLights){
    $('#startLights').classList.toggle('go',go)
    all('.lamps i').forEach((lamp,i)=>lamp.classList.toggle('lit',!go && i<lights))
    const label=go?'GO!':lights===lightsOut-1?'SET':lights?'READY':''
    if($('#signal').textContent!==label)$('#signal').textContent=label
  }
  const holding=[...held.values()].includes('gas')
  const button=$('#drive')
  button.style.visibility=launchDelay!==null || (holding && !drive.earlyGas)?'hidden':''
  const prompt=!active?'start':drive.earlyGas?(go?'retry':'release'):go?'go':'wait'
  if(button.dataset.prompt!==prompt){
    button.dataset.prompt=prompt
    $('.desktopHint').innerHTML=prompts[prompt][0]
    $('.touchHint').textContent=prompts[prompt][1]
  }
  $('#timer').textContent=format(drive.screen.elapsed)
  $('#speed b').textContent=String(Math.round(drive.screen.speed*3.6)).padStart(3,'0')
  $('#standings').hidden=showLights
  const {rival,s,crash,recovery,done}=drive.screen
  const recovering=!done && recovery>0
  $('#impact').style.opacity=recovering ? recovery**2 : 0
  const warning=$('#crash')
  warning.hidden=!recovering
  if(recovering){
    const lost=Math.round(crash.lost*3.6)
    warning.textContent=lost ? 'CRASH  −'+lost+' KM/H' : 'POWER LIMITED'
    warning.style.setProperty('--power',1-recovery)
  }
  const lead=s-rival.s
  $('#gap').textContent=drive.screen.done?
    (!rival.done||rival.elapsed>drive.screen.elapsed?'You win!':rival.elapsed===drive.screen.elapsed?'Dead heat!':'Rival wins'):
    rival.done?'Rival finished':
    launchDelay!==null && elapsed<3100?(launchDelay===0?'Even start':Math.round(launchDelay)+' ms behind'):
    Math.abs(lead)<.5?'Side by side':
    Math.round(Math.abs(lead))+' m '+(lead>0?'ahead':'behind')
  $('#checkpoint').textContent=drive.screen.done?'FINISH':'CP 0'+Math.min(3,drive.screen.checkpoint)+' / 03'
  $('#passed').textContent=drive.screen.passed+'/'+field.length+' PASSED'
  $('#flash').hidden=drive.screen.time>=flashUntil
  $('#distance').hidden=launchDelay===null || drive.screen.done
  $('#distance').textContent=(drive.screen.speed*drive.profile.total/1000).toFixed(1)+' m before response'
  rev.forEach((el,i)=>el.classList.toggle('on',i<=drive.screen.speed/5))
}
function frame(now){
  const dt=Math.min(.25,(now-previous)/1000)
  previous=now
  // Only settings pause playback. The result panel stays interactive
  // while the delivered camera and audio follow the jump.
  const playing=!document.hidden && $('#routes').hidden && $('#camera').hidden
  if(playing && !drive.complete){
    const lastFrame=drive.screen
    const rivalDone=lastFrame.rival.done
    const passes=lastFrame.passed
    const prev=lastFrame.checkpoint,boost=lastFrame.boost,done=lastFrame.done
    debt+=Math.max(0,dt)
    while(debt>=1/physicsHz){
      drive.step()
      debt-=1/physicsHz
    }
    if(drive.screen.done){
      if(!done){
        crossLine()
        flashUntil=0
      }else if(!rivalDone && drive.screen.rival.done)showResult()
    }else if(prev!==drive.screen.checkpoint||(!boost&&drive.screen.boost)){
      $('#flash').textContent=drive.screen.boost?'BOOST':'CHECKPOINT  0'+drive.screen.checkpoint
      flashUntil=drive.screen.time+900
    }else if(drive.screen.passed>passes){
      $('#flash').textContent='PASSED  '+drive.screen.lastPass
      flashUntil=drive.screen.time+650
    }
    if(drive.car.start!==null){
      if(!drive.profile.fps || drive.screen!==lastFrame)dirty=true
      if(!done)hud()
    }
  }
  if(audio){
    audio.enable(sound && playing && !drive.screen.landed)
    audio.update(drive.screen)
  }
  if(dirty&&render){render(drive.screen);dirty=false}
  requestAnimationFrame(frame)
}
sync()
hud()
requestAnimationFrame(frame)
