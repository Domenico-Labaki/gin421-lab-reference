export const FIZZ_TICKS=600
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
    const ginger=[
        '.......yy.......','......ywwy......','.....ywgggy.....','.....yggggy.....',
        '....ygggrggy....','...ywgggrrggy...','...ygggrrrggy...','..ywgrgrrrrggy..',
        '..yggrrrwyrrgy..','.yggrrrywwrrggy.','.yggrrywwwyrrgy.','yggggryyyyrrgggy',
        'ygggggrrrrgggggy','.yooooooooooooy.','..rrrrrrrrrrrr..'
    ]
    const gingerWidths=ginger.map(row=>8-row.search(/[^.]/))
    function bottleWidth(j){
        if(j<0)return 8
        if(j<4||j===6||j===7)return j<4?8:7
        return j<11?6:j<24?6+Math.floor((j-10)*.75):j<44?16:j<49?14:j<55?15:13
    }
    function touches(m,bx){
        const top=Math.round(m.y)-7-172
        if(top>56||top+14< -1)return false
        const distance=Math.abs(Math.round(m.x)-Math.round(bx))
        for(let i=Math.max(0,-1-top);i<ginger.length&&top+i<=56;i++){
            const half=gingerWidths[i]
            if(distance<half+bottleWidth(top+i))return true
        }
        return false
    }

export function fizzShake(time,lives){
    return lives===2?Math.sin(time*48):lives===1?2.5*Math.sin(time*78):0
}
function random(s){
    let n=s.seed
    n^=n<<13
    n^=n>>>17
    n^=n<<5
    s.seed=n>>>0
    return s.seed/4294967296
}
export function newFizz(seed){
    const s={seed,tick:0,lives:3,score:0,x:160,goal:160,mints:[],next:0}
    s.nextGinger=3+random(s)*2
    return s
}
// Negative inputs are left, right and idle. Nonnegative values are drag targets.
export function fizzTick(s,input,events){
    const dt=1/120,time=++s.tick/120,rnd=()=>random(s)
    let {x,goal,mints,next,nextGinger,lives,score}=s
    const dir=input===-1?-1:input===-2?1:0
    if(input>=0)goal=input
        if(dir)goal=x+dir*180*dt
        const old=x
        x=clamp(x+clamp(goal-x,-240*dt,240*dt),19,301)
        const bx=x+fizzShake(time,lives)
        if(time>=nextGinger){
            mints.push({ginger:true,x:clamp(x+rnd()*30-15,10,310),y:14,vy:Math.min(265,205+time*1.5),vx:0})
            nextGinger=time+6+rnd()*4
        }
        if(time>=next){
            mints.push({x:next===0||rnd()<.47?x:12+rnd()*296,y:13,vy:Math.min(175,72+time*2),vx:0,passed:false})
            next=time+Math.max(.37,1-time*.016)
        }
        for(const m of mints){
            if(m.bounced)m.vy+=345*dt
            m.x+=m.vx*dt
            m.y+=m.vy*dt
            if(m.ginger){
                if(touches(m,bx)){
                    m.done=true
                    events?.push({x:m.x,y:m.y})
                    lives--
                    if(!lives)break
                }else if(m.y>236){
                    score++
                    m.done=true
                }
                continue
            }
            if(m.bounced)continue
            const dx=m.x-bx,d=Math.abs(dx)
            if(!m.passed&&m.y>=172){
                m.passed=true
                if(d<=6){
                    m.done=true
                    lives--
                    if(!lives)break
                    continue
                }
                score++
            }
            const width=m.y<176?8:clamp(6+(m.y-182)*.75,6,16)
            if(m.y>=167&&m.y<227&&d<width+5&&(d>6||m.passed)){
                const side=Math.sign(dx)||1
                m.bounced=true
                if(!m.passed)score++
                m.x=bx+side*(width+5)
                m.vx=side*(75+Math.abs(x-old)/dt*.42+rnd()*40)
                m.vy=-m.vy*(m.y<177?.82:.5)
            }
        }
        mints=mints.filter(m=>!m.done&&m.y<248&&m.x>-10&&m.x<330)
    Object.assign(s,{x,goal,mints,next,nextGinger,lives,score})
}
export {ginger,bottleWidth}
