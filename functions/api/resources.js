import { adminConfigured, checkCredential } from "../../credential-guard.js";

const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const roles=['Everyone','Pastors','Elders','Church leaders'],types=['Guide','Prompt','Template'];
function valid(a){return Array.isArray(a)&&a.length<=2000&&new Set(a.map(r=>r?.id)).size===a.length&&a.every(r=>r&&['id','title','role','type','description','body'].every(k=>typeof r[k]==='string')&&r.id.length<=128&&r.title.trim().length>0&&r.title.length<=250&&r.description.length<=2000&&r.body.length<=100000&&roles.includes(r.role)&&types.includes(r.type))}
export async function onRequest({request,env}){try{if(request.method==='GET'){if(!env.RESOURCES)return reply({error:'Storage not configured'},503);const data=await env.RESOURCES.get('library','json');return data===null?reply({error:'Not initialized'},404):reply(data)}
if(request.method!=='PUT')return reply({error:'Method not allowed'},405);
if(!env.RESOURCES||!adminConfigured(env))return reply({error:'Admin service not configured'},503);
if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Origin rejected'},403);
const access = await checkCredential(request, env);
if (access.status !== 200) return reply({error: access.status === 429 ? 'Too many attempts. Try again in 15 minutes.' : 'Administrator access denied.'}, access.status);
if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
const reader=request.body?.getReader();if(!reader)return reply({error:'Body required'},400);let size=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2000000){await reader.cancel();return reply({error:'Library too large'},413)}chunks.push(value)}const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}let data;try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{return reply({error:'Invalid JSON'},400)}if(!valid(data))return reply({error:'Invalid resource library'},400);await env.RESOURCES.put('library',JSON.stringify(data));return reply({ok:true,count:data.length})}catch{return reply({error:'Service unavailable'},503)}}