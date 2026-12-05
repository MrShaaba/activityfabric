import { isDeepStrictEqual } from 'node:util';
const clone=x=>JSON.parse(JSON.stringify(x));
function check(ok,msg){if(!ok)throw Error(msg)}
function canonical(x){return JSON.stringify(x && typeof x==='object' ? Array.isArray(x)?x.map(x=>JSON.parse(canonical(x))):Object.fromEntries(Object.keys(x).sort().map(k=>[k,JSON.parse(canonical(x[k]))])) : x)}
export function simulate(input){
 check(input && Array.isArray(input.streams) && Array.isArray(input.recipients) && Array.isArray(input.commands),'streams, recipients and commands must be arrays');
 check(input.commands.length<=5000,'At most 5000 commands');
 const streams=new Map(input.streams.map(s=>[s,[]]));check(streams.size===input.streams.length && input.streams.every(s=>typeof s==='string'&&s.length),'Unique nonempty stream names required');
 const recipients=new Map();
 for(const r of input.recipients){check(typeof r.id==='string' && r.id && !recipients.has(r.id),'Unique recipient id required');check(Array.isArray(r.streams)&&new Set(r.streams).size===r.streams.length && r.streams.every(s=>streams.has(s)),'Unknown or duplicate subscription');check(Number.isInteger(r.window)&&r.window>0&&r.window<=100,'window must be 1..100');recipients.set(r.id,{id:r.id,streams:r.streams,window:r.window,connected:false,cursors:Object.fromEntries(r.streams.map(s=>[s,0])),queue:[]})}
 let time=0;const timeline=[],ids=new Map();const retryAfter=input.retryAfter??3;check(Number.isInteger(retryAfter)&&retryAfter>0,'retryAfter must be positive integer');
 const emit=(kind,data={})=>timeline.push({time,kind,...data});
 for(let index=0;index<input.commands.length;index++){
 const c=input.commands[index];check(c&&typeof c.op==='string',`Command ${index}: missing op`);
 const r=recipients.get(c.recipient);const needRecipient=()=>check(r,`Unknown recipient ${c.recipient}`);
 switch(c.op){
 case 'publish':{check(streams.has(c.stream),'Unknown stream');check(typeof c.id==='string'&&c.id,'Event id required');check(c.payload!==undefined,'payload required');const targets=c.recipients??[...recipients.values()].filter(r=>r.streams.includes(c.stream)).map(r=>r.id);check(Array.isArray(targets)&&new Set(targets).size===targets.length&&targets.every(id=>recipients.get(id)?.streams.includes(c.stream)),'Recipients must subscribe to stream');const signature=canonical({stream:c.stream,payload:c.payload,targets:[...targets].sort()});if(ids.has(c.id)){check(ids.get(c.id)===signature,`Conflicting event id ${c.id}`);emit('deduplicated',{event:c.id});break}ids.set(c.id,signature);const log=streams.get(c.stream);const event={id:c.id,stream:c.stream,sequence:log.length+1,payload:clone(c.payload),recipients:[...targets].sort()};log.push(event);for(const id of targets){const rr=recipients.get(id);const position=rr.queue.filter(q=>q.stream===c.stream).length+1;rr.queue.push({...clone(event),position,attempts:0,lastSent:null,delivered:false,rendered:false})}emit('published',{event:c.id,stream:c.stream,sequence:event.sequence,recipients:targets});break}
 case 'connect':{needRecipient();if(c.cursors!==undefined){check(c.cursors&&typeof c.cursors==='object'&&!Array.isArray(c.cursors),'cursors must be object');for(const [s,v]of Object.entries(c.cursors))check(r.streams.includes(s)&&Number.isInteger(v)&&v>=0&&v<=r.cursors[s],`Unacknowledged reconnect cursor ${s}`)}r.connected=true;for(const q of r.queue)if(!q.rendered){q.lastSent=null;q.delivered=false}emit('connected',{recipient:r.id,cursors:clone(r.cursors)});break}
 case 'disconnect':needRecipient();r.connected=false;emit('disconnected',{recipient:r.id});break;
 case 'tick':check(Number.isInteger(c.by)&&c.by>=0&&c.by<=100000,'tick.by must be 0..100000');time+=c.by;emit('clock');break;
 case 'pump':{needRecipient();if(!r.connected){emit('offline',{recipient:r.id});break}let active=r.queue.filter(q=>!q.rendered&&q.lastSent!==null).length;for(const q of r.queue){if(q.rendered)continue;if(q.lastSent!==null){if(time-q.lastSent>=retryAfter){q.attempts++;q.lastSent=time;emit('retry',{recipient:r.id,event:q.id,attempt:q.attempts})}}else if(active<r.window){active++;q.lastSent=time;q.attempts++;emit('sent',{recipient:r.id,event:q.id,attempt:q.attempts})}}emit('window',{recipient:r.id,inflight:active,waiting:r.queue.filter(q=>!q.rendered&&q.lastSent===null).length});break}
 case 'ack':{needRecipient();check(r.connected,'Cannot acknowledge offline recipient');check(['delivery','render'].includes(c.stage),'ack.stage must be delivery or render');const q=r.queue.find(q=>q.id===c.event);check(q&&q.attempts>0&&(q.rendered||q.lastSent!==null),'Cannot acknowledge unsent event in current connection');if(c.stage==='delivery'){q.delivered=true;emit('delivered',{recipient:r.id,event:q.id})}else{check(q.delivered,'Render acknowledgement requires delivery acknowledgement');if(!q.rendered){check(q.position===r.cursors[q.stream]+1,'Render acknowledgement must follow per-stream recipient order');q.rendered=true;r.cursors[q.stream]=q.position;emit('rendered',{recipient:r.id,event:q.id,cursor:q.position})}else emit('duplicate-ack',{recipient:r.id,event:q.id})}break}
 default:throw Error(`Unknown operation ${c.op}`)
 }
 }
 const state={time,streams:Object.fromEntries(streams),recipients:[...recipients.values()]};
 return {metrics:{events:[...streams.values()].reduce((n,a)=>n+a.length,0),rendered:state.recipients.flatMap(r=>r.queue).filter(q=>q.rendered).length,retries:timeline.filter(t=>t.kind==='retry').length,pending:state.recipients.flatMap(r=>r.queue).filter(q=>!q.rendered).length},timeline,state,snapshot:{version:1,input:clone(input),state:clone(state)}}
}
export function replay(snapshot){check(snapshot?.version===1,'Unsupported snapshot version');const result=simulate(snapshot.input);check(isDeepStrictEqual(result.state,snapshot.state),'Snapshot state does not match deterministic replay');return result}
export const run=simulate;
export function csv(result){return 'time,kind,recipient,event\n'+result.timeline.map(t=>[t.time,t.kind,t.recipient??'',t.event??''].map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n')+'\n'}
