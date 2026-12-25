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
const slots=[5,13,20,27,35,43,48]
const clips=new Map()
const offsets=new Map()
const storageKey='eoy:2026:clips'
let resumeTheme=false
function videoId(raw){
  try{
    const u=new URL(raw)
    const host=u.hostname.replace(/^(www|m|music)\./,'')
    if(!['https:','http:'].includes(u.protocol))return ''
    const [,kind,value]=u.pathname.split('/')
    const id=host==='youtu.be'?kind:
      ['youtube.com','youtube-nocookie.com'].includes(host)?
        kind==='watch'?u.searchParams.get('v'):['shorts','embed','live'].includes(kind)?value:'':''
    return /^[a-zA-Z0-9_-]{11}$/.test(id||'')?id:''
  }catch{return ''}
}
function restoreClips(){
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey)||'[]')
    for(const [n,id,t] of saved){
      if(slots.includes(n)&&/^[\w-]{11}$/.test(id)){
        clips.set(n,id)
        offsets.set(n,Math.max(0,parseInt(t)||0))
      }
    }
    if(!saved.length&&code){
      for(const [n,url] of JSON.parse(sessionStorage.getItem('videos-'+code)||'[]')){
        if(slots.includes(n)&&videoId(url))clips.set(n,videoId(url))
      }
    }
  }catch{notice.textContent='Could not restore saved clips.'}
}
function persist(){
  const links=slots.filter(n=>clips.has(n)&&!clips.get(n).startsWith('blob:'))
  localStorage.setItem(storageKey,JSON.stringify(links.map(n=>[n,clips.get(n),offsets.get(n)||0])))
  sessionStorage.removeItem('videos-'+state.code)
}
function assign(n,value,start=0){
  const prev=clips.get(n)
  if(prev?.startsWith('blob:'))URL.revokeObjectURL(prev)
  if(value)clips.set(n,value)
  else clips.delete(n)
  offsets.set(n,start)
}
function refreshSetup(message){
  const setup=game.querySelector('#videos')
  if(!setup)return
  setup.open=true
  setup.outerHTML=clipSetup(state.year,true)
  game.querySelector('#clipNotice').textContent=message
  try{persist()}catch{game.querySelector('#clipNotice').textContent+=' Browser storage unavailable. Keep this tab open.'}
}
function importLinks(){
  const raw=game.querySelector('#batch').value
  // Markdown may repeat a URL as the visible label. Use the destination once.
  const plain=raw.replace(/\[[^\]\n]*\]\(\s*(https?:\/\/[^\s)]+)\s*\)/gi,' $1 ')
  const msg=game.querySelector('#clipNotice')
  const parts=plain.split(/\bslide\s*#?\s*(\d+)\b/i)
  const links=text=>text.match(/https?:\/\/[^\s<>\])"']+/gi)||[]
  let urls=links(plain)
  if(parts.length>1){
    const byQuestion=new Map()
    for(let i=1;i<parts.length;i+=2){
      const n=Number(parts[i])-1
      const found=links(parts[i+1])
      if(!slots.includes(n)||byQuestion.has(n)||found.length!==1){
        msg.textContent='Use one link each for slides 6, 14, 21, 28, 36, 44 and 49. No changes made.'
        return
      }
      byQuestion.set(n,found[0])
    }
    if(byQuestion.size!==slots.length||urls.length!==slots.length){
      msg.textContent='Include all seven slide labels and one link per slide. No changes made.'
      return
    }
    urls=slots.map(n=>byQuestion.get(n))
  }
  const ids=urls.map(videoId)
  if(ids.length!==slots.length||ids.some(id=>!id)||new Set(ids).size!==slots.length){
    msg.textContent='Paste seven different YouTube links. No changes made.'
    return
  }
  ids.forEach((id,i)=>assign(slots[i],id,startAt(urls[i])))
  refreshSetup('Seven links saved. Playback depends on YouTube embedding permissions.')
}
function startAt(url){
  const u=new URL(url)
  const t=u.searchParams.get('start')||u.searchParams.get('t')||'0'
  const m=t.match(/^(?:(\d+)h)?(?:(\d+)m)?(\d*)s?$/)
  return m?Math.min(86400,3600*Number(m[1]||0)+60*Number(m[2]||0)+Number(m[3])):0
}
function saveLink(n){
  const input=game.querySelector('#link'+n)
  const raw=input.value.trim()
  const id=videoId(raw)
  if(!id){input.setCustomValidity('Paste a valid YouTube video link');input.reportValidity();return}
  assign(n,id,startAt(raw))
  refreshSetup('Link saved for question '+n+'.')
}
let demoTimer
let demoResume=false
const demo=new Audio()
function finishDemo(){
  if(!demoTimer)return
  clearTimeout(demoTimer)
  demoTimer=null
  demo.pause()
  const btn=game.querySelector('#demo')
  if(btn)btn.textContent='Test speakers'
  if(demoResume)playTheme()
  sound.hidden=false
}
function soundCheck(){
  if(demoTimer)return finishDemo()
  demoResume=!music.paused
  music.pause()
  sound.hidden=true
  demo.src='/theme.mp3'
  demo.volume=.45
  game.querySelector('#demo').textContent='Stop test'
  demoTimer=setTimeout(finishDemo,5000)
  demo.play().catch(()=>{
    finishDemo()
    notice.textContent='Audio could not start. Check your browser’s sound settings.'
  })
}
function clipSetup(year,open=false){
  if(String(year)!=='2026')return ''
  return `<details id="videos" ${open?'open':''}>
    <summary>♫ &nbsp; Song rounds <span>${clips.size} / 7 linked</span></summary>
    <p>Paste a numbered list with slide labels in any order, or seven plain links in slide order (6, 14, 21, 28, 36, 44, 49). Markdown links work too. YouTube titles can appear in the separate music window. Keep it off the shared display.</p>
    <textarea id="batch" rows="3" placeholder="Paste all seven YouTube links here" aria-label="Seven song links"></textarea>
    <div class="buttons"><button class="primary" id="import">Save seven links</button><button class="secondary" id="bulk">Choose local files</button></div>
    <p id="clipNotice" role="status"></p>
    <small>Links are saved in this browser. Local audio or video stays in this tab. Name files Q05, Q13, Q20, Q27, Q35, Q43 and Q48. Missing clips use text clues.</small>
    ${slots.map(n=>`<div class="slot">
      <label for="link${n}">Q${n} · Slide ${n+1}</label>
      <input id="link${n}" type="url" autocomplete="off" placeholder="${clips.has(n)?'✓ Added':'YouTube URL'}">
      <button class="primary" data-link="${n}">Save</button><button class="secondary" data-slot="${n}">File</button>
      ${clips.has(n)?`<label class="offset">Start (sec) <input type="number" min="0" max="86400" value="${offsets.get(n)||0}" data-time="${n}"></label><button data-clear="${n}">Clear</button>`:''}
    </div>`).join('')}
    <button class="secondary" id="demo">Test speakers</button> <small>5 seconds of the quiz theme</small>
    <p>Clips run for up to 25 seconds. The eight other video questions are already linked.</p>
  </details>`
}
function chooseVideos(n){
  const input=document.createElement('input')
  input.type='file'
  input.accept='video/*,audio/*'
  input.multiple=!n
  input.onchange=()=>{
    let skipped=0
    for(const file of input.files){
      const number=n||Number(file.name.match(/^q?0*(\d+)(?=[ ._-])/i)?.[1])
      if(!slots.includes(number)){skipped++;continue}
      assign(number,URL.createObjectURL(file))
    }
    refreshSetup(skipped?'Some names did not match. Add those files individually.':'Local media ready.')
  }
  input.click()
}
function videoWindow(clip,n){
  const start=offsets.get(n)||0
  const local=clip.startsWith('blob:')
  const player=local?'<video id="clip" playsinline controls aria-label="Song clip"></video>':
    `<iframe title="Question video" id="youtube" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(clip)}?autoplay=1&amp;playsinline=1&amp;rel=0&amp;start=${start}&amp;end=${start+25}"></iframe>`
  return `<section class="screen">${player}<small id="videoHint">If playback is blocked, press play or use the clue.</small></section>`
}
// Keep YouTube's complete player in a dedicated host window.
// Only neutral artwork and local audio controls belong on the shared screen.
let deck=null
let playingRound=null
function deckReady(){
  try{return !!(deck&&!deck.closed&&deck.document.getElementById('deck'))}
  catch{return false}
}
function stopDeck(){
  if(playingRound===null)return
  playingRound=null
  if(deckReady())deck.document.getElementById('deck').textContent='Waiting for the next song…'
}
function startDeck(clip,n){
  if(!deckReady())return
  const target=deck.document.getElementById('deck')
  target.innerHTML=videoWindow(clip,n)
  playingRound=n
}
function openDeck(){
  if(!deckReady()){
    playingRound=null
    deck=window.open('','_blank','popup,width=640,height=450')
    if(!deck){notice.textContent='Allow pop-ups for this site, then try again.';return}
    const doc=deck.document
    doc.title='Quiz • Private music player'
    doc.body.style.cssText='background:#17132c;color:white;font:18px system-ui;text-align:center;padding:12px'
    doc.body.innerHTML='<style>iframe{display:block;width:100%;height:clamp(200px,65vh,480px);margin:14px auto;border:0}small{color:#b6ede4}</style><strong>Private music player</strong><p>Keep this window off the shared display.</p><div id="deck">Waiting for the next song…</div>'
  }
  deck.focus()
  if(state.phase==='open'&&state.question?.song&&deadline>Date.now()&&playingRound!==state.index+1){
    const clip=clips.get(state.index+1)
    if(clip&&!clip.startsWith('blob:'))startDeck(clip,state.index+1)
  }
  syncDeckLabel()
}
function syncDeckLabel(){
  const btn=game.querySelector('#openDeck')
  if(!btn)return
  const label=deckReady()?'Music window ready ↗':'Open music window ↗'
  if(btn.textContent!==label)btn.textContent=label
}
window.addEventListener('pagehide',()=>{
  stopDeck()
  if(deckReady())deck.close()
})
setInterval(syncDeckLabel,900)
function playerButton(){
  return '<button id="openDeck" class="secondary">'+(deckReady()?'Music window ready ↗':'Open music window ↗')+'</button>'
}
function mysteryTrack(clip){
  const local=clip.startsWith('blob:')
  const bars=Array.from({length:27},(_,i)=>{
    const height=18+Math.round(46*Math.abs(Math.sin(i*1.9))*Math.sin((i+1)*Math.PI/28))
    return '<i style="width:2%;height:'+height+'px;border-radius:20px;background:linear-gradient(#ffe28d,#8df3db)"></i>'
  }).join('')
  return `<section class="screen" style="border:1px solid #766aa5;background:radial-gradient(ellipse at top,#49306e,#14132e);padding:20px;border-radius:18px">
    <strong style="letter-spacing:.16em;color:#ffe298">MYSTERY TRACK · ${slots.indexOf(state.index+1)+1} / ${slots.length}</strong>
    <div id="wave" aria-hidden="true" style="height:88px;display:flex;align-items:center;justify-content:center;gap:1.3%">${bars}</div>
    ${local?'<audio id="clip" style="max-width:100%" controls aria-label="Play mystery track"></audio>':playerButton()}
    <small id="videoHint">${local?'':'Keep the player off the shared screen. It may show the answer.'}</small>
  </section>`
}
function updateVideo(url){
  stopDeck()
  if(!url){
    if(resumeTheme){resumeTheme=false;playTheme()}
    return
  }
  resumeTheme=resumeTheme||!music.paused
  music.pause()
  sound.hidden=true
  if(state.question.song){
    if(!reduced())game.querySelectorAll('#wave i').forEach((bar,i)=>{
      bar.animate([{transform:'scaleY(.28)'},{transform:'scaleY(1)'}],{
        duration:260+(i*83)%360,delay:-i*75,direction:'alternate',iterations:Infinity
      })
    })
    if(!url.startsWith('blob:'))startDeck(url,state.index+1)
  }
  const player=game.querySelector('#clip')
  if(!player)return
  const hint=game.querySelector('#videoHint')
  const start=offsets.get(state.index+1)||0
  player.onerror=()=>{player.hidden=true;hint.textContent='Clip unavailable. Use the clue.'}
  player.onloadedmetadata=()=>{if(start<player.duration)player.currentTime=start}
  player.ontimeupdate=()=>{if(player.currentTime>=start+25)player.pause()}
  player.src=url
  player.play().catch(()=>{hint.textContent='Press play to start.'})
  player.onplaying=()=>{hint.textContent=''}
}
const code=params.get('room')
if(code) session=JSON.parse(sessionStorage.getItem('room'+code)||'null')
restoreClips()
if(session)send('view')
else if(params.has('join')||code) join()
else home()

