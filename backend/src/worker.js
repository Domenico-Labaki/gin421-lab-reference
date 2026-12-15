import {swingGame} from '../../shared/night.mjs'
import {auth,check,identify,hash,random} from './auth.js'
import {FIZZ_TICKS,fizzTick,newFizz} from '../../shared/fizz-simulation.js'
const lifetime=7200000
const rankSQL='SELECT name,best,ROW_NUMBER() OVER (ORDER BY best DESC,achieved,player) AS rank FROM scores JOIN players ON players.id=scores.player'
const nightRankSQL=rankSQL.replaceAll('scores','night_scores')
async function profile(q,user,ranking=rankSQL){
    const score=await q('SELECT * FROM ('+ranking+') WHERE name=?',user.name).first()
    return score||{name:user.name,best:0,rank:null}
}
async function limit(binding,key){
    check((await binding.limit({key})).success,429)
}
async function route(req,env,ctx){
    const url=new URL(req.url)
    const night=url.pathname.startsWith('/v1/night/')
    const path=night?url.pathname.replace('/v1/night/','/v1/'):url.pathname
    if(night)check(['/v1/leaderboard','/v1/profile','/v1/game/start','/v1/game/checkpoint','/v1/game/finish'].includes(path),404)
    const ranking=night?nightRankSQL:rankSQL
    const table=night?'night_runs':'game_runs'
    const segment=night?360:FIZZ_TICKS
    check(url.search===''&&path.startsWith('/v1/'),404)
    const read=['/v1/profile','/v1/leaderboard'].includes(path)
    check(req.method===(read?'GET':'POST'),405)
    const ip=req.headers.get('cf-connecting-ip')||'local'
    await limit(env.IP_LIMIT,ip)
    const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
    if(path==='/v1/leaderboard'){
        const cached=await caches.default.match(req.url)
        if(cached)return cached.json()
        const result=await q(ranking+' ORDER BY best DESC,achieved,player LIMIT 10').all()
        const list=result.results
        ctx.waitUntil(caches.default.put(req.url,Response.json(list,{headers:{'Cache-Control':'public,max-age=10'}})))
        return list
    }
    let body={}
    if(!read){
        check(req.headers.get('Content-Type')==='application/json',415)
        const length=Number(req.headers.get('Content-Length'))
        check(length>0&&length<=16384,413)
        body=await req.json().catch(()=>null)
        check(body&&typeof body==='object'&&!Array.isArray(body))
    }
    if(Math.random()<.02){
        const now=Date.now()
        ctx.waitUntil(env.DB.batch([q('DELETE FROM challenges WHERE expires<?',now),q('DELETE FROM sessions WHERE expires<?',now),q('DELETE FROM game_runs WHERE started<?',now-lifetime),q('DELETE FROM night_runs WHERE started<?',now-lifetime)]))
    }
    const match=path.match(/^\/v1\/auth\/(register|login|recover)\/(start|finish)$/)
    if(match){
        await limit(env.AUTH_LIMIT,ip)
        check(env.RECOVERY_PEPPER?.length>=32,503)
        return auth(match[1],match[2],body,env,q)
    }
    const user=await identify(q,req)
    if(path==='/v1/profile')return profile(q,user,ranking)
    if(path==='/v1/auth/logout'){
        await q('DELETE FROM sessions WHERE hash=?',user.session).run()
        return {ok:true}
    }
    await limit(env.GAME_LIMIT,user.id)
    if(path==='/v1/game/start'){
        const id=random(),seed=crypto.getRandomValues(new Uint32Array(1))[0]||1
        const started=Date.now()
        await q('INSERT INTO '+table+'(id,player,started,tick,state) VALUES(?,?,?,?,?)',id,user.id,started,0,JSON.stringify(night?null:newFizz(seed))).run()
        return {id,seed,started}
    }
    const final=path==='/v1/game/finish'
    check(final||path==='/v1/game/checkpoint',404)
    const {id,tick,inputs}=body
    check(typeof id==='string'&&Number.isSafeInteger(tick)&&tick>=0&&Array.isArray(inputs)&&inputs.length>0&&inputs.length<=segment)
    check(Object.keys(body).length===3)
    if(night){
        check(inputs.every(v=>typeof v==='string'&&/^(?:[01][0-9]{2}|200)[0-9a-j]{0,18}$/.test(v)))
        check(inputs.reduce((n,v)=>n+v.length-3,0)<=180)
    }else check(inputs.every(v=>Number.isInteger(v)&&v>=-3&&v<=320))
    const r=await q('SELECT * FROM '+table+' WHERE id=? AND player=?',id,user.id).first()
    check(r&&Date.now()-r.started<=lifetime,410)
    const digest=await hash(JSON.stringify([final,tick,inputs]))
    if(r.digest===digest)return final?profile(q,user,ranking):{ok:true}
    check(!r.finished&&tick===r.tick,409)
    check(final||inputs.length===segment)
    check((tick+inputs.length)*1000/120<=Date.now()-r.started+250,425)
    let s=JSON.parse(r.state)
    if(night){
        s=swingGame(null)(s,inputs)
        check(s&&final===(s.health===0),422)
    }else{
        for(const value of inputs){
            check(s.lives>0)
            fizzTick(s,value)
        }
        check(final===(s.lives===0),422)
    }
    const result=await q('UPDATE '+table+' SET state=?,tick=?,digest=?,finished=? WHERE id=? AND player=? AND tick=? AND finished=0',JSON.stringify(s),s.tick,digest,final?Date.now():0,id,user.id,tick).run()
    check(result.meta.changes>0,409)
    if(final)await caches.default.delete(new URL(night?"/v1/night/leaderboard":"/v1/leaderboard",req.url).href).catch(()=>{})
    return final?profile(q,user,ranking):{ok:true}
}
export default {
    async fetch(req,env,ctx){
        if(req.headers.get('Origin')!==env.ORIGIN)return new Response(null,{status:403})
        const headers={'Access-Control-Allow-Origin':env.ORIGIN,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Max-Age':'600','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'}
        if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
        try{return Response.json(await route(req,env,ctx),{headers})}
        catch(e){
            const status=e.status||503
            return Response.json({error:status},{status,headers})
        }
    }
}
