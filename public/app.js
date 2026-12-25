const game=document.querySelector('#game'), notice=document.querySelector('#status')
const params=new URLSearchParams(location.search)
const escapeHTML=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const button=(action,label,style='primary')=>`<button class="${style}" data-action="${action}">${label}</button>`
let state, session, busy=false, timer, deadline=0, previous=''
const code=params.get('room')
if(code) session=JSON.parse(sessionStorage.getItem('room'+code)||'null')
if(session) send('view')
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
game.onclick=async e=>{
  const b=e.target.closest('[data-action]')
  if(!b)return
  const a=b.dataset.action
  if(a==='joinForm')return join()
  if(a==='copy'){
    try{await navigator.clipboard.writeText(location.origin+'/?join='+state.code);b.textContent='Copied!'}catch{notice.textContent=location.origin+'/?join='+state.code}
    return
  }
  send(a,{year:document.querySelector('#year')?.value,pick:Number(b.dataset.pick)})
}
async function send(action,extra={}){
  if(busy){
    if(action!=='view') setTimeout(()=>send(action,extra),120)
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
    state=data
    deadline=Date.now()+data.remaining
    const key=JSON.stringify({...data,remaining:data.remaining>0})
    if(key!==previous){render();previous=key}
    tick()
  }catch(e){notice.textContent=e.message}
  finally{
    busy=false
    if(session&&state?.phase!=='final')timer=setTimeout(()=>send('view'),1400)
  }
}
function tick(){
  const clock=document.querySelector('#clock')
  if(clock)clock.textContent=Math.max(0,Math.ceil((deadline-Date.now())/1000))+'s'
}
setInterval(tick,200)
function render(){
  const {phase,host,code,players,index,total,question:q,count,pick,score,remaining,year}=state
  const result=phase==='result'
  const ranks=players.map((p,i)=>`<div class="row rank"><strong>${phase==='lobby'?'✦':1+players.findIndex(o=>o.score===p.score)} &nbsp; ${escapeHTML(p.name)}</strong><span>${phase==='lobby'?'Ready':p.score+' pts'}</span></div>`).join('')
  const invite=`<a href="/?join=${code}" target="_blank" rel="noopener">Play along in a new tab ↗</a>`
  let body=''
  if(phase==='lobby'){
    body=`<div class="center"><p>${host?'Join at '+escapeHTML(location.host)+' with PIN':'You’re in! Game PIN'}</p>
      <div class="big">${code}</div><p>${year} · ${total} questions · 100 points per correct answer</p>
      ${host?invite:'Waiting for the host to start…'}</div>
      <h3>Players (${players.length})</h3>${ranks}
      ${host?`<div class="buttons">${button('copy','Copy join link','secondary')}${button('next','Start game →')}</div>`:''}`
  }else if(phase==='final'){
    body=`<div class="center"><div class="icon">🏆</div><h2>Final scores</h2><p class="gold">${players.filter(p=>p.score===players[0].score).map(p=>escapeHTML(p.name)).join(' & ')||'Quiz complete!'}</p></div>${ranks}<p><a href="/">Back to home</a></p>`
  }else{
    const locked=result||host||pick!=null||remaining<=0
    const options=q.choices.map((c,i)=>`<button class="choice ${pick===i?'picked':''} ${q.answer===i?'correct':''}" data-action="answer" data-pick="${i}" ${locked?'disabled':''}><b>${'ABCD'[i]}</b>${escapeHTML(c)} ${q.answer===i?'✓':''}</button>`).join('')
    body=`<div class="row"><span>Question ${index+1} / ${total}</span><span class="icon">${escapeHTML(q.icon||'🎉')}</span>
      ${result?'<b>Answer</b>':'<b class="gold" id="clock"></b>'}</div>
      ${q.image&&host?`<img alt="" src="${escapeHTML(q.image)}">`:''}
      <h2>${escapeHTML(q.question)}</h2><div class="buttons">${options}</div>
      <div class="row"><p>${host?count+' / '+players.length+' answered':result?(pick===q.answer?'+100 points!':'No points this time'):pick!=null?'Answer locked in':remaining?'Tap your answer':'Time’s up'}</p>
      ${host?(result?button('next',index+1===total?'Final scores':'Next question →'):button('reveal','Reveal answer')):score+' pts'}</div>
      ${result?'<h3>Leaderboard</h3>'+ranks:''}`
  }
  game.innerHTML=`<div class="panel"><div class="row brand"><span>${host?'HOST':'PLAYER'} · ${year}</span><span>PIN ${code}</span></div>${body}</div>`
}
