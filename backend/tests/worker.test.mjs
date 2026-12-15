import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from '../src/worker.js'
import {hash,random} from '../src/auth.js'
import {newFizz,fizzTick} from '../../shared/fizz-simulation.js'
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync(new URL('../migrations/0001_arcade.sql',import.meta.url),'utf8'))
const DB={
    prepare(query){
        const stmt=sql.prepare(query)
        return {bind:(...args)=>({
            first:()=>stmt.get(...args),
            run:()=>({meta:stmt.run(...args)}),
            all:()=>({results:stmt.all(...args)})
        })}
    },
    async batch(batch){for(const s of batch)s.run()}
}
const gate={limit:async()=>({success:true})}
const env={ORIGIN:'https://example.org',DB,IP_LIMIT:gate,AUTH_LIMIT:gate,GAME_LIMIT:gate,RECOVERY_PEPPER:random()}
globalThis.caches={default:{match:async()=>null,put:async()=>{},delete:async()=>true}}
const token=random()
sql.prepare('INSERT INTO players VALUES(?,?,?)').run('one','Alice',1)
sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await hash(token),'one',Date.now()+180*86400000)
async function call(path,data,expected=200,bearer=token,origin=env.ORIGIN){
    const body=data?JSON.stringify(data):undefined
    const request=new Request('https://example.org/v1/'+path,{method:data?'POST':'GET',headers:{Origin:origin,Authorization:'Bearer '+bearer,'Content-Type':'application/json','Content-Length':String(body?.length||0)},body})
    const r=await worker.fetch(request,env,{waitUntil(){}})
    assert.equal(r.status,expected,path)
    return r.json()
}
test('origins, credentials, duplicate names, rate limits and validation',async()=>{
    await call('profile',null,401,random())
    const denied=await worker.fetch(new Request('https://example.org/v1/profile'),env,{})
    assert.equal(denied.status,403)
    await call('auth/register/start',{name:'aLiCe'},409)
    await call('auth/register/start',{name:'<script>'},400)
    await call('auth/recover/start',{key:'a'.repeat(32)},401)
    const old=env.IP_LIMIT
    env.IP_LIMIT={limit:async()=>({success:false})}
    await call('leaderboard',null,429)
    env.IP_LIMIT=old
})
test('timing, input bounds, sequence, last life, retries and best score',async()=>{
    const {id,seed}=await call('game/start',{})
    const data={id,tick:0,inputs:Array(600).fill(-3)}
    await call('game/checkpoint',data,425)
    await call('game/checkpoint',{...data,tick:600},409)
    await call('game/finish',{id,tick:0,inputs:[-3]},422)
    await call('game/finish',{id,tick:0,inputs:[-3],score:999},400)
    await call('game/finish',{id,tick:0,inputs:[900]},400)
    assert.equal((await call('leaderboard')).length,0)
    sql.prepare('UPDATE game_runs SET started=? WHERE id=?').run(Date.now()-300000,id)
    const sim=newFizz(seed)
    for(let i=0;sim.lives&&i<60;i++){
        const inputs=[],tick=sim.tick
        while(sim.lives&&inputs.length<600){inputs.push(-3);fizzTick(sim,-3)}
        const path=sim.lives?'game/checkpoint':'game/finish'
        const result=await call(path,{id,tick,inputs})
        assert.deepEqual(await call(path,{id,tick,inputs}),result)
        if(!sim.lives)assert.equal(result.best,sim.score)
    }
    assert.equal(sim.lives,0)
    await call('game/finish',{id,tick:sim.tick,inputs:[-3]},409)
    const list=await call('leaderboard')
    assert.deepEqual(list,[{rank:1,name:'Alice',best:sim.score}])
    sql.prepare("UPDATE scores SET best=99 WHERE player='one'").run()
    sql.prepare("INSERT INTO game_runs(id,player,started,tick,state) VALUES('x','one',1,1,?)").run('{"score":2}')
    sql.exec("UPDATE game_runs SET finished=2 WHERE id='x'")
    assert.equal((await call('profile')).best,99)
})
test('key-only registration and recovery bind the validated identity and rotate keys',async()=>{
    const name='KeyOnly'
    const {id}=await call('auth/register/start',{name})
    const a=await call('auth/register/finish',{id,keyOnly:true,name:'Alice'})
    assert.equal(a.name,name)
    assert.equal(a.key.length,32)
    assert.equal((await call('profile',null,200,a.token)).name,name)
    await call('auth/register/finish',{id,keyOnly:true},401)
    await call('auth/register/start',{name:'KEYONLY'},409)
    const login=await call('auth/login/start',{})
    await call('auth/login/finish',{id:login.id,keyOnly:true},400)
    await call('auth/recover/finish',{id:login.id,keyOnly:true},401)
    const recovery=await call('auth/recover/start',{key:a.key})
    const b=await call('auth/recover/finish',{id:recovery.id,keyOnly:true})
    assert.notEqual(a.key,b.key)
    await call('profile',null,401,a.token)
    await call('auth/recover/start',{key:a.key},401)
    assert.equal((await call('profile',null,200,b.token)).name,name)
})
