import starterResources from "../../resources.json";
import { adminConfigured, checkCredential } from "../../credential-guard.js";

const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const roles=['Everyone','Pastors','Elders','Church leaders'],types=['Guide','Prompt','Template'];
function validWebsiteUrl(value) {
  if (value === undefined) return true;
  if (typeof value !== 'string' || value.length > 100000) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

function valid(a){return Array.isArray(a)&&a.length<=2000&&new Set(a.map(r=>r?.id)).size===a.length&&a.every(r=>r&&validWebsiteUrl(r.websiteUrl)&&(r.websiteLabel===undefined||typeof r.websiteLabel==='string'&&r.websiteLabel.length<=60)&&['id','title','role','type','description','body'].every(k=>typeof r[k]==='string')&&r.id.length<=128&&r.title.trim().length>0&&r.title.length<=250&&r.description.length<=2000&&r.body.length<=100000&&roles.includes(r.role)&&types.includes(r.type)&&(r.tags===undefined||Array.isArray(r.tags)&&r.tags.length<=12&&r.tags.every(tag=>typeof tag==='string'&&tag.trim()&&tag.length<=40)))}
function validTaxonomy(value) {
  const validName = name => typeof name === "string" && name === name.trim() && name.length > 0 && name.length <= 40;
  return Array.isArray(value) && value.length <= 30 && value.every(group =>
    Array.isArray(group) && group.length === 2 && validName(group[0]) &&
    Array.isArray(group[1]) && group[1].length <= 40 && group[1].every(name => validName(name) && !name.includes(","))
  );
}

export async function onRequest({request,env}){try{
if(request.method==='GET'){
  if(!env.RESOURCES)return reply({error:'Storage not configured'},503);
  const withTaxonomy = new URL(request.url).searchParams.get('include') === 'taxonomy';
  const published = await env.RESOURCES.get('library:v2','json');
  if(published!==null){
    const library = refreshStarterPrompts(Array.isArray(published) ? published : published.resources);
    const resources = await env.RESOURCES.get('launch-prompts-reviewed')===null ? addLaunchPrompts(library) : library;
    const current = await includeLiveVoice(resources, env.RESOURCES);
    return reply(withTaxonomy ? {resources:current,taxonomy:published.taxonomy ?? null} : current);
  }
  const data = await env.RESOURCES.get('library','json');
  if(data===null)return reply({error:'Not initialized'},404);
  const resources = await includeLiveVoice(addLaunchPrompts(addNewStarterPrompts(refreshStarterPrompts(data))), env.RESOURCES);
  return reply(withTaxonomy ? {resources,taxonomy:null} : resources);
}
if(request.method!=='PUT')return reply({error:'Method not allowed'},405);
if(!env.RESOURCES||!adminConfigured(env))return reply({error:'Admin service not configured'},503);
if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Origin rejected'},403);
const access = await checkCredential(request, env);
if (access.status !== 200) return reply({error: access.status === 429 ? 'Too many attempts. Try again in 15 minutes.' : 'Administrator access denied.'}, access.status);
if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
const reader=request.body?.getReader();if(!reader)return reply({error:'Body required'},400);let size=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2000000){await reader.cancel();return reply({error:'Library too large'},413)}chunks.push(value)}const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}let data;try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{return reply({error:'Invalid JSON'},400)}const resources = Array.isArray(data) ? data : data?.resources;
if (!valid(resources)) return reply({error:'Invalid resource library'},400);
let taxonomy;
if (Array.isArray(data)) {
  taxonomy = (await env.RESOURCES.get('library:v2','json'))?.taxonomy;
} else {
  taxonomy = data.taxonomy;
  if (!validTaxonomy(taxonomy)) return reply({error:'Invalid resource categories'},400);
}
await env.RESOURCES.put('library:v2', JSON.stringify(taxonomy ? {resources,taxonomy} : resources));
await env.RESOURCES.put('launch-prompts-reviewed','1');
await env.RESOURCES.put('livevoice-resource-reviewed','1');
return reply({ok:true,count:resources.length})}catch{return reply({error:'Service unavailable'},503)}}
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
previousPrompts.push(...[
  {
    "id": "2",
    "title": "Sermon preparation assistant",
    "role": "Pastors",
    "type": "Prompt",
    "description": "Develop an outline without outsourcing exegesis.",
    "body": "Help me prepare a sermon on [Bible passage] for [audience and occasion]. Use [Bible translation or pasted text] and these study notes [optional notes]. If the passage or audience is missing, ask for it before drafting.\n\nGive me:\n1. Three observations tied to specific verses, including how the passage fits its immediate context.\n2. Two interpretive questions worth checking. Distinguish what the text explicitly says from your inference.\n3. One possible main idea and a three-part outline that follows the passage.\n4. One application for this audience and a short list of claims I should verify.\n\nKeep it to one page. Do not invent historical details, original-language claims, or quotations. Mark anything you cannot verify."
  },
  {
    "id": "adai-illustrations-generate",
    "title": "Develop sermon illustrations from the main point",
    "role": "Pastors",
    "type": "Prompt",
    "description": "Generate three illustrations that fit the message and audience.",
    "body": "Suggest three sermon illustrations for [passage] and this main point [one sentence]. My audience is [audience], and each illustration should take no more than [seconds]. Give me an everyday analogy, a clearly labeled fictional scenario, and an opening question drawn from ordinary life. For each, explain in one sentence how it connects to the main point and give me a natural transition back to the passage. Avoid stereotypes, emotional manipulation, and details from identifiable church members. Do not present invented stories as true or claim that an analogy proves the passage."
  },
  {
    "id": "adai-illustrations-review",
    "title": "Check and shorten a sermon illustration",
    "role": "Pastors",
    "type": "Prompt",
    "description": "Keep the illustration faithful to the text and safe to tell.",
    "body": "Review this illustration [paste your draft] for a sermon on [passage]. The point it should clarify is [main point]. My audience is [audience] and I have [seconds] for delivery. Identify any detail that sounds factual but needs a source, any detail that could identify someone, and any point where the analogy distorts the passage. Then give me a shorter spoken version and a one-sentence transition back to the text. Keep the original tone. If a factual claim cannot be verified from the material I supply, mark it [verify] or remove it from the rewrite."
  }
]);

