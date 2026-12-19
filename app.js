const starterResourceTags = new Map([
  ["1", ["AI Basics","Tutorials"]],
  ["2", ["Sermon Prep","Bible Study","Expository Preaching","AI Prompts"]],
  ["3", ["Church Leadership","Board Meetings","Meeting Agendas","AI Prompts"]],
  ["4", ["Discipleship","New Member Follow-Up","Church Leadership","AI Prompts"]],
  ["5", ["Responsible AI","Privacy","Pastoral Ministry"]],
  ["6", ["Bible Study","Sabbath School","Discussion Questions","AI Prompts"]],
  ["7", ["Communications","Announcements","Volunteer Coordination","AI Prompts"]],
  ["8", ["Responsible AI","Bible Study","Source Verification","Theology","AI Prompts"]],
  ["adai-study-passage", ["Bible Study","Biblical Interpretation","AI Prompts"]],
  ["adai-study-adventist", ["Bible Study","Theology","Adventist Resources","AI Prompts"]],
  ["adai-illustrations-generate", ["Sermon Prep","Sermon Illustrations","Expository Preaching","AI Prompts"]],
  ["adai-illustrations-review", ["Sermon Prep","Sermon Illustrations","Responsible AI","AI Prompts"]],
  ["adai-events-sabbath", ["Sabbath","Fellowship","Event Planning","AI Prompts"]],
  ["adai-events-outreach", ["Outreach","Event Planning","Volunteer Coordination","AI Prompts"]],
  ["adai-youth-pathfinder", ["Youth Ministry","Pathfinders","Bible Study","Lesson Planning","AI Prompts"]],
  ["adai-es-sermon", ["Spanish","Sermon Prep","Expository Preaching","Bible Study","AI Prompts"]],
  ["adai-es-sabbath", ["Spanish","Sabbath School","Bible Study","Discussion Questions","AI Prompts"]],
  ["adai-es-youth", ["Spanish","Youth Ministry","Pathfinders","Bible Study","Lesson Planning","AI Prompts"]],
]);

const recentResourceTags = new Map([
  ["adventist media exchange", ["Adventist Resources","Communications","Design and Media","Photography"]],
  ["adventist connect — frame site upgrade", ["Adventist Resources","Church Websites","Church Technology"]],
  ["spiritual gifts assessment", ["Adventist Resources","Youth Ministry","Discipleship","Assessments"]],
  ["ministry magazine", ["Adventist Resources","Pastoral Ministry","Church Leadership","Articles"]],
  ["search engine optimisation (seo) — disciple", ["Church Websites","Communications","SEO","Tutorials"]],
  ["varialabs", ["Church Websites","Church Technology","Adventist Resources"]],
  ["adventist communications templates", ["Adventist Resources","Communications","Design and Media","Templates"]],
  ["growing young — fuller youth institute", ["Youth Ministry","Discipleship","Church Leadership","Books"]],
  ["openbible downloads", ["Bible Study","Downloads"]],
  ["joan 6 re room booking display", ["Church Technology","Facilities","Room Scheduling"]],
  ["nad brand guidelines — color and typography", ["Adventist Resources","Communications","Design and Media","Branding"]],
  ["yodeck player documentation", ["Church Technology","Digital Signage","Tutorials"]],
  ["quick start guide for communication directors", ["Adventist Resources","Communications","Church Leadership","Tutorials"]],
  ["iad media photo archive on flickr", ["Adventist Resources","Design and Media","Photography","Communications"]],
  ["toolkit — remix church media", ["Design and Media","Communications","Templates"]],
  ["pro church media design resources", ["Design and Media","Communications","Templates"]],
  ["videohive logo stings for premiere pro", ["Design and Media","Video","Motion Graphics","Templates"]],
  ["renewed vision procontent", ["Design and Media","Worship Media","Motion Graphics"]],
  ["qr tiger qr code generator", ["Church Technology","Communications","QR Codes"]],
  ["canva", ["Design and Media","Communications","Templates"]],
  ["linktree admin", ["Church Websites","Communications","Social Media"]],
  ["envato elements", ["Design and Media","Templates","Stock Media"]],
  ["envato tuts+ motion graphics tutorials", ["Design and Media","Video","Motion Graphics","Tutorials"]],
  ["macbook mockups — free psd templates", ["Design and Media","Mockups","Templates"]],
  ["placeit iphone mockups", ["Design and Media","Mockups","Templates"]],
  ["mailchimp", ["Communications","Email Marketing","Church Technology"]],
]);
const selectedTags = new Set();
let tagOptionsKey;

