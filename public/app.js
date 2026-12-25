const game=document.querySelector('#game'), notice=document.querySelector('#status')
const params=new URLSearchParams(location.search)
const escapeHTML=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const button=(action,label,style='primary')=>`<button class="${style}" data-action="${action}">${label}</button>`
let state, session, busy=false, timer, deadline=0, previous=''
const music=new Audio()
music.loop=true
music.volume=.28
const sound=document.createElement('button')
sound.className='sound'
sound.hidden=true
document.querySelector('header').append(sound)
function musicLabel(){
  sound.textContent=music.paused?'♫ Play music':'♫ Mute music'
  sound.setAttribute('aria-pressed',String(!music.paused))
}
music.onplay=music.onpause=musicLabel
function playTheme(){
  if(!music.src) music.src='/theme.mp3'
  music.play().catch(musicLabel)
}
sound.onclick=()=>{
  if(music.paused){localStorage.setItem('muted','no');playTheme()}
  else{localStorage.setItem('muted','yes');music.pause()}
}
const clipSlots = {2026:[5,13,20,27,35]}
const clips = new Map()
let resumeTheme=false
function videoId(raw){
  try{
    const url=new URL(raw.trim())
    if(!['https:','http:'].includes(url.protocol))return ''
    const host=url.hostname.replace(/^(www|m|music)\./,'')
    const parts=url.pathname.split('/')
    let id=''
    if(host==='youtu.be')id=parts[1]
    if(['youtube.com','youtube-nocookie.com'].includes(host)){
      if(parts[1]==='watch')id=url.searchParams.get('v')
      else if(['embed','shorts','live'].includes(parts[1]))id=parts[2]
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id||'')?id:''
  }catch{return ''}
}
function saveLink(n){
  const input=game.querySelector('#link'+n)
  const id=videoId(input.value)
  if(!id&&input.value.trim()){
    input.setCustomValidity('Paste a YouTube video link')
    input.reportValidity()
    return
  }
  if(clips.has(n))URL.revokeObjectURL(clips.get(n))
  clips.delete(n)
  if(id)clips.set(n,'https://www.youtube-nocookie.com/embed/'+id)
  sessionStorage.setItem('videos-'+state.code,JSON.stringify([...clips].filter(([,url])=>url.startsWith('https:'))))
  input.value=''
  input.placeholder=id?'✓ Link saved':'YouTube URL'
  game.querySelector('#loaded').textContent=clips.size
  game.querySelector('[data-slot="'+n+'"]').textContent='File'
  game.querySelector('#clipNotice').textContent='Question '+n+(id?' saved.':' cleared.')
}
function videoWindow(clip){
  if(!clip.startsWith('https:'))return '<video id="clip" playsinline controls aria-label="Music question video" style="display:block;width:100%;max-height:32vh;background:#100e21;border-radius:16px"></video><div id="videoHint" role="status"></div>'
  return `<iframe title="Music question video" id="youtube" width="448" height="252" style="display:block;max-width:100%;margin:auto;border:0;border-radius:14px;background:#101020" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" src="${escapeHTML(clip)}?playsinline=1&amp;rel=0"></iframe>`
}

function clipSetup(year){
  const slots=clipSlots[year]||[]
  if(!slots.length)return ''
  return `<details style="margin:18px 0" id="videos" ${game.querySelector('#videos')?.open?'open':''}>
    <summary style="cursor:pointer">🎬 Music videos · <span id="loaded">${clips.size}</span> / ${slots.length}</summary>
    <p>Paste a YouTube link per question and press Save. Save an empty field to clear it. Links stay in this tab for the room. Use MP4 files named Q05, Q13, Q20, Q27 and Q35 to load them together. Refreshing clears local files.</p>
    <button type="button" class="secondary" id="bulk">Choose local files</button>
    <p id="clipNotice" role="status"></p>
    ${slots.map(n=>`<div class="row"><label for="link${n}">Q${n}</label><input id="link${n}" style="flex:1;min-width:120px;margin:0" type="url" autocomplete="off" placeholder="${clips.has(n)?'✓ Video ready':'YouTube URL'}"><button class="primary" data-link="${n}">Save</button><button class="secondary" data-slot="${n}">File</button></div>`).join('')}
  </details>`
}
function chooseVideos(n){
  const input=document.createElement('input')
  input.type='file'
  input.accept='video/*'
  input.multiple=!n
  input.onchange=()=>{
    let skipped=0
    for(const file of input.files){
      const number=n||Number(file.name.match(/^q?0*(\d+)(?=[ ._-])/i)?.[1])
      if(!clipSlots[state.year]?.includes(number)){skipped++;continue}
      if(clips.has(number))URL.revokeObjectURL(clips.get(number))
      clips.set(number,URL.createObjectURL(file))
      const button=game.querySelector('[data-slot="'+number+'"]')
      if(button)button.textContent='✓ Replace'
    }
    const loaded=game.querySelector('#loaded')
    if(loaded){
      loaded.textContent=clips.size
      game.querySelector('#clipNotice').textContent=skipped?'Some names did not match. Add those videos individually.':''
    }
  }
  input.click()
}
function updateVideo(url){
  const player=game.querySelector('#clip')
  if(!url){
    if(resumeTheme){resumeTheme=false;playTheme()}
    return
  }
  resumeTheme=!music.paused
  music.pause()
  sound.hidden=true
  if(!player)return
  player.onerror=()=>{
    player.hidden=true
    game.querySelector('#videoHint').textContent='Video unavailable. Use the clue below.'
  }
  player.src=url
  player.play().catch(()=>{
    if(player.isConnected&&!player.error)game.querySelector('#videoHint').textContent='Press play on the video to start.'
  })
  player.onplaying=()=>{if(player.isConnected)game.querySelector('#videoHint').textContent=''}
}

