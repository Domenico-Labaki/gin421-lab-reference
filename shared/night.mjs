export function swingGame(canvas,best=0,arcade){
    const headless=!canvas,segment=360
    let ticketInfo,session,tick=0,inputs=[],events='',analog=0,shownStatus
    const controls=['a','d','w','s',' ','shift','z','x','c']
    const ctx=canvas?.getContext('2d',{alpha:false})
    const {sin,cos,abs,min,max,floor,round,hypot,sqrt}=Math
    const clamp=(v,a,b)=>min(b,max(a,v)),mod=(a,b)=>((a%b)+b)%b
    const noise=n=>mod(sin(n*71.133+67)*8761,1)
    const ink='#100f26',white='#fff5df',red='#ff344b',mint='#58f9da',yellow='#ffcf56'
    const pitch=88,keys=new Set(),fingers=new Map(),blocks=new Map(),defeated=new Set()
    let drawnMode,W,H,F,mid,horizon,image,pixels,depth,rx,rz,groundRows,camX,camY,camZ,sn,cs
    let p,mode='ready',frame,last=0,age,distance,foes,health,inv,web,aim,held,side,turn,ground,wall,hit,cast,dash,notice,ttl,impact,tilt,walk
    let local=[],solid=[],hooks=[],crooks=[],sparks=[],buttons=[]
    const palette=[],swatches=new Map()
    function rgb(col){
        const n=parseInt(col.slice(1),16)
        return (0xff000000|(n&255)<<16|(n&65280)|n>>16)>>>0
    }
    function paint(col){
        if(swatches.has(col))return swatches.get(col)
        const id=palette.length,n=rgb(col)
        for(let i=0;i<32;i++){
            const a=i/36
            palette.push(0xff000000|round((n&255)*(1-a)+193*a)|round((n>>8&255)*(1-a)+100*a)<<8|round((n>>16&255)*(1-a)+143*a)<<16)
        }
        swatches.set(col,id)
        return id
    }
    const walls=[
        ['#73394c','#46263e','#311c36','#fb9860','#ffc477','#d7655d'],
        ['#266181','#173351','#13213f','#60efe1','#b1fff4','#4b95b1'],
        ['#705476','#453556','#201932','#ffa651','#ffe298','#ad7887'],
        ['#383f74','#24294c','#191c3b','#db83cb','#a8cafa','#6872ab'],
        ['#934647','#5b2e40','#301833','#ff8a4b','#ffd787','#bd6759'],
        ['#493255','#2d2141','#14132c','#fa5492','#94ebfc','#885778']
    ].map(row=>row.map(paint))
    const textures=headless?[]:walls.map((pal,style)=>[0,1].map(side=>{
        const map=new Uint16Array(128*128)
        for(let j=0;j<128;j++)for(let i=0;i<128;i++){
            const u=i%16,v=j%16,n=noise(floor(i/16)*79+floor(j/16)+style*31)
            let color=pal[side]
            const glow=n>.74?pal[4]:n>.57?pal[3]:pal[2]
            if(style%3===0){
                if(u>3&&u<13&&v>2&&v<14)color=v===8||u===8?pal[1]:glow
                if(v===14&&u>1&&u<15)color=pal[5]
                if(j%64<2)color=pal[2]
            }else if(style%3===1){
                if(v<2||u===0)color=pal[2]
                else if(v<13)color=n>.87?glow:(i+j*.48)%85<19?pal[5]:pal[side]
                if(j%64===0)color=pal[5]
            }else{
                if(u>4&&u<13)color=v<3||u===8?pal[2]:glow
                if(u===2||u===14)color=pal[5]
                if(j%64<3)color=pal[1]
            }
            map[j*128+i]=color
        }
        return map
    }))
    const roofColor=paint('#4a3756'),rim=paint('#ffac7c'),stripe=paint('#d3968f'),asphalt=paint('#28223c'),walkway=paint('#78516a'),lane=paint('#eea647')
    const road=headless?null:new Uint16Array(352*352)
    if(!headless)for(let z=0;z<352;z++)for(let x=0;x<352;x++){
        const u=min(x,352-x)/4,v=min(z,352-z)/4,a=min(u,v),b=max(u,v)
        let col=asphalt
        if(a>10)col=a<10.5?stripe:walkway
        else if(a>9.4)col=paint('#15152c')
        else if(b>14){
            if(a<.45)col=lane
            if(abs(a-5)<.26&&b%7<3)col=stripe
        }else if(b>=11&&a%2<1.2)col=stripe
        road[z*352+x]=col
    }
    function resize(){
        const w=canvas.clientWidth,h=canvas.clientHeight
        if(!w||!h)return
        const ratio=min(630/w, max(304/h,312/w))
        W=canvas.width=round(w*ratio);H=canvas.height=round(h*ratio)
        mid=W/2;F=min(H*.79,W*.84)
        image=ctx.createImageData(W,H)
        pixels=new Uint32Array(image.data.buffer)
        depth=new Float32Array(W*H)
        rx=new Float32Array(W);rz=new Float32Array(W);groundRows=new Float32Array(H)
        ctx.imageSmoothingEnabled=false
        drawnMode=null
    }
    const observer=headless?null:new ResizeObserver(resize)
    if(canvas){observer.observe(canvas);resize()}
    function prism(x,y,z,w,h,d,col,style=-1){
        return {x,z,l:x-w/2,r:x+w/2,b:z-d/2,f:z+d/2,y,top:y+h,col:headless?0:paint(col),style}
    }
    function block(i,j){
        const id=i+','+j
        if(blocks.has(id))return blocks.get(id)
        const seed=i*373+j*8191,n=k=>noise(seed+k)
        const x=(i+.5)*pitch,z=(j+.5)*pitch
        const shapes=[],surfaces=[],points=[],bars=[],enemies=[]
        const add=(...args)=>{const o=prism(...args);shapes.push(o);return o}
        const bar=(a,b,col,s=.4)=>bars.push({a,b,col,s})
        const anchor=(x,y,z)=>points.push({x,y,z})
        const tower=(y,w,d,h,style)=>{
            const o=add(x,y,z,w,h,d,'#604465',style)
            surfaces.push(o)
            for(const a of [o.l,o.r])for(const b of [o.b,o.f]){
                anchor(a,o.top,b)
                if(h>49)anchor(a,o.top-31,b)
            }
            for(const a of [o.l,o.r])anchor(a,o.top,z)
            for(const b of [o.b,o.f])anchor(x,o.top,b)
            return o
        }
        function crane(cx,cy,cz,type,dir){
            const col=type===1?'#ff6144':type===2?'#b6f4eb':'#ffc24b'
            const Y=cy+30+type*6
            add(cx-1,cy,cz,.6,Y-cy,2,col)
            add(cx+1,cy,cz,.6,Y-cy,2,col)
            for(let a=cy;a<Y;a+=4)bar([cx-1,a,cz],[cx+1,a+4,cz],col,.34)
            add(cx,Y-1,cz,5,4,4,col)
            add(cx,Y,cz-2,4,2,.4,'#263451')
            const point=t=>[cx+dir*t*(type===2?.32:1),Y+t*(type===1?.68:.04),cz+t*(type===2?1:.27)]
            for(let k=-12;k<40;k+=4){
                const a=point(k),b=point(k+4)
                bar(a,b,col,.8)
                bar([a[0],a[1]+2,a[2]],[b[0],b[1]+2,b[2]],col,.48)
                bar(a,[b[0],b[1]+2,b[2]],col,.3)
            }
            const back=point(-10),tip=point(40),apex=[cx,Y+12,cz]
            add(back[0],back[1]-3,back[2],6,4,5,'#433046')
            bar([cx,Y,cz],apex,col,.8);bar(back,apex,'#311f39',.3);bar(apex,tip,'#311f39',.3)
            const hook=point(30)
            bar(hook,[hook[0],hook[1]-15,hook[2]],ink,.22)
            add(hook[0],hook[1]-16,hook[2],2,2,2,col)
            for(let k=4;k<40;k+=4)anchor(...point(k))
            anchor(...tip);anchor(...apex)
        }
        const style=mod(i*3+j+floor(n(2)*5),6),w=48+floor(n(4)*11),d=48+floor(n(5)*11)
        const site=i===-1&&j===0||n(8)<.155&&(i!==0||j!==0)&&j!==-1
        let y=i===0&&j===0?41:j===-1&&abs(i)<2?32:site?36+floor(32*n(9)):floor(26+n(12)*81)
        if(site){
            tower(0,w,d,y,4)
            for(let k=0;k<4;k++){
                add(x,y+k*5,z,w,.65,d,'#816478')
                for(const m of [-1,0,1])for(const a of [-1,1])add(x+m*(w/2-1),y+k*5,z+a*(d/2-1),.85,5,.85,'#793b42')
            }
            for(const a of [-1,1]){
                const sx=x+a*(w/2-1)
                for(let k=0;k<5;k++){
                    const sz=z-d/2+1+k*d/5
                    bar([sx,y,sz],[sx,y+20,sz],yellow,.5)
                    bar([sx,y,sz],[sx,y+15,sz+d/5],red,.36)
                }
            }
            y+=20
            add(x,y-.6,z,w,.6,d,'#916561')
            surfaces.push({...surfaces[0],y:y-20,top:y})
            for(const a of [x-w/2,x+w/2])for(const b of [z-d/2,z+d/2])anchor(a,y,b)
            crane(x+(i<0?1:-1)*(w/2-6),y,z-9,i===-1&&j===0?0:floor(n(17)*3),i<0?1:-1)
        }else{
            tower(0,w,d,y,style)
            const landmark=mod(i*3+j,9)
            if(landmark===4||landmark===6||landmark===8){
                const count=landmark===6?6:4
                for(let k=0;k<count;k++){
                    const span=1-(k+1)*.78/count,dy=landmark===4?13:landmark===8?5:7
                    tower(y,w*span,d*span,dy,landmark===6?1:landmark===8?5:2)
                    y+=dy
                }
                add(x,y,z,3,9,3,'#ffd496');add(x,y+9,z,1,21,1,'#e0acb7')
                anchor(x,y+30,z)
            }else{
                for(let k=0;k<3;k++){
                    const u=x-12+k*6
                    add(u,y,z+10,5,3,7,'#685576')
                    add(u,y+3,z+10,3,.4,4,'#30273e')
                }
                if(style%2===0){
                    for(const a of [-1,1])add(x+12+3*a,y,z-12,.7,5,1,ink)
                    add(x+12,y+5,z-12,8,8,8,'#8a4645')
                    add(x+12,y+13,z-12,9,1,9,ink)
                    add(x+12,y+14,z-12,6,2,6,ink)
                }
            }
        }
        if(n(44)>.42||i===0&&j===0){
            const deck=site?surfaces.at(-1):surfaces[0]
            enemies.push({x:x-w*.4,z:z-d*.4,y:deck.top,id,stun:0,hp:2})
        }
        if(n(42)>.58||i===0&&j===1)enemies.push({x:x-pitch/2+12,z,y:0,id:id+'s',stun:0,hp:2})
        enemies.forEach((e,k)=>e.ranged=n(74+k)<.55||i===0&&j===1)
        const out={x,z,id,shapes,surfaces,points,bars,enemies}
        blocks.set(id,out)
        return out
    }
    let cell=''
    function refresh(){
        const i=floor(p.x/pitch),j=floor(p.z/pitch)
        if(cell===i+','+j)return
        cell=i+','+j
        local=[];solid=[];hooks=[];crooks=[]
        const radius=headless?2:5
        for(let u=i-radius;u<=i+radius;u++)for(let v=j-radius;v<=j+radius;v++){
            const b=block(u,v)
            local.push(b)
            if(abs(i-u)<=2&&abs(j-v)<=2){
                solid.push(...b.surfaces);hooks.push(...b.points);crooks.push(...b.enemies)
            }
        }
        for(const [id,b] of blocks)if(abs(b.x-p.x)>pitch*7||abs(b.z-p.z)>pitch*7){
            blocks.delete(id);defeated.delete(id);defeated.delete(id+'s')
        }
    }
    function view(x,y,z){
        const dx=x-camX,dz=z-camZ,d=dx*sn+dz*cs
        return {x:mid+F*(dx*cs-dz*sn)/d,y:horizon+F*(camY-y)/d,d}
    }
    function box3(o){
        const a=o.x-camX,b=o.z-camZ,u=a*cs-b*sn,d=a*sn+b*cs
        const r=(o.r-o.l+o.f-o.b)*.51
        if(d+r<.4||d>427||abs(u)-r>(d+r)*mid/F)return
        const left=max(0,floor(mid+F*(u-r)/max(.1,u<r?d-r:d+r)))
        const right=min(W,Math.ceil(mid+F*(u+r)/max(.1,u+r>0?d-r:d+r)))
        const top=camY-o.top,lower=camY-o.y
        const lx=o.l-camX,hx=o.r-camX,lz=o.b-camZ,hz=o.f-camZ
        for(let col=left;col<right;col++){
            const dx=rx[col],dz=rz[col]
            const ax=(dx>0?lx:hx)/dx,az=(dz>0?lz:hz)/dz
            const near=max(.3,ax,az),far=min((dx>0?hx:lx)/dx,(dz>0?hz:lz)/dz)
            if(near>=far)continue
            const side=ax>az?1:0,shade=min(31,floor(near*.082))
            const start=max(0,Math.ceil(horizon+F*top/(top>0?far:near)))
            const wallStart=max(0,Math.ceil(horizon+F*top/near))
            const end=min(H,Math.ceil(horizon+F*lower/near))
            const surfaceEnd=min(wallStart,H)
            for(let row=start;row<surfaceEnd;row++){
                const t=top*groundRows[row],index=row*W+col
                if(t>=depth[index])continue
                const s=dx*t,l=dz*t
                let color=o.col
                if(o.style>=0){
                    const edge=min(hx-s,s-lx,hz-l,l-lz)
                    color=edge<.66?rim:edge<1.6?walls[o.style][1]:roofColor
                    if(edge>2&&(mod(s-lx,8)<.18||mod(l-lz,8)<.18))color=walls[o.style][1]
                }
                depth[index]=t;pixels[index]=palette[color+shade]
            }
            if(wallStart>=end)continue
            const tile=o.style<0?null:textures[o.style][side]
            const tx=floor((side?dz*near-lz:dx*near-lx)*4)&127
            const step=near/F
            for(let row=wallStart;row<end;row++){
                const index=row*W+col
                if(near>=depth[index])continue
                const v=(row-horizon)*step-top
                const color=tile?(v<.56?rim:tile[(floor(v*4)&127)*128+tx]):o.col
                depth[index]=near;pixels[index]=palette[color+shade]
            }
        }
    }
    function beam(a,b,color,width){
        if(a.d<.3||b.d<.3)return
        const n=min(W*2,max(1,Math.ceil(max(abs(b.x-a.x),abs(b.y-a.y)))))
        const col=rgb(color)
        for(let j=0;j<=n;j++){
            const t=j/n,d=1/((1-t)/a.d+t/b.d)
            const x=round(a.x+(b.x-a.x)*t),y=round(a.y+(b.y-a.y)*t)
            const r=min(6,floor(F*width/d*.5))
            if(x<0||x>=W||y<0||y>=H)continue
            for(let v=max(y-r,0);v<=min(H-1,y+r);v++)for(let u=max(x-r,0);u<=min(W-1,x+r);u++){
                const k=v*W+u
                if(d<depth[k]+.2){depth[k]=d;pixels[k]=col}
            }
        }
    }
    const sunset=['#351e54','#4b2964','#653572','#814074','#a14779','#be5075','#d45b70','#f57265','#ff8b68','#ffac74','#ffc580','#ffda96'].map(rgb)
    function recoverCamera(){
        return min(1,(move.duration-hit)*7,hit*5)
    }
    function world(){
        sn=sin(p.yaw);cs=cos(p.yaw)
        const back=12
        const offset=move?move.sign*recoverCamera()*3.6:0
        camX=p.x-back*sn+offset*cs;camZ=p.z-back*cs-offset*sn;camY=p.y+4.8
        horizon=round(H*.61-3.35*F/back+tilt)
        depth.fill(1e6)
        for(let x=0;x<W;x++){
            const k=(x-mid)/F
            rx[x]=(sn+k*cs)||1e-8;rz[x]=(cs-k*sn)||1e-8
        }
        const sunX=round(mid+F*Math.tan(.28-p.yaw)),sunY=horizon-51
        for(let y=0;y<H;y++){
            groundRows[y]=F/(y-horizon||.0001)
            const t=groundRows[y]*camY
            if(t<=0||t>427){
                pixels.fill(sunset[clamp(floor(y/horizon*12),0,11)],y*W,(y+1)*W)
                if(abs(y-sunY)<30&&cos(.28-p.yaw)>0&&(y<sunY+6||y%5)){
                    const r=floor(sqrt(900-(y-sunY)**2))
                    pixels.fill(0xffb4efff,y*W+clamp(sunX-r,0,W),y*W+clamp(sunX+r,0,W))
                }
            }else{
                const shade=min(31,floor(t*.082))
                for(let x=0;x<W;x++){
                    const i=y*W+x
                    depth[i]=t
                    pixels[i]=palette[road[mod(floor((camZ+rz[x]*t)*4),352)*352+mod(floor((camX+rx[x]*t)*4),352)]+shade]
                }
            }
        }
        for(const b of local){
            const a=b.x-camX,v=b.z-camZ,d=a*sn+v*cs
            if(d< -63||d>430||abs(a*cs-v*sn)>mid/F*(d+72)+72)continue
            const close=d<178
            for(const o of b.shapes){
                if(!close&&o.style===-1&&o.top-o.y<9)continue
                if(d<76&&occludes(o,camX,camY,camZ,p.x,p.y+1.4,p.z))continue
                box3(o)
            }
            if(close)for(const s of b.bars)beam(view(...s.a),view(...s.b),s.col,s.s)
            if(close){
                const dir=mod(round(b.x/pitch),2)?1:-1
                const carZ=b.z+mod(age*dir*14+17*b.x,pitch)-44,carX=b.x-44+dir*4
                box3(prism(carX,.08,carZ,2.2,1.1,4.9,'#ffa820'))
                box3(prism(carX,1.18,carZ,1.9,.75,2.6,'#382442'))
                box3(prism(carX,1.93,carZ,1.8,.12,2.3,'#ffcf56'))
            }
        }
        ctx.putImageData(image,0,0)
    }
    function occludes(o,x,y,z,X,Y,Z){
        const a=X-x||1e-7,b=Y-y||1e-7,d=Z-z||1e-7
        const t0=max(.005,((a>0?o.l:o.r)-x)/a,((b>0?o.y:o.top)-y)/b,((d>0?o.b:o.f)-z)/d)
        const t1=min(.995,((a>0?o.r:o.l)-x)/a,((b>0?o.top:o.y)-y)/b,((d>0?o.f:o.b)-z)/d)
        return t0<t1
    }
    function clearPath(a){
        return !solid.some(o=>occludes(o,p.x,p.y+2,p.z,a.x,a.y,a.z))
    }
    function choose(){
        const s=sin(p.yaw),c=cos(p.yaw)
        let best=Infinity,point=null
        const steer=clamp(Number(keys.has('d'))-Number(keys.has('a'))+turn,-1,1)
        for(const a of hooks){
            const dx=a.x-p.x,dz=a.z-p.z,dy=a.y-p.y-2
            const along=dx*s+dz*c,lateral=dx*c-dz*s
            if(dy<9||dy>135||along<10||along>119||abs(lateral)>along*1.1+8)continue
            const value=abs(along-46)*.76+abs(lateral-(steer?steer*24:side*3))*1.32+abs(dy-32)*.42
            if(value<best&&clearPath(a)){best=value;point=a}
        }
        return point
    }
    const gravity=16
    const ease=t=>t*t*(3-2*t)
    const follow=(a,b,rate,dt)=>a+(b-a)*(1-Math.exp(-rate*dt))
    let nextDash,lean,land,launch,runWeight,grip,air,wallTime,wallNormal,stagger,move,handed,accumulator=0
    function reset(){
        pulses=[];danger=null;bonus=nextCast=0
        accumulator=0
        keys.clear();events="";analog=0;tick=0;inputs=[]
        p={x:1,y:66,z:-32,vx:0,vy:1,vz:25,yaw:0}
        nextDash=age=distance=foes=inv=hit=turn=ttl=impact=tilt=walk=0
        lean=land=launch=runWeight=grip=wallTime=stagger=air=0
        web=dash=cast=move=wallNormal=null
        ground=wall=held=false;side=-1;handed=1;health=3
        cell='';sparks=[];blocks.clear();defeated.clear();if(!headless){refresh();aim=choose()}
    }
    function say(s,t=.95){notice=s;ttl=t}
    function attach(){
        if(held)return
        held=true
        aim=choose()
        if(!aim||dash){
            aim=null
            say(dash?'FINISH ATTACK FIRST':'NO ANCHOR  /  RETRY')
            return
        }
        const dx=aim.x-p.x,dy=aim.y-p.y-2,dz=aim.z-p.z
        const len=hypot(dx,dy,dz)
        const hand=dx*cos(p.yaw)-dz*sin(p.yaw)>0?1:-1
        web={...aim,len,hand,taut:false,duration:0,catching:true,clearance:max(5,aim.y-9)}
        side=-hand
        launch=0
        if(ground||wall){
            p.vy=max(p.vy,12)
            p.vx+=dx*6/len;p.vy+=dy*6/len;p.vz+=dz*6/len
        }
        ground=wall=false
    }
    function airDash(){
        if(dash||age<nextDash||stagger>.18)return
        nextDash=age+.85
        const speed=min(70,max(42,hypot(p.vx,p.vz)+22))
        p.vx=sin(p.yaw)*speed;p.vz=cos(p.yaw)*speed
        p.vy=max(0,p.vy)
        launch=.48
        if(web)constrain(0)
    }
    function release(){
        held=false
        if(!web)return
        launch=ground?0:.55
        web=null
    }
    // A slack line can shorten on the initial catch. Once loaded it only pulls.
    function constrain(dt){
        const dx=p.x-web.x,dy=p.y+2-web.y,dz=p.z-web.z
        const len=max(.001,hypot(dx,dy,dz))
        if(dt){
            web.duration+=dt
            if(web.catching)web.len=min(len,web.len)
            if(web.len>web.clearance&&p.y<24){
                web.len=max(web.clearance,web.len-dt*min(14,(24-p.y)*.8))
            }
        }
        const radial=(p.vx*dx+p.vy*dy+p.vz*dz)/len
        web.taut=len>=web.len-.025&&radial>=-.05
        if(len<web.len)return
        if(radial>0){
            web.catching=false
            p.vx-=dx*radial/len;p.vy-=dy*radial/len;p.vz-=dz*radial/len
        }
        const correction=(len-web.len)/len
        p.x-=dx*correction;p.y-=dy*correction;p.z-=dz*correction
    }
    function closest(radius){
        let found=null,range=radius
        for(const e of crooks){
            if(defeated.has(e.id))continue
            const dx=e.x-p.x,dz=e.z-p.z,d=hypot(dx,dz,e.y-p.y)
            if(d>=range||(d>8&&dx*sin(p.yaw)+dz*cos(p.yaw)<d*.12))continue
            if(!clearPath({x:e.x,y:e.y+2,z:e.z}))continue
            found=e;range=d
        }
        return found
    }
    function strike(e,type){
        const webbed=e.stun>age
        e.recoil=age+.25
        if(type==='c'){
            e.stun=age+4
            say('WEB STUN',.7)
        }else{
            e.hp-=webbed||type==='x'?2:1
            e.stun=age+.78
            if(e.hp<=0){
                defeated.add(e.id);foes++
                if(e.ranged)bonus+=50
                say(e.ranged?'K.O.  +150':'K.O.  +100')
                e.down=age+.42
                p.vy=max(p.vy,type==='x'?8:3)
            }else say('HIT',.4)
        }
        impact=type==='c'?0:.24
        for(let i=0;i<18;i++)sparks.push({x:e.x,y:e.y+1,z:e.z,vx:sin(i*2.4)*9,vz:cos(i*2.4)*9,vy:i%8*2,life:.4,col:type==='c'?mint:yellow})
    }
    function fight(type){
        if(dash||hit>0||stagger>.18)return
        const e=closest(type==='z'?16:type==='c'?76:52)
        const sign=e?(e.x-p.x)*cos(p.yaw)-(e.z-p.z)*sin(p.yaw)>0?1:-1:-handed
        handed=sign
        cast=null
        if(type==='c'){
            hit=.46
            move={type,sign,duration:hit,contact:.14}
            if(e)cast=e
            else say('NO TARGET',.4)
            return
        }
        const d=e?hypot(e.x-p.x,e.z-p.z,e.y-p.y):0
        const duration=type==='x'?.28+d/104:.16+d/82
        hit=duration+(type==='x'?.29:.19)
        move={type,sign,duration:hit,contact:duration}
        if(!e){say('MOVE CLOSER',.43);return}
        const reach=hypot(e.x-p.x,e.z-p.z)||1
        const stop=min(1.45,reach*.7)
        const end={x:e.x+(p.x-e.x)*stop/reach,z:e.z+(p.z-e.z)*stop/reach,y:e.y}
        if(web&&hypot(end.x-web.x,end.y+2-web.y,end.z-web.z)>web.len+.1){
            say('RELEASE TO ATTACK',.65)
            return
        }
        dash={e,type,x:p.x,y:p.y,z:p.z,t:0,duration,end}
    }
    function collisions(old,dt){
        const wasGrounded=ground,wasWall=wall
        ground=wall=false
        function stand(y){
            if(!wasGrounded)land=clamp(-p.vy/38,.12,1)
            p.y=y;ground=true;p.vy=max(0,p.vy)
        }
        if(p.y<=0)stand(0)
        for(const o of solid){
            const r=.72
            if(p.x<o.l-r||p.x>o.r+r||p.z<o.b-r||p.z>o.f+r||p.y>o.top||p.y+2<o.y)continue
            if(old.y>=o.top-.05&&p.vy<=0){stand(o.top);continue}
            const gaps=[abs(p.x-o.l+r),abs(p.x-o.r-r),abs(p.z-o.b+r),abs(p.z-o.f-r)]
            const k=gaps.indexOf(min(...gaps)),normal=k%2?1:-1
            const toward=max(0,-normal*(k<2?p.vx:p.vz))
            wallNormal={x:k<2?normal:0,z:k>=2?normal:0}
            if(k<2){p.x=k?o.r+r:o.l-r;p.vx+=normal*toward}
            else{p.z=k===3?o.f+r:o.b-r;p.vz+=normal*toward}
            wall=true
            if(!wasWall&&!keys.has('s')&&toward>4)p.vy=max(p.vy,min(25,toward*.73))
        }
        if(ground)wallTime=0
        else if(wall)wallTime+=dt
        else if(!wasWall)wallTime=max(0,wallTime-dt*3)
    }
    function motion(dt){
        const steering=clamp(Number(keys.has('d'))-Number(keys.has('a'))+turn,-1,1)
        const gas=keys.has('w'),brake=keys.has('s')
        const horizontal=hypot(p.vx,p.vz)
        p.yaw+=steering*dt*(ground?2.55:2.03)
        const sx=sin(p.yaw),sz=cos(p.yaw)
        if(ground){
            const desired=brake?-6:gas?14:0
            p.vx=follow(p.vx,desired*sx,gas||brake?8:5,dt)
            p.vz=follow(p.vz,desired*sz,gas||brake?8:5,dt)
        }else{
            const delta=Math.atan2(sx*p.vz-sz*p.vx,sx*p.vx+sz*p.vz)
            const angle=clamp(delta,-dt*1.82,dt*1.82)*(steering||gas?1:0)
            const vx=p.vx*cos(angle)+p.vz*sin(angle)
            const vz=p.vz*cos(angle)-p.vx*sin(angle)
            const drag=Math.exp(-dt*(brake?1.45:.018))
            const force=gas?max(0,1-horizontal/46)*(web?15:7):0
            p.vx=vx*drag+sx*force*dt
            p.vz=vz*drag+sz*force*dt
            if(web&&web.duration<.18){
                const dx=web.x-p.x,dy=web.y-p.y-2,dz=web.z-p.z
                const len=max(.001,hypot(dx,dy,dz))
                const closing=(p.vx*dx+p.vy*dy+p.vz*dz)/len
                const pull=84*(1-web.duration/.18)*clamp((54-closing)/12,0,1)*dt/len
                p.vx+=dx*pull;p.vy+=dy*pull;p.vz+=dz*pull
            }
            if(horizontal>48&&nextDash-age<.65){
                const scale=follow(horizontal,48,3.5,dt)/horizontal
                p.vx*=scale;p.vz*=scale
            }
            if(wall&&gas&&wallTime<1.4)p.vy=follow(p.vy,12,6,dt)
        }
        const old={x:p.x,y:p.y,z:p.z}
        p.vy=max(-54,p.vy-gravity*dt)
        p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt
        if(web)constrain(dt)
        collisions(old,dt)
        if(web&&(ground||wall)){
            constrain(0)
            collisions(old,0)
        }
        distance+=hypot(p.x-old.x,p.z-old.z)
        walk+=dt*min(19,hypot(p.vx,p.vz,wall?p.vy:0))*1.24
    }
    let pulses=[],bonus=0,nextCast=0,danger=null
    function damage(){
        if(inv||dash||mode!=='run')return
        inv=1.5;stagger=.32;health--;p.vy=6;say('HIT  -1')
        p.vx-=sin(p.yaw)*7;p.vz-=cos(p.yaw)*7
        if(!health){mode='over';best=max(best,points());release();keys.clear()}
    }
    function popPulse(o){
        for(let j=0;j<9;j++)sparks.push({x:o.x,y:o.y,z:o.z,vx:sin(j*2.4)*7,vy:3+j*.6,vz:cos(j*2.4)*7,life:.25,col:j%2?'#c891ff':white})
    }
    function ranged(dt){
        if(age<15)return
        const tier=age<45?0:age<90?1:age<180?2:3
        const warning=[1.5,1.2,1,.8][tier],period=[5,4,3,2.5][tier]
        let candidate=null,closest=Infinity
        for(const e of crooks){
            if(!e.ranged||defeated.has(e.id)||e.stun>age)continue
            const d=hypot(e.x-p.x,e.y-p.y,e.z-p.z)
            if(d<6||d>76||d>=closest)continue
            if(clearPath({x:e.x,y:e.y+1.6,z:e.z})){candidate=e;closest=d}
        }
        if(danger){
            const e=danger.e
            if(e.stun>age||defeated.has(e.id)||inv||!crooks.includes(e)||hypot(e.x-p.x,e.y-p.y,e.z-p.z)<5||!clearPath({x:e.x,y:e.y+1.6,z:e.z})){
                danger=null
                nextCast=age+.4
            }else if(age>=danger.at){
                const dx=p.x-e.x,dy=p.y-e.y-.4,dz=p.z-e.z
                const scale=(27+tier*4)/hypot(dx,dy,dz)
                pulses.push({x:e.x,y:e.y+1.6,z:e.z,vx:dx*scale,vy:dy*scale,vz:dz*scale,life:3})
                danger=null
                nextCast=age+period-warning
            }
        }else if(!inv&&candidate&&age>=nextCast&&pulses.length<(tier<2?1:2)){
            danger={e:candidate,at:age+warning,warning}
        }
        for(const o of pulses){
            const x=o.x+o.vx*dt,y=o.y+o.vy*dt,z=o.z+o.vz*dt
            o.life-=dt
            const blocked=solid.some(s=>occludes(s,o.x,o.y,o.z,x,y,z)||x>s.l&&x<s.r&&z>s.b&&z<s.f&&y>s.y&&y<s.top)
            o.x=x;o.y=y;o.z=z
            if(blocked||hypot(x-p.x,y-clamp(y,p.y+.25,p.y+2),z-p.z)<1.08){
                if(!blocked)damage()
                popPulse(o);o.life=0
            }
        }
        pulses=pulses.filter(o=>o.life>0)
    }
    function drawPulses(){
        for(const o of pulses)for(let j=7;j>=0;j--){
            const q=view(o.x-o.vx*.016*j,o.y-o.vy*.016*j,o.z-o.vz*.016*j)
            if(!visible(q))continue
            const r=max(1,round(clamp(F/q.d*.46,2,8)*(1-j/9)))
            rect(q.x-r,q.y-r,r*2,r*2,j>3?'#9846ef':'#ff5fc5')
            if(!j)rect(q.x-r/2,q.y-r/2,r,r,white)
        }
        if(mode!=='run')return
        if(inv>1.28){
            rect(0,23,W,3,red);rect(0,H-29,W,3,red)
            rect(0,23,3,H-49,red);rect(W-3,23,3,H-49,red)
        }
        const threat=danger?.e||pulses[0]
        if(!threat)return
        const dx=threat.x-p.x,dz=threat.z-p.z
        const angle=Math.atan2(dx*cs-dz*sn,dx*sn+dz*cs)
        const x=mid+sin(angle)*43,y=H*.52-cos(angle)*39
        const col=danger?yellow:'#ff5fc5'
        for(let j=0;j<6;j++)stroke(x-sin(angle)*j-j*cos(angle),y+cos(angle)*j-j*sin(angle),x-sin(angle)*j+j*cos(angle),y+cos(angle)*j+j*sin(angle),1,col)
        rect(mid-44,28,88,16,ink)
        text(danger?'PULSE LOCK':'DODGE',mid,31,col,1,.5)
        rect(mid-42,40,danger?84*clamp(1-(danger.at-age)/danger.warning,0,1):84,2,col)
    }
    function step(dt){
        age+=dt
        inv=max(0,inv-dt);impact=max(0,impact-dt);ttl=max(0,ttl-dt)
        launch=max(0,launch-dt);land=max(0,land-dt*3.6);stagger=max(0,stagger-dt)
        hit=max(0,hit-dt)
        if(!hit){move=null;cast=null}
        if(cast&&move.duration-hit>=move.contact&&!move.fired){
            move.fired=true
            if(clearPath({x:cast.x,y:cast.y+1.4,z:cast.z}))strike(cast,'c')
        }
        if(dash){
            dash.t+=dt
            const a=dash,e=a.e,t=min(1,a.t/a.duration)
            const u=t<.18?t*t*.8:.02592+.97408*(1-clamp((1-t)/.82,0,1)**1.28)
            const old={x:p.x,y:p.y,z:p.z}
            p.x=a.x+(a.end.x-a.x)*u;p.z=a.z+(a.end.z-a.z)*u
            p.y=a.y+(a.end.y-a.y)*u+sin(u*Math.PI)*(a.type==='x'?3.3:.8)
            ground=wall=false
            if(web)constrain(dt)
            collisions(old,dt)
            if(t>=1){
                p.vx*=.23;p.vz*=.23;p.vy=0
                if(hypot(p.x-e.x,p.y-e.y,p.z-e.z)<3)strike(e,a.type)
                dash=null
            }
        }else motion(dt)
        refresh()
        for(const e of crooks){
            if(defeated.has(e.id)||e.stun>age||inv||dash){e.windup=0;continue}
            if(hypot(e.x-p.x,e.z-p.z,e.y-p.y)<4){
                e.windup=(e.windup||0)+dt
                if(e.windup<.31)continue
                damage()
            }else e.windup=0
        }
        if(mode==='run')ranged(dt)
        for(const s of sparks){
            s.x+=s.vx*dt;s.z+=s.vz*dt;s.y+=s.vy*dt
            s.vy-=29*dt;s.life-=dt
        }
        sparks=sparks.filter(s=>s.life>0)
        const steer=Number(keys.has('d'))-Number(keys.has('a'))+turn
        const across=p.vx*cos(p.yaw)-p.vz*sin(p.yaw)
        lean=follow(lean,clamp(steer*.48+across*.026,-1,1),9,dt)
        runWeight=follow(runWeight,ground||wall?1:0,17,dt)
        grip=follow(grip,web?1:0,21,dt)
        air=follow(air,clamp(p.vy/23,-1,1),8,dt)
        tilt=follow(tilt,clamp(p.vy*.65,-22,16),3,dt)
    }
    function points(){return floor(distance)+foes*100+bonus}
    function rect(x,y,w,h,col){
        ctx.fillStyle=col;ctx.fillRect(round(x),round(y),round(w),round(h))
    }
    function stroke(x,y,X,Y,size,col){
        const dx=X-x,dy=Y-y,n=clamp(Math.ceil(max(abs(dx),abs(dy))),1,900)
        ctx.fillStyle=col
        for(let i=0;i<=n;i++)ctx.fillRect(round(x+dx*i/n-size/2),round(y+dy*i/n-size/2),size,size)
    }
    function text(s,x,y,col=white,k=1,align=0){
        x-=floor((s.length*6-1)*k*align)
        ctx.fillStyle=col
        for(let i=0;i<s.length;i++)for(const [u,v] of arcadeLetters[s[i]]||[])ctx.fillRect(round(x)+(i*6+u)*k,round(y)+v*k,k,k)
    }
    function sprite(rows,x,y,pal){
        rows.forEach((line,j)=>{
            for(let i=0;i<line.length;i++)if(pal[line[i]])rect(x+i,y+j,1,1,pal[line[i]])
        })
    }
    const hood=['....rrrrrr...','..rrrroorrr..','.rrrroooorrr.','.roooooooorrk','roooooooooork','roorooooorrkk','roorooooorkwk','roooooooorkwk','rdoooooorrkkk','.ddooooorrkk.','.ddrrrrrrkk..','..dddddddd...']
    const mask=['....rrrrrr...','..rrrrrrrrr..','.rrkkkkkkkrr.','.rkkkkkkkkkr.','rrkwkkkkkwkrr','rrkwwkkkwwkrr','rokwwwwwwwkor','rokkwwkwwkkor','rokkkkkkkkkor','.odkkkkkkkdo.','.oddrkkkkddo.','..dddddddd...']
    const coat=['..aaakkkkkaaa..','.attakkrkkatta.','attakrkrkrkatta','tttakrrrrrkattt','tttakkrrrkkattt','tttakrrrrrkattt','dttakkrkrkkattd','ddtakkrrrkkatdd','..takkkrkkkat..','..takkkkkkkat..','..dakkkkkkkad..','..ddkkbbbbbdd..','...kkkkkkkkk...']
    const suit={r:'#ff2748',o:'#c00e34',d:'#072b3b',a:'#21b6ae',t:'#097179',k:'#0e1029',b:'#282550',w:white}
    function hero(){
        const a=view(p.x,p.y,p.z),s=clamp(round(F/225),1,2)
        const cx=round(a.x),stride=sin(walk),speed=hypot(p.vx,p.vz)
        const energy=clamp(speed/11,0,1),running=runWeight*energy
        const tuck=land*6+running*abs(stride)*2
        const cy=round(a.y-(21-tuck)*s)
        const elapsed=move?move.duration-hit:0
        const progress=move?clamp(elapsed/move.contact,0,1):0
        const recover=move?ease(clamp(hit/(move.duration-move.contact),0,1)):0
        const wind=sin(min(1,progress*1.9)*Math.PI)*recover
        const extend=ease(clamp((progress-.36)/.64,0,1))*recover
        const kick=move?.type==='x'?extend:0,punch=move?.type==='z'?extend:0
        const sling=move?.type==='c'?extend:0
        const sign=move?.sign||1
        const side=web?.hand||1
        const hand=web?view(web.x,web.y,web.z):null
        const ahead=web?(web.x-p.x)*sn+(web.z-p.z)*cs:0
        const lateral=web?(web.x-p.x)*cs-(web.z-p.z)*sn:0
        const vertical=web?web.y-p.y-2:0
        const angle=web?Math.atan2(lateral,max(5,vertical)):0
        const reach=web?clamp(1-ahead/web.len,0,1):0
        const fly=(1-runWeight)*(1-grip)
        const spread=sin(launch/.55*Math.PI)
        const facing=p.vx*sn+p.vz*cs
        const bank=grip*side*(.26-.57*reach)+fly*air*.24
        const leanAngle=clamp(bank+lean*.47+angle*.64+sign*(punch*.45-kick*.68-wind*.25)-stagger*.98,-1.18,1.18)
        const co=cos(leanAngle),si=sin(leanAngle)
        const point=(x,y)=>[round(x*co-y*si),round(x*si+y*co)]
        const armSide=web?side:wall?(wallNormal.x*cs-wallNormal.z*sn>0?-1:1):1
        const pose=[]
        for(const d of [-1,1]){
            const phase=stride*d
            const strideLift=max(0,-phase)*10*running
            const lead=d===armSide?1:0
            const bend=grip*(lead?2+reach*10:10-reach*8)+fly*(d<0?3:7)+spread*3
            const attackLeg=d===sign?kick:0
            const knee=point(d*(4+running*phase*2+land*4+bend*.72+attackLeg*5),10-bend*.77-tuck*.5-attackLeg*6)
            const ankle=point(d*(4+2*running*phase+land*3+fly*(6-air*2)+grip*(lead?5:1)+attackLeg*9),19-tuck-strideLift-bend*.97+grip*air*2-attackLeg*17)
            const aimArm=d===sign?punch+sling:0
            const up=lead*(web?grip:wall?.86:0)
            const shoulder=point(d*5,-6)
            const elbow=point(d*(8+fly*3+grip*2+aimArm*3),1+running*phase*5-up*16-aimArm*8+wind*3)
            const palm=point(d*(8+fly*(8+3*spread)+grip*4-running*phase*2+aimArm*11),3+fly*(air*6-5*spread)-running*6+running*phase*7+grip*5-aimArm*15+kick*3)
            if(d!==armSide&&web){
                palm[0]+=round(d*5*air)
                palm[1]+=round(9*air)
            }
            if(up){
                const targetAngle=web?angle:armSide*.28
                palm[0]=round(palm[0]*(1-up)+(armSide*5+sin(targetAngle)*17)*up)
                palm[1]=round(palm[1]*(1-up)+(-7-cos(targetAngle)*21)*up)
                elbow[0]=round((palm[0]+shoulder[0])*.5+3*d)
                elbow[1]=round((palm[1]+shoulder[1])*.5)
            }
            pose.push({d,knee,ankle,shoulder,elbow,palm})
        }
        if(web){
            const wrist=pose[armSide>0?1:0].palm
            const x=cx+s*wrist[0],y=cy+s*wrist[1]
            const scale=F/max(.6,hand.d)
            const X=hand.d>.6?hand.x:mid+lateral*scale,Y=horizon+(camY-web.y)*scale
            const slack=clamp(web.len-hypot(lateral,vertical,ahead),0,26)
            let u=x,v=y
            for(let j=1;j<=12;j++){
                const t=j/12,b=x+(X-x)*t,h=y+(Y-y)*t+4*t*(1-t)*slack
                stroke(u,v,b,h,1,white)
                u=b;v=h
                if(u<0||u>=W||v<0||v>=H)break
            }
            if(hand.d>1){rect(X-3,Y-3,7,7,ink);rect(X-2,Y-2,5,5,mint)}
        }
        if(ground){
            const r=round(11*s)
            rect(cx-r,a.y-1,r*2,3,'#0a09257a')
            rect(cx-r+4,a.y-2,r*2-8,5,'#0a092574')
        }
        ctx.save();ctx.translate(cx,cy);ctx.scale(s,s)
        if(inv&&floor(age*12)%2)ctx.globalAlpha=.56
        function limb(start,end,n,col){
            stroke(...start,...end,n+2,ink);stroke(...start,...end,n,col)
        }
        function arm(q){
            const {d,shoulder,elbow,palm}=q
            limb(shoulder,elbow,5,'#0e9896');limb(elbow,palm,4,'#12626d')
            stroke(shoulder[0]+d,shoulder[1]-2,elbow[0]+d*2,elbow[1]-1,1,mint)
            rect(palm[0]-2,palm[1]-2,5,5,ink)
            rect(palm[0]-1,palm[1]-2,3,2,red)
        }
        for(const q of pose){
            limb(point(q.d*3,3),q.knee,5,'#273053')
            limb(q.knee,q.ankle,3,'#111635')
            const [x,y]=q.ankle
            rect(x-3,y-1,6,4,ink);rect(x-2,y-1,5,3,red)
            rect(x-2,y+2,5,1,white);rect(x+q.d,y,1,1,white)
        }
        const front=move&&hit?sign===1?1:0:armSide===1?0:1
        arm(pose[1-front])
        function cloth(rows,x,y){
            rows.forEach((row,j)=>{
                for(let i=0;i<row.length;i++){
                    const col=suit[row[i]]
                    if(col)rect(...point(x+i,y+j),1,1,col)
                }
            })
        }
        cloth(coat,-7,-8)
        arm(pose[front])
        const head=point(0,-13+round(land*2+wind))
        ctx.save();ctx.translate(...head)
        if(lean<-.08||web&&side<0)ctx.scale(-1,1)
        sprite(facing< -2?mask:hood,-6,-5,suit)
        ctx.restore()
        ctx.restore()
    }
    function visible(q){
        return q.d>1&&q.x>=0&&q.x<W&&q.y>=0&&q.y<H&&q.d<depth[floor(q.y)*W+floor(q.x)]+1
    }
    function actors(){
        const target=closest(76)
        for(const e of crooks){
            if(defeated.has(e.id)&&!(e.down>age))continue
            const fall=e.down>age?1-(e.down-age)/.42:0
            const recoil=max(0,(e.recoil||0)-age)*4
            const a=view(e.x,e.y+1.3+sin(fall*Math.PI)-fall,e.z)
            if(a.d>118||!visible(a))continue
            const k=clamp(F/a.d*.18,.6,5),u=a.x,v=a.y
            ctx.save();ctx.translate(round(u+fall*24),round(v+sin(age*5)*k*.35));ctx.scale(k,k)
            ctx.rotate(fall*1.65+recoil*.42-(e.windup||0)*1.15)
            if(fall)ctx.globalAlpha=1-fall
            sprite(['...kkkkk...','..kkkkkkk..','..rrrrrrr..','..kyykyyk..','...kkkkk...','.kkrrrrrkk.','kkkrrrrrkkk','kkkrrrrrkkk','kkkrrrrrkkk','yykkkkkkkyy','..kkk.kkk..','..kkk.kkk..','..kkk.kkk..','.kkkk.kkkk.'],-5,-7,{k:ink,r:e.ranged?'#ab5afe':'#b63849',y:e.ranged?'#83ffff':yellow})
            if(e.windup){
                const d=u<mid?1:-1
                stroke(d*4,-1,d*(5+min(6,e.windup*25)),-3,3,ink)
                rect(d*(5+min(6,e.windup*25))-1,-4,3,3,red)
            }
            if(e.stun>age)for(let i=0;i<3;i++)stroke(-5,i*2-4,5,3-i*2,1,white)
            ctx.restore()
            if(impact>0&&e.recoil>age){
                const t=1-impact/.24
                for(let j=0;j<10;j++){
                    const r=10+t*19
                    stroke(u+cos(j*2.4)*r,v+sin(j*2.4)*r,u+cos(j*2.4)*(r+6),v+sin(j*2.4)*(r+6),1,j%2?yellow:white)
                }
            }
            if(fall)continue
            const range=hypot(e.x-p.x,e.y-p.y,e.z-p.z)
            const msg=danger?.e===e?'PULSE':e.windup?'DODGE':e===target?(range<=16?'Z / X':range<=52?'X / C':'C WEB'):e.stun>age?'STUN':'!'
            if(e===cast&&hit>.08){
                const hand=view(p.x,p.y+1.7,p.z)
                const t=clamp((move.duration-hit)/move.contact,0,1)
                for(let j=-1;j<=1;j++)stroke(hand.x+handed*16,hand.y,hand.x+(u-hand.x)*t+j*4,hand.y+(v-hand.y)*t+j*3,1,white)
            }
            rect(u-msg.length*3-2,v-k*8-15,msg.length*6+4,11,ink)
            text(msg,u,v-k*8-13,e===target?mint:yellow,1,.5)
        }
        for(const s of sparks){
            const v=view(s.x,s.y,s.z)
            if(visible(v))rect(v.x,v.y,3,3,s.col)
        }
        if(!held&&aim&&mode==='run'){
            const q=view(aim.x,aim.y,aim.z)
            if(q.d>0&&q.x>0&&q.x<W){
                const y=clamp(q.y,32,H-54)
                rect(q.x-4,y,9,1,mint);rect(q.x,y-4,1,9,mint)
            }
        }
        hero()
    }
    function radar(){
        const r=W<400?26:34,cx=W-r-10,cy=39+r
        rect(cx-r-2,cy-r-2,2*r+4,2*r+4,ink)
        rect(cx-r,cy-r,2*r,2*r,'#352847')
        ctx.save();ctx.beginPath();ctx.rect(cx-r,cy-r,2*r,2*r);ctx.clip()
        const scale=r/142
        for(const b of local){
            const dx=b.x-p.x,dz=b.z-p.z
            if(abs(dx)>206||abs(dz)>206)continue
            const color=b.bars.length?yellow:'#786489'
            rect(cx+(dx-27)*scale,cy-(dz+27)*scale,54*scale,54*scale,color)
        }
        for(const e of crooks)if(!defeated.has(e.id))rect(cx+(e.x-p.x)*scale-1,cy-(e.z-p.z)*scale-1,3,3,e.ranged?'#d187ff':red)
        stroke(cx,cy,cx+sn*9,cy-cs*9,2,mint)
        if(web){
            const x=cx+(web.x-p.x)*scale,y=cy-(web.z-p.z)*scale
            stroke(cx,cy,x,y,1,white);rect(x-2,y-2,5,5,mint)
        }
        rect(cx-2,cy-2,5,5,white);ctx.restore()
        text('N',cx-2,cy-r-9,white)
    }
    function ui(){
        const compact=W<415
        rect(0,0,W,23,ink)
        text('NYC',8,8,mint)
        for(let i=0;i<3;i++)rect(32+i*11,8,8,7,i<health?red:'#4a2940')
        text(floor(distance)+' M  /  '+foes+' KO',mid,8,white,1,.5)
        text('PTS '+points(),W-8,8,yellow,1,1)
        rect(0,H-26,W,26,ink)
        const hints=compact?[held?'RELEASE':'SWING','Z HIT','X KICK','C WEB']:[held?'LET GO':'SPACE SWING','Z STRIKE','X DIVE KICK','C WEB STUN']
        buttons=hints.map((s,i)=>{
            const x=round(i*W/4),w=round((i+1)*W/4)-x
            const col=[mint,white,yellow,'#ff7790'][i]
            rect(x,H-26,w-1,2,col)
            if(i===0&&held)rect(x,H-24,w,24,'#17404a')
            text(s,x+w/2,H-15,col,1,.5)
            return {x,w,key:[' ','z','x','c'][i]}
        })
        if(mode==='run'){
            rect(7,web?68:56,76,12,ink)
            text(ticketInfo?.id?'RANKED':ticketInfo?'LOCAL':'SYNC',12,web?70:58,ticketInfo?.id?mint:yellow,1,1)
            radar()
            const speed=round(hypot(p.vx,p.vz,p.vy)*3.6)
            rect(7,30,76,26,'#100f26e6')
            text(speed+' KM/H',12,34,white)
            text(nextDash-age>.62?'AIR DASH':web&&web.duration<.18?'WEB BOOST':move?({z:'STRIKE',x:'DIVE KICK',c:'WEB STUN'})[move.type]:web?(web.taut?'WEB TAUT':'WEB SLACK'):wall?'WALL RUN':ground?'ON FOOT':p.vy>0?'RISING':'FREE FALL',12,45,mint)
            if(web){
                const rise=p.vy>4&&web.taut&&(p.vx*sn+p.vz*cs)>0
                rect(7,56,76,12,ink)
                text(rise?'LAUNCH NOW':round(web.len)+' M LOCK',12,57,rise?yellow:white)
            }
            if(ttl>0){
                rect(mid-55,30,110,15,ink);text(notice,mid,34,yellow,1,.5)
            }
            if(age<7){
                const msg=web?(web.duration>2?'RELEASE THEN PRESS FOR A NEW WEB':'HOLD TO SWING / RELEASE TO LET GO'):held?'RELEASE AND TRY AGAIN':compact?'DRAG TO STEER / TAP TO ATTACH':'ARROWS STEER AND MOVE  /  HOLD SPACE TO SWING'
                rect(mid-msg.length*3-5,H-47,msg.length*6+10,14,ink)
                text(msg,mid,H-44,white,1,.5)
            }
            return
        }
        const a=10,y=34
        const status=(ticketInfo?.status||(mode==='ready'?arcade.status():'CONNECTING...')).replace('WORLD RANK ','RANK #')
        rect(a,y+112,221,28,ink)
        text(status,a+10,y+117,mint)
        text(mode==='paused'?'ESC RETURN TO TERMINAL':'L WORLD LEADERBOARD',a+10,y+129,white)
        rect(a+3,y+3,221,108,red);rect(a,y,221,108,ink)
        text(mode==='ready'?'MANHATTAN  /  OPEN CITY':'BEST '+best+'  /  '+points()+' PTS',a+10,y+9,mint)
        const title=mode==='ready'?'NIGHT SHIFT':mode==='over'?'RUN OVER':'PAUSED'
        text(title,a+11,y+25,red,2);text(title,a+10,y+23,white,2)
        text('ARROWS OR WASD  /  MOVE AND TURN',a+10,y+46)
        text('SPACE SWING   SHIFT JUMP',a+10,y+58)
        text('SHIFT+SPACE DASH P PAUSE ESC EXIT',a+10,y+70)
        rect(a+9,y+84,201,16,yellow)
        text(mode==='over'?'ENTER OR TAP TO RETRY':mode==='paused'?'P OR TAP TO RESUME':'SPACE OR TAP TO START',a+109,y+89,ink,1,.5)
    }
    function boostLines(){
        if(mode!=='run'||hypot(p.vx,p.vz)<39)return
        for(let i=0;i<18;i++){
            const k=mod(age*1.7+noise(i),1)
            const sx=mid+(i%2?1:-1)*mid*(.78+.28*k)
            const sy=H*noise(i+22)
            stroke(sx,sy,sx+(sx-mid)*.09,sy+(sy-horizon)*.09,1,'#ffd6a85c')
        }
    }
    // Each tick stores steering (000–200) followed by ordered key presses (0–9) and releases (a–j).
    function simulate(sample){
        turn=Number(sample.slice(0,3))/100-1
        for(const code of sample.slice(3)){
            const index=parseInt(code,20),k=controls[index%10]
            if(index<10)press(k)
            else up(k)
        }
        step(1/120)
        tick++
    }
    function advance(){
        const sample=String(100+analog).padStart(3,'0')+events
        events=''
        simulate(sample)
        inputs.push(sample)
        if(inputs.length===segment||!health){
            const batch=inputs,state={tick,score:points(),lives:health}
            inputs=[]
            session.then(ticket=>arcade.submit(ticket,batch,state))
        }
    }
    function draw(now){
        const dt=clamp((now-last)/1000,0,.1)
        last=now
        if(mode==='run'){
            accumulator+=dt
            while(accumulator>=1/120&&mode==='run'){
                advance()
                accumulator-=1/120
            }
            if(!held)aim=choose()
        }
        if(mode==='over'&&ticketInfo?.user)best=ticketInfo.user.best
        if(mode==='run'||drawnMode!==mode||shownStatus!==ticketInfo?.status){
            shownStatus=ticketInfo?.status
            world();boostLines();actors();drawPulses();ui()
            drawnMode=mode
        }
        frame=requestAnimationFrame(draw)
    }
    function pause(){
        if(mode==='run')mode='paused'
        events='';analog=0
        controls.forEach((k,i)=>{if(keys.has(k)||k===' '&&held)events+=(10+i).toString(20)})
        fingers.clear()
    }
    function blur(){
        pause()
    }
    function input(k,down=true){
        if(k==='l')return mode==='ready'||mode==='over'?arcade.board():undefined
        const index=controls.indexOf(k)
        if(!down){
            if(mode==='run'&&index>=0&&events.length<18)events+=(index+10).toString(20)
            return
        }
        if(k==='p'){
            if(mode==='run')pause()
            else if(mode==='paused')mode='run'
            return
        }
        if(mode==='paused'){mode='run';return}
        if(mode!=='run'){
            reset();mode='run'
            ticketInfo=null
            const pending=arcade.start()
            session=pending
            pending.then(ticket=>{if(session===pending)ticketInfo=ticket})
            if(k==='enter')return
        }
        if(index>=0&&events.length<18)events+=String(index)
    }
    function press(k){
        if(keys.has(k))return
        keys.add(k)
        if((k===' '||k==='shift')&&keys.has(' ')&&keys.has('shift')&&!ground&&!wall){
            airDash()
            return
        }
        if(k===' ')attach()
        if(k==='shift'&&(ground||wall)){
            if(wall&&wallNormal){p.vx+=wallNormal.x*14;p.vz+=wallNormal.z*14}
            p.vy=16;ground=wall=false;launch=.36
        }
        if('zxc'.includes(k))fight(k)
    }
    function up(k){
        keys.delete(k)
        if(k===' ')release()
    }
    const map={arrowleft:'a',arrowright:'d',arrowup:'w',arrowdown:'s'}
    function key(e){
        const code=e.key.toLowerCase(),k=map[code]||code
        if(!['a','w','s','d',' ','z','x','c','shift','p','enter','l'].includes(k))return
        e.preventDefault()
        if(!e.repeat)input(k)
    }
    function keyup(e){const k=e.key.toLowerCase();input(map[k]||k,false)}
    function pointer(e){
        const r=canvas.getBoundingClientRect()
        return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height]
    }
    if(headless){
        return (saved,samples)=>{
            reset();mode='run'
            if(saved){
                ({p,age,distance,foes,health,inv,web,held,side,turn,ground,wall,hit,wallNormal,wallTime,stagger,move,handed,nextDash,pulses,bonus,nextCast,tick}=saved)
                keys.clear()
                for(const k of saved.keys)keys.add(k)
                for(const id of saved.defeated)defeated.add(id)
                blocks.clear();cell=''
                for(const e of saved.enemies){
                    const [i,j]=e.id.replace(/s$/,'').split(',').map(Number)
                    Object.assign(block(i,j).enemies.find(o=>o.id===e.id),e)
                }
                refresh()
                const target=id=>[...blocks.values()].flatMap(b=>b.enemies).find(e=>e.id===id)
                cast=saved.cast&&target(saved.cast)
                dash=saved.dash&&{...saved.dash,e:target(saved.dash.e)}
                danger=saved.danger&&{...saved.danger,e:target(saved.danger.e)}
                if(danger&&!danger.e)danger=null
            }
            if(!saved)refresh()
            for(const sample of samples){
                if(!health)return null
                simulate(sample)
            }
            const enemies=[...blocks.values()].flatMap(b=>b.enemies.filter(e=>e.hp!==2||e.stun||e.windup||e===cast||e===dash?.e||e===danger?.e))
            return {p,age,distance,foes,health,inv,web,held,side,turn,ground,wall,hit,wallNormal,wallTime,stagger,move,handed,nextDash,pulses,bonus,nextCast,tick,
                enemies,keys:[...keys],defeated:[...defeated],cast:cast?.id,dash:dash&&{...dash,e:dash.e.id},danger:danger&&{...danger,e:danger.e.id},score:points()}
        }
    }
    canvas.onpointerdown=e=>{
        e.preventDefault();canvas.focus();canvas.setPointerCapture(e.pointerId)
        const [x,y]=pointer(e)
        if((mode==='ready'||mode==='over')&&x>=10&&x<=231&&y>=146&&y<174)return arcade.board()
        if(mode==='run'&&x>W-85&&y<108){pause();return}
        const k=y>=H-26?buttons.find(b=>x>=b.x&&x<b.x+b.w)?.key||' ':' '
        if(k===' '&&held){if(mode==='paused')mode='run';return}
        fingers.set(e.pointerId,{x,k})
        input(k)
    }
    canvas.onpointermove=e=>{
        const f=fingers.get(e.pointerId)
        if(f?.k===' ')analog=round(100*clamp((pointer(e)[0]-f.x)/48,-1,1))
    }
    canvas.onlostpointercapture=e=>{
        const f=fingers.get(e.pointerId)
        if(f){input(f.k,false);if(f.k===' ')analog=0}
        fingers.delete(e.pointerId)
    }
    window.addEventListener('keyup',keyup)
    window.addEventListener('blur',blur)
    document.addEventListener('visibilitychange',blur)
    reset()
    frame=requestAnimationFrame(draw)
    return {key,stop(){
        cancelAnimationFrame(frame)
        observer.disconnect()
        window.removeEventListener('keyup',keyup)
        window.removeEventListener('blur',blur)
        document.removeEventListener('visibilitychange',blur)
        canvas.onpointerdown=canvas.onpointermove=canvas.onlostpointercapture=null
        return best
    }}
}