async function home(){
  game.innerHTML=`<header><h1>What a <span>year!</span></h1><p class="lead">One big screen. A phone each. Who remembers the most?</p></header>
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
game.onchange=e=>{
  if(e.target.dataset.time){
    const n=Number(e.target.dataset.time)
    const t=Math.min(86400,Math.max(0,parseInt(e.target.value)||0))
    e.target.value=t
    offsets.set(n,t)
    persist()
  }
}
game.onclick=async e=>{
  if(e.target.id==='openDeck')return openDeck()
  if(e.target.id==='demo')return soundCheck()
  if(e.target.id==='import')return importLinks()
  if(e.target.dataset.clear){assign(Number(e.target.dataset.clear),null);return refreshSetup('Clip cleared.')}
  if(e.target.dataset.link)return saveLink(Number(e.target.dataset.link))
  if(e.target.id==='bulk')return chooseVideos()
  if(e.target.dataset.slot)return chooseVideos(Number(e.target.dataset.slot))
  const b=e.target.closest('[data-action]')
  if(!b)return
  const a=b.dataset.action
  if(a==='next')finishDemo()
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
    stopDeck()
    game.querySelector('#clip')?.pause()
    const screen=game.querySelector('.screen')
    if(screen){
      screen.closest('.stage')?.classList.remove('visual')
      screen.remove()
    }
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
  sound.hidden=!host||!!demoTimer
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
  const clip=host&&phase==='open'&&remaining>0&&(q.video||(q.song&&clips.get(index+1)))
  let body=''
  if(phase==='lobby'){
    body=`<div class="center"><p>${host?'Join at '+escapeHTML(location.host)+' with PIN':'You’re in! Game PIN'}</p>
      <div class="big">${code}</div><p>${year} · ${total} questions · 100 points per correct answer</p>
      ${host?invite:'<span class="waiting">Waiting for the host</span>'}</div>
      ${host&&String(year)==='2026'?`<div class="center" style="margin-top:20px">${playerButton()}<p>For YouTube songs, move this separate window to a private display before starting. For one screen, choose local files for audio-only play.</p></div>`:''}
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
      <div class="stage ${clip||q.image?'visual':''}">
      ${clip?(q.song?mysteryTrack(clip):videoWindow(clip,index+1)):q.image?`<img alt="" src="${escapeHTML(q.image)}">`:''}
      <div>${q.song||q.video?`<span class="type">${q.song?'♫ MUSIC ROUND':'▶ SCREEN ROUND'}</span>`:''}
      <h2 class="prompt">${escapeHTML(q.question)}</h2></div></div><div class="buttons">${options}</div>
      <div class="row summary"><p id="${host?'count':'feedback'}" role="status">${host?count+' / '+players.length+' answered':result?(pick===q.answer?'Correct! +100':pick==null?'Time’s up':'Unlucky!'):pick!=null?'✓ Locked in':remaining?'Tap your answer':'Time’s up'}</p>
      ${host?(result?button('next',index+1===total?'Final scores':'Next question →'):button('reveal','Reveal answer')): '<span class="score"><b class="points">'+score+'</b> pts</span>'}</div>
      ${result?'<h3>Leaderboard</h3>'+ranks:''}`
  }
  const setup=game.querySelector('#videos')
  game.querySelector('#clip')?.pause()
  game.className=phase+(phase==='open'&&pick!=null?' locked':'')
  game.innerHTML=`<div class="panel"><div class="row brand"><span>${host?'HOST':'PLAYER'} · ${year}</span><span>PIN ${code}</span></div>${body}</div>`
  if(setup&&phase==='lobby')game.querySelector('#videos')?.replaceWith(setup)
  const photo=game.querySelector('.stage img')
  if(photo){
    photo.onerror=()=>{photo.parentElement.classList.remove('visual');photo.remove()}
    if(photo.complete&&!photo.naturalWidth)photo.onerror()
  }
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
  if(off)game.querySelectorAll('#wave i').forEach(bar=>bar.getAnimations().forEach(a=>a.cancel()))
  localStorage.setItem('still',off?'yes':'no')
  if(off) document.querySelectorAll('.confetti').forEach(b=>b.remove())
}
document.querySelector('main').append(motion)
