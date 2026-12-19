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
const tagCategories = [
  ["AI and Digital Literacy", ["AI Basics","AI Prompts","Responsible AI","Privacy","Source Verification"]],
  ["Bible Study and Theology", ["Bible Study","Biblical Interpretation","Theology","Sabbath School","Discussion Questions"]],
  ["Preaching and Pastoral Ministry", ["Sermon Prep","Sermon Illustrations","Expository Preaching","Pastoral Ministry"]],
  ["Church Leadership and Administration", ["Church Leadership","Board Meetings","Meeting Agendas","Volunteer Coordination","Facilities","Room Scheduling"]],
  ["Discipleship, Youth and Outreach", ["Discipleship","New Member Follow-Up","Outreach","Youth Ministry","Pathfinders","Lesson Planning","Assessments","Sabbath","Fellowship","Event Planning"]],
  ["Communications and Websites", ["Communications","Church Websites","Announcements","SEO","Social Media","Email Marketing","QR Codes"]],
  ["Design and Worship Media", ["Design and Media","Branding","Photography","Video","Motion Graphics","Worship Media","Stock Media","Mockups"]],
  ["Church Technology", ["Church Technology","Digital Signage"]],
  ["Adventist and Spanish Resources", ["Adventist Resources","Spanish"]],
  ["Tutorials, Templates and Downloads", ["Tutorials","Templates","Downloads","Books","Articles"]],
];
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

function tagKey(tag) {
  return "tag:" + tag.toLowerCase();
}

function categoryKey(category) {
  return "category:" + category.toLowerCase();
}

function resourceFilterKeys(resource) {
  const keys = new Set(tagsFor(resource).map(tagKey));
  for (const [category, tags] of tagCategories) {
    if (tags.some(tag => keys.has(tagKey(tag)))) keys.add(categoryKey(category));
  }
  return keys;
}

function tagSummary(resource) {
  const tags = el("div", undefined, "resource-tag-chips");
  if (!tagsFor(resource).length) return "";
  tags.setAttribute("role", "group");
  tags.setAttribute("aria-label", "Resource tags for " + resource.title);
  for (const tag of tagsFor(resource)) {
    const chip = el("button", tag, "tag");
    chip.type = "button";
    chip.setAttribute("aria-label", "See all resources tagged " + tag);
    chip.onclick = () => {
      if ($("reader").open) $("reader").close();
      selectedTags.clear();
      selectedTags.add(tagKey(tag));
      role = "All roles";
      type = "All types";
      $("search").value = "";
      $("resource-tag-panel").open = true;
      render();
      $("resource-tag-summary").focus();
    };
    tags.append(chip);
  }
  return tags;
}

function filterCheckbox(key, name) {
  const label = el("label", undefined, "resource-tag-choice");
  const checkbox = el("input");
  checkbox.type = "checkbox";
  checkbox.value = key;
  checkbox.onchange = () => {
    if (checkbox.checked) selectedTags.add(key);
    else selectedTags.delete(key);
    render();
  };
  label.append(checkbox, name);
  return label;
}

function matchesSelectedTags(resource) {
  if (!selectedTags.size) return true;
  const keys = resourceFilterKeys(resource);
  return [...selectedTags].every(key => keys.has(key));
}

function renderTagFilter() {
  const labels = new Map();
  for (const resource of library) {
    for (const tag of tagsFor(resource)) {
      const key = tagKey(tag);
      if (!labels.has(key)) labels.set(key, tag);
    }
  }

  const groups = tagCategories.map(([category, tags]) => [
    category, tags.map(tagKey).filter(key => labels.has(key)),
  ]).filter(([, keys]) => keys.length);
  const categorized = new Set(groups.flatMap(([, keys]) => keys));
  const otherTags = [...labels.keys()].filter(key => !categorized.has(key))
    .sort((a, b) => labels.get(a).localeCompare(labels.get(b)));
  const available = new Map(labels);
  for (const [category] of groups) available.set(categoryKey(category), category);
  for (const key of selectedTags) {
    if (!available.has(key)) selectedTags.delete(key);
  }

  const optionsKey = JSON.stringify([...available].sort());
  const container = $("resource-tag-options");
  if (optionsKey !== tagOptionsKey) {
    tagOptionsKey = optionsKey;
    container.replaceChildren();
    for (const [category, keys] of groups) {
      const section = el("div", undefined, "resource-tag-category");
      const group = el("details", undefined, "resource-tag-subtopics");
      group.append(el("summary", "Subtopics", "resource-tag-subtopic-label"));
      group.firstElementChild.setAttribute("aria-label", "Subtopics for " + category);
      group.append(...keys.map(key => filterCheckbox(key, labels.get(key))));
      section.append(filterCheckbox(categoryKey(category), category), group);
      container.append(section);
    }
    if (otherTags.length) {
      const other = el("details", undefined, "resource-tag-category");
      other.append(el("summary", "Other tags"), ...otherTags.map(key => filterCheckbox(key, labels.get(key))));
      container.append(other);
    }
  }
  for (const checkbox of container.querySelectorAll("input")) {
    checkbox.checked = selectedTags.has(checkbox.value);
    if (checkbox.checked) {
      const subgroup = checkbox.closest("details");
      if (subgroup && subgroup !== $("resource-tag-panel")) subgroup.open = true;
    }
  }
  const selected = [...selectedTags].map(key => available.get(key));
  $("resource-tag-summary").textContent = selected.length
    ? "Filter by tags (" + selected.length + " selected)"
    : "Filter by tags";
  $("resource-tags-active").textContent = selected.length ? "Showing matches for " + selected.join(" + ") : "";
  $("resource-tags-clear").disabled = selected.length === 0;
}

