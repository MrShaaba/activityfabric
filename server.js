import http from 'node:http';
import {readFile,mkdir,writeFile,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import * as engine from './engine.js';
const base=path.dirname(fileURLToPath(import.meta.url));
export function createServer({persist=true,dataDir=path.join(base,'.artifacts')}={}) { let lastRun=null; let saveChain=Promise.resolve();
 return http.createServer(async(req,res)=>{const send=(code,data,type='application/json')=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store'});res.end(type==='application/json'?JSON.stringify(data):data)};
 try{const url=new URL(req.url,'http://localhost');
 if(req.method==='GET'&&url.pathname==='/api/health')return send(200,{project:'activityfabric',status:'ok'});
 if(req.method==='GET'&&url.pathname==='/api/presets')return send(200,JSON.parse(await readFile(path.join(base,'presets.json'),'utf8')));
 if(req.method==='GET'&&url.pathname==='/api/saved'){if(lastRun)return send(200,lastRun);try{return send(200,JSON.parse(await readFile(path.join(dataDir,'last-run.json'),'utf8')))}catch(e){if(e.code==='ENOENT')return send(404,{error:'No saved run'});throw e}}
 if(req.method==='POST'&&['/api/run','/api/replay','/api/export.csv'].includes(url.pathname)) {let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>1000000)return send(413,{error:'Input exceeds 1 MB'})}const input=JSON.parse(body);const result=url.pathname==='/api/replay'?(engine.replay?engine.replay(input.snapshot):(()=>{throw Error('Replay supported by Activity Fabric only')})()):engine.run(input);
 if(url.pathname==='/api/export.csv')return send(200,engine.csv(result),'text/csv; charset=utf-8');
 const stored={input:url.pathname==='/api/replay'?input.snapshot.input:input,result};if(persist){saveChain=saveChain.catch(()=>{}).then(async()=>{await mkdir(dataDir,{recursive:true});const target=path.join(dataDir,'last-run.json');await writeFile(target+'.tmp',JSON.stringify(stored,null,2));await rename(target+'.tmp',target)});await saveChain}lastRun=stored;return send(200,result)}
 const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};if(req.method==='GET'&&files[url.pathname])return send(200,await readFile(path.join(base,'public',files[url.pathname]),'utf8'),url.pathname.endsWith('.js')?'text/javascript':url.pathname.endsWith('.css')?'text/css':'text/html');
 return send(404,{error:'Not found'});
 }catch(error){return send(400,{error:error.message})}})}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const port=Number(process.env.PORT||4411);createServer().listen(port,'127.0.0.1',()=>console.log(`Activity Fabric running at http://127.0.0.1:${port}`))}
