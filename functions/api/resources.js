import starterResources from "../../resources.json";
import { adminConfigured, checkCredential } from "../../credential-guard.js";

const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const roles=['Everyone','Pastors','Elders','Church leaders'],types=['Guide','Prompt','Template'];
function valid(a){return Array.isArray(a)&&a.length<=2000&&new Set(a.map(r=>r?.id)).size===a.length&&a.every(r=>r&&['id','title','role','type','description','body'].every(k=>typeof r[k]==='string')&&r.id.length<=128&&r.title.trim().length>0&&r.title.length<=250&&r.description.length<=2000&&r.body.length<=100000&&roles.includes(r.role)&&types.includes(r.type))}
export async function onRequest({request,env}){try{if(request.method==='GET'){if(!env.RESOURCES)return reply({error:'Storage not configured'},503);const published=await env.RESOURCES.get('library:v2','json');if(published!==null)return reply(refreshStarterPrompts(published));const data=await env.RESOURCES.get('library','json');return data===null?reply({error:'Not initialized'},404):reply(addNewStarterPrompts(refreshStarterPrompts(data)))}
if(request.method!=='PUT')return reply({error:'Method not allowed'},405);
if(!env.RESOURCES||!adminConfigured(env))return reply({error:'Admin service not configured'},503);
if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Origin rejected'},403);
const access = await checkCredential(request, env);
if (access.status !== 200) return reply({error: access.status === 429 ? 'Too many attempts. Try again in 15 minutes.' : 'Administrator access denied.'}, access.status);
if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
const reader=request.body?.getReader();if(!reader)return reply({error:'Body required'},400);let size=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2000000){await reader.cancel();return reply({error:'Library too large'},413)}chunks.push(value)}const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}let data;try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{return reply({error:'Invalid JSON'},400)}if(!valid(data))return reply({error:'Invalid resource library'},400);await env.RESOURCES.put('library:v2',JSON.stringify(data));return reply({ok:true,count:data.length})}catch{return reply({error:'Service unavailable'},503)}}
const previousPrompts = [
  {
    "id": "1",
    "title": "Your first AI conversation",
    "role": "Everyone",
    "type": "Guide",
    "description": "Learn how to ask useful questions.",
    "body": "# Start here\nChoose a task you already understand. Tell AI your goal, audience and desired format.\n## Try this\nExplain how to prepare a five-minute devotional for a youth group. Ask me three questions before drafting.\nVerify every factual claim."
  },
  {
    "id": "2",
    "title": "Sermon preparation assistant",
    "role": "Pastors",
    "type": "Prompt",
    "description": "Develop an outline without outsourcing exegesis.",
    "body": "Help me explore [passage] in its literary and historical context. Ask about my audience. Identify interpretive questions, distinguish evidence from inference, and suggest an outline. Do not invent quotations or citations. I will verify all references and develop the sermon myself."
  },
  {
    "id": "4",
    "title": "Discipleship follow-up plan",
    "role": "Church leaders",
    "type": "Prompt",
    "description": "Build a practical follow-up process for new members.",
    "body": "Create a 12-week discipleship follow-up plan for a local Adventist church. Include personal mentoring, Bible study, prayer, fellowship and service. Use fictional examples only. Include weekly goals and responsible roles."
  },
  {
    "id": "6",
    "title": "Sabbath School discussion",
    "role": "Everyone",
    "type": "Prompt",
    "description": "Prepare thoughtful questions for a Bible study group.",
    "body": "Develop five open-ended discussion questions on [Bible passage] for an adult Sabbath School class. Focus on the text, its context and practical application. Identify references for me to verify. Avoid inventing Ellen White quotations."
  },
  {
    "id": "7",
    "title": "Ministry communications",
    "role": "Church leaders",
    "type": "Prompt",
    "description": "Draft clear announcements and volunteer messages.",
    "body": "Draft a concise announcement for [event], including date, location, audience and next step. Use a welcoming tone. Do not invent missing details; mark them for confirmation."
  }
];
function refreshStarterPrompts(library) {
  return library.map(resource => {
    const previous = previousPrompts.find(starter => starter.id === resource.id);
    if (!previous || !Object.keys(previous).every(key => resource[key] === previous[key])) return resource;
    return { ...resource, body: starterResources.find(starter => starter.id === resource.id).body };
  });
}

const newStarterPromptIds = new Set(["adai-study-passage","adai-study-adventist","adai-illustrations-generate","adai-illustrations-review","adai-events-sabbath","adai-events-outreach"]);
function addNewStarterPrompts(library) {
  const existing = new Set(library.map(resource => resource.id));
  const additions = starterResources.filter(resource => newStarterPromptIds.has(resource.id) && !existing.has(resource.id));
  return library.concat(additions.slice(0, Math.max(0, 2000 - library.length)));
}