const $=id=>document.getElementById(id), roles=['Everyone','Pastors','Elders','Church leaders'], types=['Guide','Prompt','Template'];let library=window.seedResources, role='All roles',type='All types',current=null;const key='adai-library-v1';function valid(a){return Array.isArray(a)&&a.every(r=>['id','title','role','type','description','body'].every(k=>typeof r[k]==='string')&&roles.includes(r.role)&&types.includes(r.type)&&(r.tags===undefined||Array.isArray(r.tags)&&r.tags.every(tag=>typeof tag==='string')))}function el(tag,text,cls){let e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}function persist(){try{localStorage.setItem(key,JSON.stringify(library));$('status').textContent='Saved locally.'}catch(e){$('status').textContent='Browser storage unavailable. Export before closing.'}render();editList()}function filters(id,values,selected,change){$(id).replaceChildren(...values.map(v=>{let b=el('button',v,v===selected?'active':'');b.onclick=()=>{change(v);render()};return b}))}function render(){renderTagFilter();filters('roles',['All roles',...roles],role,v=>role=v);filters('types',['All types',...types],type,v=>type=v);$('count').textContent=library.length;let q=$('search').value.toLowerCase();let found=library.filter(r=>(role==='All roles'||r.role===role||r.role==='Everyone')&&(type==='All types'||r.type===type)&&matchesSelectedTags(r)&&[r.title,r.description,r.body,...tagsFor(r)].join(' ').toLowerCase().includes(q));$('results').replaceChildren(...found.map(r=>{let c=el('div',undefined,'tile'),b=el('button','Open resource →');b.onclick=()=>read(r);c.append(el('span',r.type+' · '+r.role,'tag'),el('h3',r.title),el('p',r.description),tagSummary(r),b);return c}));if(!found.length)$('results').append(el('p','No matching resources. Try another search.'))}function markdown(s){return window.AdAIBlocks.render(s)}function read(r){current=r;$('reading').replaceChildren(el('span',r.role+' · '+r.type,'tag'),el('h2',r.title),markdown(r.body),tagSummary(r));$('readstatus').textContent='';$('reader').showModal()}function download(name,content,mime){let url=URL.createObjectURL(new Blob([content],{type:mime})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}$('copy').onclick=async()=>{try{if (!await window.copyAdAIText(current.body)) throw new Error("Clipboard unavailable");$('readstatus').textContent='Copied.'}catch{$('readstatus').textContent='Clipboard unavailable. Download the file instead.'}};$('download').onclick=()=>download(current.title.replace(/[^a-z0-9]+/gi,'-')+'.md',current.body,'text/markdown');function options(id,items){$(id).replaceChildren(...items.map(v=>new Option(v,v)))}if($('admin')){options('role',roles);options('type',types);function editList(){ $('edit').replaceChildren(new Option('New resource',''),...library.map(r=>new Option(r.title,r.id)));fill()}function fill(){let r=library.find(r=>r.id===$('edit').value);$('name').value=r?.title||'';$('role').value=r?.role||'Everyone';$('type').value=r?.type||'Guide';$('desc').value=r?.description||'';$('resource-tags-edit').value=r?tagsFor(r).join(', '):'';$('body').value=r?.body||'';window.AdAIBlocks.mount($('body'))}$('edit').onchange=fill;$('manage').onclick=()=>{editList();$('admin').showModal()};const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);$('save').onclick=()=>{if(!$('name').value.trim()||!$('body').value.trim()){$('status').textContent='Title and content are required.';return}const tags = [...new Map($('resource-tags-edit').value.split(',').map(tag => tag.trim()).filter(Boolean).map(tag => [tag.toLowerCase(), tag])).values()];if(tags.length>12||tags.some(tag=>tag.length>40)){$('status').textContent='Use up to 12 tags of 40 characters each.';return;}let r={tags,id:$('edit').value||uid(),title:$('name').value.trim(),role:$('role').value,type:$('type').value,description:$('desc').value,body:$('body').value};library=[...library.filter(x=>x.id!==r.id),r];persist()};$('remove').onclick=()=>{if($('edit').value&&confirm('Delete this resource locally?')){library=library.filter(r=>r.id!==$('edit').value);persist()}};$('upload').onchange=async()=>{for(let f of $('upload').files){let body=await f.text();library.push({id:uid(),title:body.match(/^#\s+(.+)$/m)?.[1]||f.name.replace(/\.md$/i,''),role:'Everyone',type:'Guide',description:'Imported Markdown resource',body})}persist();$('upload').value=''};$('export').onclick=()=>download('resources.json',JSON.stringify(library,null,2),'application/json');$('reset').onclick=()=>{if(confirm('Discard local edits and reload published resources?')){localStorage.removeItem(key);location.reload()}};} $('resource-tags-clear').onclick=()=>{selectedTags.clear();render()};$('search').oninput=render;(async()=>{try{let res=await fetch('/api/resources',{cache:'no-cache'});if(!res.ok)res=await fetch('/resources.json',{cache:'no-cache'});if(res.ok){let data=await res.json();if(valid(data))library=data}}catch{}try{let saved=JSON.parse(localStorage.getItem(key));if($('admin')&&valid(saved))library=saved}catch{}render()})();
if($('publish'))$('publish').onclick=async()=>{const token=$('adminToken').value;$('adminToken').value='';if(!token){$('status').textContent='Enter your administrator access key.';return}if(!confirm('Publish this entire library for all visitors?'))return;$('publish').disabled=true;try{const res=await fetch('/admin?api=resources',{method:'PUT',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(library)});if(!res.ok)throw Error('Publishing failed (HTTP '+res.status+'). Check access key and Cloudflare configuration.');localStorage.removeItem(key);$('status').textContent='Published. Changes may take up to a minute to reach all visitors.'}catch(e){$('status').textContent=e.message}finally{$('publish').disabled=false}};