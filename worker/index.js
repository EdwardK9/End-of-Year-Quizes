import quiz from '../data/2026.json' with { type: 'json' }
const editions = {2026: quiz}
const json = data => Response.json(data,{headers:{'Cache-Control':'no-store'}})
const error = message => Response.json({error:message},{status:400})

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if(path === '/api/years') return json(Object.keys(editions).reverse())
    if(path !== '/api/game' || request.method !== 'POST') return new Response('Not found',{status:404})
    const b = await request.json().catch(()=>null)
    if(!b || !['create','join','view','next','answer','reveal'].includes(b.action)) return error('Unknown request')
    const creating = b.action === 'create'
    if(creating && !Object.hasOwn(editions,String(b.year))) return error('Choose a year')
    for(let attempt=0;attempt<5;attempt++){
      const code = creating ? String(100000 + crypto.getRandomValues(new Uint32Array(1))[0]%900000) : String(b.code)
      if(!/^\d{6}$/.test(code)) return error('Enter six digits')
      const room = env.ROOMS.get(env.ROOMS.idFromName(code))
      const response = await room.fetch('https://room/',{method:'POST',body:JSON.stringify({...b,code})})
      if(response.status !== 409) return response
    }
    return error('Please try again')
  }
}

export class QuizRoom {
  constructor(ctx){this.ctx=ctx}
  async alarm(){await this.ctx.storage.deleteAll()}
  async fetch(request){
    const b=await request.json()
    return this.ctx.blockConcurrencyWhile(async()=>{
      const db=this.ctx.storage
      let s=await db.get('game')
      let token=b.token
      if(b.action==='create'){
        if(s) return new Response(null,{status:409})
        token=crypto.randomUUID()
        s={year:b.year,code:b.code,host:token,players:[],index:-1,phase:'lobby',end:0}
        await db.setAlarm(Date.now()+86400000)
      }
      if(!s) return error('Game not found. Check the PIN.')
      const pack=editions[s.year]
      const host=token===s.host
      if(b.action==='join'){
        const name=String(b.name||'').trim().slice(0,24)
        if(!name || s.players.some(p=>p.name.toLowerCase()===name.toLowerCase())) return error('Choose another name')
        if(s.phase==='final'||s.players.length>=50) return error('This game is closed')
        token=crypto.randomUUID()
        s.players.push({token,name,score:0,pick:null})
      }
      const me=s.players.find(p=>p.token===token)
      if(!me&&!host) return error('Join this game again')
      const now=Date.now()
      if(['next','reveal','answer'].includes(b.action)&&b.index!==s.index) return error('Question changed')
      if(b.action==='next'){
        if(!host||!['lobby','result'].includes(s.phase)) return error('Cannot advance yet')
        s.index++
        s.phase=s.index===pack.length?'final':'open'
        s.end=now+1000*(pack[s.index]?.seconds||30)
        for(const p of s.players) p.pick=null
      }
      const q=pack[s.index]
      if(b.action==='answer'){
        if(!me||me.pick!==null||s.phase!=='open'||now>=s.end||!Number.isInteger(b.pick)||!q.choices[b.pick]) return error('Answers closed')
        me.pick=b.pick
      }
      if(b.action==='reveal'){
        if(!host||s.phase!=='open') return error('Cannot reveal yet')
        for(const p of s.players) if(p.pick===q.answer) p.score+=100
        s.phase='result'
      }
      if(b.action!=='view') await db.put('game',s)
      return json({code:s.code,year:s.year,token,host,index:s.index,phase:s.phase,total:pack.length,
        remaining:Math.max(0,s.end-now),pick:me?.pick,score:me?.score,
        players:s.players.map(({name,score})=>({name,score})).sort((a,b)=>b.score-a.score),
        count:s.players.filter(p=>p.pick!==null).length,
        question:q&&{seconds:q.seconds||30,question:q.question,choices:q.choices,icon:q.icon,image:q.image,video:host?q.video:undefined,song:q.song,answer:s.phase==='result'?q.answer:undefined}})
    })
  }
}