const code=params.get('room')
if(code) session=JSON.parse(sessionStorage.getItem('room'+code)||'null')
if(session) {
  for(const [n,url] of JSON.parse(sessionStorage.getItem('videos-'+code)||'[]')){
    if(videoId(url))clips.set(n,'https://www.youtube-nocookie.com/embed/'+videoId(url))
  }
  send('view')
}
else if(params.has('join')||code) join()
else home()

async function home(){
  game.innerHTML=`<header><h1>What a <span>year!</span></h1><p class="lead">The family quiz for the bits you swear you remember.</p></header>
  <div class="panel"><label for="year">Quiz year</label><select id="year"></select>
  <div class="buttons">${button('create','Host a game')}${button('joinForm','Join a game','secondary')}</div></div>
  <footer>TV &nbsp; • &nbsp; Film &nbsp; • &nbsp; Music &nbsp; • &nbsp; News &nbsp; • &nbsp; Tech</footer>`
  try{
    const years=await (await fetch('/api/years')).json()
    const select=document.querySelector('#year')
    if(select) for(const y of years) select.add(new Option(y,y))
  }catch{notice.textContent='Could not load quiz years. Please refresh.'}
}
function join(){
  game.innerHTML=`<form class="panel"><h2>Join a game</h2><label>Game PIN<input id="pin" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>
  <label>Nickname<input id="name" maxlength="24" autocomplete="nickname" required></label><button class="primary">Join game →</button></form>`
  document.querySelector('#pin').value=params.get('join')||code||''
  game.querySelector('form').onsubmit=e=>{e.preventDefault();send('join',{name:document.querySelector('#name').value,code:document.querySelector('#pin').value})}
}
game.oninput=e=>e.target.setCustomValidity?.('')
game.onclick=async e=>{
  if(e.target.dataset.link)return saveLink(Number(e.target.dataset.link))
  if(e.target.id==='bulk')return chooseVideos()
  if(e.target.dataset.slot)return chooseVideos(Number(e.target.dataset.slot))
  const b=e.target.closest('[data-action]')
  if(!b)return
  const a=b.dataset.action
  if(a==='create'&&localStorage.getItem('muted')!=='yes')playTheme()
  if(a==='joinForm')return join()
  if(a==='copy'){
    try{await navigator.clipboard.writeText(location.origin+'/?join='+state.code);b.textContent='Copied!'}catch{notice.textContent=location.origin+'/?join='+state.code}
    return
  }
  if(a==='answer'){
    b.classList.add('sending')
    game.querySelectorAll('.choice').forEach(el=>el.disabled=true)
  }
  send(a,{year:document.querySelector('#year')?.value,pick:Number(b.dataset.pick)})
}
async function send(action,extra={}){
  if(busy){
    if(action!=='view'){
      const index=state?.index
      setTimeout(()=>{if(index===state?.index) send(action,extra)},100)
    }
    return
  }
  busy=true
  clearTimeout(timer)
  try{
    const r=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...session,action,index:state?.index,...extra}),signal:AbortSignal.timeout(8000)})
    const data=await r.json()
    if(!r.ok){
      if(action==='view'){session=null;join()}
      throw Error(data.error||'Please try again')
    }
    if(!session){
      session={code:data.code,token:data.token}
      sessionStorage.setItem('room'+data.code,JSON.stringify(session))
      history.replaceState(null,'','/?room='+data.code)
    }
    notice.textContent=''
    const last=state
    state=data
    deadline=Date.now()+data.remaining
    const key=JSON.stringify([data.phase,data.index,data.pick,data.phase==='open'?null:data.players])
    if(key!==previous){render(last);previous=key}
    tick()
    const count=game.querySelector('#count')
    if(count)count.textContent=data.count+' / '+data.players.length+' answered'
  }catch(e){
    notice.textContent=e.message
    if(action==='create')music.pause()
    if(action==='answer'&&state?.phase==='open') previous=''
  }
  finally{
    busy=false
    if(session&&state?.phase!=='final')timer=setTimeout(()=>send('view'),1400)
  }
}
function tick(){
  const clock=document.querySelector('#clock')
  if(!clock)return
  const ms=Math.max(0,deadline-Date.now())
  const sec=Math.ceil(ms/1000)
  const active=state.pick==null
  if(state.host){
    const rate=ms>0&&ms<5000?1.15:1
    if(music.playbackRate!==rate)music.playbackRate=rate
    music.volume=ms>0?.3:.08
  }
  game.style.setProperty('--left',Math.min(1,ms/((state.question.seconds||30)*1000)))
  game.classList.toggle('urgent',active&&sec<=5&&sec>0)
  if(clock.textContent!==sec+'s'){
    clock.textContent=sec+'s'
    if(active&&sec<=5&&sec>0) animate(clock,[{transform:'scale(1.24)'},{transform:'scale(1)'}],300)
  }
  if(!ms){
    game.querySelector('#youtube')?.remove()
    const player=game.querySelector('#clip')
    if(player&&!player.paused)player.pause()
    game.querySelectorAll('.choice:enabled').forEach(el=>el.disabled=true)
    const feedback=document.querySelector('#feedback')
    if(feedback&&active&&!state.host&&feedback.textContent!=='Time’s up'){
      feedback.textContent='Time’s up'
      animate(feedback,[{transform:'scale(.9)'},{transform:'scale(1)'}],260)
    }
  }
}
setInterval(tick,80)
function render(last){
  const {phase,host,code,players,index,total,question:q,count,pick,score,remaining,year}=state
  const result=phase==='result'
  sound.hidden=!host
  if(!host&&!music.paused)music.pause()
  if(host){
    musicLabel()
    music.playbackRate=1
    music.volume=result?.14:.28
  }
  const ranks=players.map((p,i)=>{
    const place=1+players.findIndex(o=>o.score===p.score)
    const old=last?.players.findIndex(o=>o.name===p.name)??-1
    const rise=old-i
    return `<div class="row rank" style="--order:${Math.min(i,7)}">
      <strong><span class="place">${phase==='lobby'?'✦':place}</span> ${escapeHTML(p.name)}</strong>
      <span>${phase==='lobby'?'Ready':(rise>0?'<em>↑ '+rise+'</em> ':'')+'<b class="points">'+p.score+'</b> pts'}</span></div>`
  }).join('')
  const invite=`<a href="/?join=${code}" target="_blank" rel="noopener">Play along in a new tab ↗</a>`
  const clip=host&&phase==='open'&&remaining>0&&clips.get(index+1)
  let body=''
  if(phase==='lobby'){
    body=`<div class="center"><p>${host?'Join at '+escapeHTML(location.host)+' with PIN':'You’re in! Game PIN'}</p>
      <div class="big">${code}</div><p>${year} · ${total} questions · 100 points per correct answer</p>
      ${host?invite:'<span class="waiting">Waiting for the host</span>'}</div>
      ${host?clipSetup(year):''}<h3>Players (${players.length})</h3>${ranks}
      ${host?`<div class="buttons">${button('copy','Copy join link','secondary')}${button('next','Start game →')}</div>`:''}`
  }else if(phase==='final'){
    body=`<div class="center"><div class="icon">🏆</div><h2>Final scores</h2>${podium(players)}<p class="gold">${players.filter(p=>p.score===players[0].score).map(p=>escapeHTML(p.name)).join(' & ')||'Quiz complete!'}</p></div>${ranks}<p><a href="/">Back to home</a></p>`
  }else{
    const locked=result||host||pick!=null||remaining<=0
    const options=q.choices.map((c,i)=>`<button style="--i:${i}" class="choice ${pick===i?'picked':''} ${q.answer===i?'correct':''}" data-action="answer" data-pick="${i}" ${locked?'disabled':''}><b>${'ABCD'[i]}</b><span>${escapeHTML(c)}</span>${q.answer===i?'<strong>✓</strong>':result&&pick===i?'<strong>✕</strong>':''}</button>`).join('')
    body=`<div class="row"><span>Question ${index+1} / ${total}</span><span class="icon">${escapeHTML(q.icon||'🎉')}</span>
      ${result?'<b>Answer</b>':'<b class="gold" id="clock"></b>'}</div>
      ${result?'':'<div class="track"><div></div></div>'}
      ${clip?videoWindow(clip):q.image&&host?`<img alt="" src="${escapeHTML(q.image)}">`:''}
      <h2 class="prompt">${escapeHTML(q.question)}</h2><div class="buttons">${options}</div>
      <div class="row summary"><p id="${host?'count':'feedback'}" role="status">${host?count+' / '+players.length+' answered':result?(pick===q.answer?'Correct! +100':pick==null?'Time’s up':'Unlucky!'):pick!=null?'✓ Locked in':remaining?'Tap your answer':'Time’s up'}</p>
      ${host?(result?button('next',index+1===total?'Final scores':'Next question →'):button('reveal','Reveal answer')): '<span class="score"><b class="points">'+score+'</b> pts</span>'}</div>
      ${result?'<h3>Leaderboard</h3>'+ranks:''}`
  }
  const setup=game.querySelector('#videos')
  game.querySelector('#clip')?.pause()
  game.className=phase+(phase==='open'&&pick!=null?' locked':'')
  game.innerHTML=`<div class="panel"><div class="row brand"><span>${host?'HOST':'PLAYER'} · ${year}</span><span>PIN ${code}</span></div>${body}</div>`
  if(setup&&phase==='lobby')game.querySelector('#videos')?.replaceWith(setup)
  updateVideo(clip)
  const fresh=last?.index!==index||last?.phase!==phase
  if(fresh&&phase==='open'){
    game.classList.add('enter')
    window.scrollTo(0,0)
  }
  if(fresh&&(result||phase==='final')){
    if((result&&pick===q.answer)||(phase==='final'&&players.length)) celebrate()
    if(result){
      const points=game.querySelectorAll('.rank .points')
      players.forEach((p,i)=>countUp(points[i],last?.players.find(o=>o.name===p.name)?.score,p.score))
      countUp(game.querySelector('.score .points'),last?.score,score)
    }
  }
  if(phase==='lobby'){
    const rows=game.querySelectorAll('.rank')
    players.forEach((p,i)=>{
      if(!last?.players.some(o=>o.name===p.name))animate(rows[i],[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],320)
    })
  }
}
function podium(players){
  const top=players.slice(0,3)
  return '<div class="podium">'+top.map((p,i)=>{
    const place=1+top.findIndex(o=>o.score===p.score)
    return `<div style="--place:${place};order:${[2,1,3][i]}"><b>${escapeHTML(p.name)}</b><small>${p.score} pts</small><div>${place}</div></div>`
  }).join('')+'</div>'
}
function reduced(){
  return matchMedia('(prefers-reduced-motion: reduce)').matches||document.body.classList.contains('still')
}
function animate(el,frames,duration){
  if(!reduced())el.animate(frames,{duration,easing:'cubic-bezier(.2,.8,.2,1)'})
}
function countUp(el,from,to){
  if(!el||from==null||from===to||reduced())return
  const start=performance.now()
  function step(t){
    const x=Math.min(1,(t-start)/720)
    el.textContent=Math.round(to-(to-from)*(1-x)**3)
    if(x<1&&el.isConnected)requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
function celebrate(){
  if(reduced())return
  for(let i=0;i<64;i++){
    const bit=document.createElement('i')
    bit.className='confetti'
    bit.style.background=['#ffd565','#7bf4dc','#ff7197','#bda2ff','#89caff'][i%5]
    document.body.append(bit)
    const x=(Math.random()-.5)*112
    const y=25+Math.random()*49
    const frames=Array.from({length:25},(_,j)=>{
      const t=j/24
      return {transform:`translate(${x*t}vw,${(y+68)*t*t-2*y*t}vh) rotate(${t*900}deg) rotateY(${t*650}deg)`,opacity:Math.min(1,(1-t)*4)}
    })
    bit.animate(frames,{duration:1250+Math.random()*650,delay:Math.random()*120,fill:'both'}).onfinish=()=>bit.remove()
  }
}
const motion=document.createElement('button')
motion.className='motion'
function setMotion(off){
  document.body.classList.toggle('still',off)
  motion.textContent=off?'Motion off':'Motion on'
  motion.setAttribute('aria-pressed',String(!off))
}
setMotion(localStorage.getItem('still')==='yes')
motion.onclick=()=>{
  const off=!document.body.classList.contains('still')
  setMotion(off)
  localStorage.setItem('still',off?'yes':'no')
  if(off) document.querySelectorAll('.confetti').forEach(b=>b.remove())
}
document.querySelector('main').append(motion)