const defaultTopics = [
  ["Spanish", /^(preparar el bosquejo|preguntas para la escuela sabática|planear una lección bíblica)/i],
  ["Tutorials", /tutorials|player documentation|quick start guide|search engine optimisation/i],
  ["Youth Ministry", /growing young|spiritual gifts|pathfinder|conquistadores/i],
  ["Bible Study", /openbible|bible study|bible passage|sabbath school|escuela sabática/i],
  ["Sermon Prep", /sermon|sermón/i],
  ["Church Websites", /site upgrade|varialabs|search engine optimisation|linktree/i],
  ["Communications", /communications|communication director|mailchimp|qr tiger|media exchange/i],
  ["Design and Media", /canva|envato|videohive|procontent|mockups|toolkit|church media|photo archive|brand guidelines|media exchange/i],
  ["Church Technology", /yodeck|room booking/i],
];

function tagsFor(resource) {
  return resource.tags ?? starterResourceTags.get(resource.id) ?? recentResourceTags.get(resource.title.trim().toLowerCase()) ?? defaultTopics.filter(([, pattern]) => pattern.test(resource.title)).map(([tag]) => tag);
}

function tagSummary(resource) {
  const tags = tagsFor(resource);
  return tags.length ? el("p", tags.join(" · "), "tag") : "";
}

function renderTagFilter() {
  const labels = new Map();
  for (const resource of library) {
    for (const tag of tagsFor(resource)) {
      const key = tag.toLowerCase();
      if (!labels.has(key)) labels.set(key, tag);
    }
  }
  for (const key of selectedTags) {
    if (!labels.has(key)) selectedTags.delete(key);
  }
  const options = [...labels].sort(([, a], [, b]) => a.localeCompare(b));
  const optionsKey = JSON.stringify(options);
  const container = $("resource-tag-options");

  if (optionsKey !== tagOptionsKey) {
    tagOptionsKey = optionsKey;
    container.replaceChildren(...options.map(([key, tag]) => {
      const label = el("label", undefined, "tag");
      label.style.display = "inline-flex";
      label.style.alignItems = "center";
      label.style.gap = "0.35rem";
      label.style.margin = "0.25rem";
      const checkbox = el("input");
      checkbox.type = "checkbox";
      checkbox.style.width = "auto";
      checkbox.value = key;
      checkbox.onchange = () => {
        if (checkbox.checked) selectedTags.add(key);
        else selectedTags.delete(key);
        render();
      };
      label.append(checkbox, tag);
      return label;
    }));
  }
  for (const checkbox of container.querySelectorAll("input")) {
    checkbox.checked = selectedTags.has(checkbox.value);
  }
  $("resource-tag-summary").textContent = selectedTags.size
    ? "Filter by tags (" + selectedTags.size + " selected)"
    : "Filter by tags";
  $("resource-tags-clear").disabled = selectedTags.size === 0;
}

