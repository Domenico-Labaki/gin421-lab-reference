import {generateAuthenticationOptions,generateRegistrationOptions,verifyAuthenticationResponse,verifyRegistrationResponse} from '@simplewebauthn/server'
export function check(ok,status=400){
    if(!ok)throw Object.assign(new Error('Rejected'),{status})
}
const encode=s=>new TextEncoder().encode(s)
const hex=data=>Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,'0')).join('')
export const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
export const hash=async input=>hex(await crypto.subtle.digest('SHA-256',encode(input)))
const sessionAge=180*86400000
async function protect(env,key){
    const secret=await crypto.subtle.importKey('raw',encode(env.RECOVERY_PEPPER),{name:'HMAC',hash:'SHA-256'},false,['sign'])
    return hex(await crypto.subtle.sign('HMAC',secret,encode(key)))
}
export async function identify(q,request){
    const token=request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
    check(token,401)
    const id=await hash(token)
    const user=await q('SELECT p.id,p.name,s.expires FROM players p JOIN sessions s ON p.id=s.player WHERE s.hash=? AND expires>?',id,Date.now()).first()
    check(user,401)
    if(user.expires<Date.now()+sessionAge/2)await q('UPDATE sessions SET expires=? WHERE hash=?',Date.now()+sessionAge,id).run()
    return {...user,session:id}
}
export async function auth(kind,phase,body,env,q){
    const rpID=new URL(env.ORIGIN).hostname
    check(['login','register','recover'].includes(kind))
    if(phase==='start'){
        let player=null,name=null,recovery=null
        if(kind==='register'){
            name=body.name
            check(typeof name==='string'&&/^[a-zA-Z0-9_-]{3,16}$/.test(name)&&! /^(admin|administrator|moderator|system|root|support|staff|cloudflare|usek)$/i.test(name))
            check(!await q('SELECT id FROM players WHERE name=?',name).first(),409)
            player=crypto.randomUUID()
        }
        if(kind==='recover'){
            check(typeof body.key==='string'&&/^[a-f0-9]{32}$/.test(body.key),401)
            recovery=await protect(env,body.key)
            const row=await q('SELECT p.id,p.name FROM players p JOIN recovery_keys r ON r.player=p.id WHERE r.hash=?',recovery).first()
            check(row,401)
            player=row.id
            name=row.name
        }
        const options=kind==='login'?await generateAuthenticationOptions({rpID,userVerification:'required'}):
            await generateRegistrationOptions({rpID,rpName:'Knoppix Den Arcade',userID:encode(player),userName:name,attestationType:'none',authenticatorSelection:{residentKey:'required',userVerification:'required'},supportedAlgorithmIDs:[-7,-257]})
        const id=random()
        await q('INSERT INTO challenges VALUES(?,?,?,?,?,?,?)',id,kind,player,name,options.challenge,recovery,Date.now()+180000).run()
        return {id,options}
    }
    const keyOnly=body.keyOnly===true
    check(phase==='finish'&&typeof body.id==='string')
    check(keyOnly?kind!=='login'&&!body.response:typeof body.response?.id==='string')
    const row=await q('DELETE FROM challenges WHERE id=? AND kind=? AND expires>? RETURNING *',body.id,kind,Date.now()).first()
    check(row,401)
    const params={response:body.response,expectedOrigin:env.ORIGIN,expectedRPID:rpID,expectedChallenge:row.challenge,requireUserVerification:true}
    let {player,name}=row
    const statements=[]
    let key
    if(kind==='login'){
        const cred=await q('SELECT k.*,p.name FROM passkeys k JOIN players p ON p.id=k.player WHERE k.id=?',body.response.id).first()
        check(cred,401)
        const v=await verifyAuthenticationResponse({...params,credential:{id:cred.id,publicKey:Uint8Array.from(atob(cred.pub),c=>c.charCodeAt(0)),counter:cred.counter}}).catch(()=>null)
        check(v?.verified,401)
        player=cred.player
        name=cred.name
        statements.push(q('UPDATE passkeys SET counter=? WHERE id=? AND counter=?',v.authenticationInfo.newCounter,cred.id,cred.counter))
    }else{
        let credential
        if(!keyOnly){
            const v=await verifyRegistrationResponse(params).catch(()=>null)
            check(v?.verified,401)
            credential=v.registrationInfo.credential
        }
        key=random().slice(0,32)
        if(kind==='register')statements.push(q('INSERT INTO players VALUES(?,?,?)',player,name,Date.now()))
        else{
            // Abort the whole transaction if the recovery key has already rotated.
            statements.push(q('UPDATE recovery_keys SET hash=CASE WHEN hash=? THEN hash ELSE NULL END WHERE player=?',row.recovery,player))
            statements.push(q('DELETE FROM sessions WHERE player=?',player),q('DELETE FROM passkeys WHERE player=?',player),q('DELETE FROM recovery_keys WHERE player=?',player))
        }
        if(credential)statements.push(q('INSERT INTO passkeys VALUES(?,?,?,?)',credential.id,player,btoa(String.fromCharCode(...credential.publicKey)),credential.counter))
        statements.push(q('INSERT INTO recovery_keys VALUES(?,?)',await protect(env,key),player))
    }
    const token=random()
    const tokenHash=await hash(token),expires=Date.now()+sessionAge
    if(kind==='login')statements.push(q('INSERT INTO sessions VALUES(?,(SELECT player FROM passkeys WHERE id=? AND player=?),?)',tokenHash,body.response.id,player,expires))
    else statements.push(q('INSERT INTO sessions VALUES(?,?,?)',tokenHash,player,expires))
    try{await env.DB.batch(statements)}catch(e){
        if(/UNIQUE constraint failed: players.name/.test(e.message))check(false,409)
        if(/constraint failed/i.test(e.message))check(false,401)
        throw e
    }
    return {name,token,key}
}
