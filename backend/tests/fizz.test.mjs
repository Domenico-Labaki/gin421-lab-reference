import test from 'node:test'
import assert from 'node:assert/strict'
import {newFizz,fizzTick,FIZZ_TICKS} from '../../shared/fizz-simulation.js'
test('checkpoint serialization preserves physics and scores across control changes',()=>{
    for(let seed=1;seed<=100;seed++){
        const a=newFizz(seed)
        let b=newFizz(seed)
        for(let t=0;t<12000&&a.lives;t++){
            if(t%FIZZ_TICKS===0)b=JSON.parse(JSON.stringify(b))
            const v=t%300<100?-1:t%300<200?-2:t%20===0?seed:-3
            fizzTick(a,v,[])
            fizzTick(b,v)
        }
        assert.deepEqual(a,b)
    }
})
test('waiting still loses exactly three lives',()=>{
    const s=newFizz(55)
    for(let i=0;s.lives&&i<20000;i++)fizzTick(s,-3)
    assert.equal(s.lives,0)
    assert(s.tick>300)
})