function refreshStarterPrompts(library) {
  return library.map(resource => {
    const matches = previousPrompts.some(starter => starter.id === resource.id &&
      Object.keys(starter).every(key => resource[key] === starter[key]));
    if (!matches) return resource;
    const current = starterResources.find(starter => starter.id === resource.id);
    return current ? { ...resource, body: current.body, description: current.description } : resource;
  });
}

const newStarterPromptIds = new Set(["adai-study-passage","adai-study-adventist","adai-illustrations-generate","adai-illustrations-review","adai-events-sabbath","adai-events-outreach"]);
function addNewStarterPrompts(library) {
  const existing = new Set(library.map(resource => resource.id));
  const additions = starterResources.filter(resource => newStarterPromptIds.has(resource.id) && !existing.has(resource.id));
  return library.concat(additions.slice(0, Math.max(0, 2000 - library.length)));
}

const launchPromptIds = new Set(["adai-youth-pathfinder", "adai-es-sermon", "adai-es-sabbath", "adai-es-youth"]);
function addLaunchPrompts(library) {
  const ids = new Set(library.map(item => item.id));
  return library.concat(starterResources.filter(item => launchPromptIds.has(item.id) && !ids.has(item.id)).slice(0, Math.max(0, 2000 - library.length)));
}

async function includeLiveVoice(resources, storage) {
  if (resources.length >= 2000 || await storage.get("livevoice-resource-reviewed") !== null) return resources;
  const starter = starterResources.find(item => item.id === "adai-livevoice-church-interpretation");
  const exists = resources.some(item => item.id === starter.id || /^(?:https?:\/\/)?(?:www\.)?livevoice\.io(?:\/|$)/i.test(item.websiteUrl ?? ""));
  return exists ? resources : [...resources, starter];
}