const $=id=>document.getElementById(id), roles=['Everyone','Pastors','Elders','Church leaders'], types=['Guide','Prompt','Template'];let library=window.seedResources, role='All roles',type='All types',current=null;const key='adai-library-v1';function valid(a){return Array.isArray(a)&&a.every(r=>['id','title','role','type','description','body'].every(k=>typeof r[k]==='string')&&roles.includes(r.role)&&types.includes(r.type)&&(r.tags===undefined||Array.isArray(r.tags)&&r.tags.every(tag=>typeof tag==='string')))}function el(tag,text,cls){let e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}function persist(){try{localStorage.setItem(key,JSON.stringify(library));$('status').textContent='Saved locally.'}catch(e){$('status').textContent='Browser storage unavailable. Export before closing.'}render();editList()}function filters(id,values,selected,change){$(id).replaceChildren(...values.map(v=>{let b=el('button',v,v===selected?'active':'');b.onclick=()=>{change(v);render()};return b}))}function render(){renderTagFilter();filters('roles',['All roles',...roles],role,v=>role=v);filters('types',['All types',...types],type,v=>type=v);$('count').textContent=library.length;let q=$('search').value.toLowerCase();let found=library.filter(r=>(role==='All roles'||r.role===role||r.role==='Everyone')&&(type==='All types'||r.type===type)&&[...selectedTags].every(tag=>tagsFor(r).some(label=>label.toLowerCase()===tag))&&[r.title,r.description,r.body,...tagsFor(r)].join(' ').toLowerCase().includes(q));$('results').replaceChildren(...found.map(r=>{let c=el('div',undefined,'tile'),b=el('button','Open resource →');b.onclick=()=>read(r);c.append(el('span',r.type+' · '+r.role,'tag'),el('h3',r.title),el('p',r.description),tagSummary(r),b);return c}));if(!found.length)$('results').append(el('p','No matching resources. Try another search.'))}function markdown(s){return window.AdAIBlocks.render(s)}function read(r){current=r;$('reading').replaceChildren(el('span',r.role+' · '+r.type,'tag'),el('h2',r.title),markdown(r.body),tagSummary(r));$('readstatus').textContent='';$('reader').showModal()}function download(name,content,mime){let url=URL.createObjectURL(new Blob([content],{type:mime})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}$('copy').onclick=async()=>{try{if (!await window.copyAdAIText(current.body)) throw new Error("Clipboard unavailable");$('readstatus').textContent='Copied.'}catch{$('readstatus').textContent='Clipboard unavailable. Download the file instead.'}};$('download').onclick=()=>download(current.title.replace(/[^a-z0-9]+/gi,'-')+'.md',current.body,'text/markdown');function options(id,items){$(id).replaceChildren(...items.map(v=>new Option(v,v)))}if($('admin')){options('role',roles);options('type',types);function editList(){ $('edit').replaceChildren(new Option('New resource',''),...library.map(r=>new Option(r.title,r.id)));fill()}function fill(){let r=library.find(r=>r.id===$('edit').value);$('name').value=r?.title||'';$('role').value=r?.role||'Everyone';$('type').value=r?.type||'Guide';$('desc').value=r?.description||'';$('resource-tags-edit').value=r?tagsFor(r).join(', '):'';$('body').value=r?.body||'';window.AdAIBlocks.mount($('body'))}$('edit').onchange=fill;$('manage').onclick=()=>{editList();$('admin').showModal()};const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);$('save').onclick=()=>{if(!$('name').value.trim()||!$('body').value.trim()){$('status').textContent='Title and content are required.';return}const tags = [...new Map($('resource-tags-edit').value.split(',').map(tag => tag.trim()).filter(Boolean).map(tag => [tag.toLowerCase(), tag])).values()];if(tags.length>12||tags.some(tag=>tag.length>40)){$('status').textContent='Use up to 12 tags of 40 characters each.';return;}let r={tags,id:$('edit').value||uid(),title:$('name').value.trim(),role:$('role').value,type:$('type').value,description:$('desc').value,body:$('body').value};library=[...library.filter(x=>x.id!==r.id),r];persist()};$('remove').onclick=()=>{if($('edit').value&&confirm('Delete this resource locally?')){library=library.filter(r=>r.id!==$('edit').value);persist()}};$('upload').onchange=async()=>{for(let f of $('upload').files){let body=await f.text();library.push({id:uid(),title:body.match(/^#\s+(.+)$/m)?.[1]||f.name.replace(/\.md$/i,''),role:'Everyone',type:'Guide',description:'Imported Markdown resource',body})}persist();$('upload').value=''};$('export').onclick=()=>download('resources.json',JSON.stringify(library,null,2),'application/json');$('reset').onclick=()=>{if(confirm('Discard local edits and reload published resources?')){localStorage.removeItem(key);location.reload()}};} $('resource-tags-clear').onclick=()=>{selectedTags.clear();render()};$('search').oninput=render;(async()=>{try{let res=await fetch('/api/resources',{cache:'no-cache'});if(!res.ok)res=await fetch('/resources.json',{cache:'no-cache'});if(res.ok){let data=await res.json();if(valid(data))library=data}}catch{}try{let saved=JSON.parse(localStorage.getItem(key));if($('admin')&&valid(saved))library=saved}catch{}render()})();
if($('publish'))$('publish').onclick=async()=>{const token=$('adminToken').value;$('adminToken').value='';if(!token){$('status').textContent='Enter your administrator access key.';return}if(!confirm('Publish this entire library for all visitors?'))return;$('publish').disabled=true;try{const res=await fetch('/admin?api=resources',{method:'PUT',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(library)});if(!res.ok)throw Error('Publishing failed (HTTP '+res.status+'). Check access key and Cloudflare configuration.');localStorage.removeItem(key);$('status').textContent='Published. Changes may take up to a minute to reach all visitors.'}catch(e){$('status').textContent=e.message}finally{$('publish').disabled=false}};