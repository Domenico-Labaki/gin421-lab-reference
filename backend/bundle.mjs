import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
const file=new URL('../index.html',import.meta.url)
let html=readFileSync(file,'utf8')
const result=await build({absWorkingDir:new URL('..',import.meta.url).pathname,entryPoints:['shared/fizz-simulation.js'],bundle:true,globalName:'FizzCore',write:false,outfile:'core.js'})
const begin=html.indexOf('var FizzCore ='),end=html.indexOf('function installArcade(',begin)
if(begin<0||end<=begin)throw Error('Missing bundle markers')
html=html.slice(0,begin)+result.outputFiles[0].text+'\n'+html.slice(end)
const night=readFileSync(new URL('../shared/night.mjs',import.meta.url),'utf8').replace(/^export /,'')
const start=html.indexOf('function swingGame('),stop=html.indexOf('function installShell()',start)
if(start<0||stop<=start)throw Error('Missing Night Shift markers')
html=html.slice(0,start)+night+html.slice(stop)
const address=process.env.ARCADE_URL||'https://gin421-arcade-api.domenicolabaki.workers.dev'
if(new URL(address).origin!==address)throw Error('Expected an origin')
html=html.replace(/const endpoint='[^']*'/,()=>`const endpoint='${address}'`).replace(/connect-src [^;]+;/,()=>`connect-src ${address};`)
const hashes=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>"'sha256-"+createHash('sha256').update(m[1]).digest('base64')+"'")
if(hashes.length!==2)throw Error('Unexpected script count')
html=html.replace(/script-src [^;]+;/,()=>`script-src ${hashes.join(' ')};`)
writeFileSync(file,html)
