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
  return resource.tags ?? defaultTopics.filter(([, pattern]) => pattern.test(resource.title)).map(([tag]) => tag);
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
  const picker = $("resource-tag");
  const selected = labels.has(picker.value) ? picker.value : "";
  const options = [...labels].sort(([, a], [, b]) => a.localeCompare(b));
  picker.replaceChildren(new Option("All tags", ""), ...options.map(([key, tag]) => new Option(tag, key)));
  picker.value = selected;
  return selected;
}

const $=id=>document.getElementById(id), roles=['Everyone','Pastors','Elders','Church leaders'], types=['Guide','Prompt','Template'];let library=window.seedResources, role='All roles',type='All types',current=null;const key='adai-library-v1';function valid(a){return Array.isArray(a)&&a.every(r=>['id','title','role','type','description','body'].every(k=>typeof r[k]==='string')&&roles.includes(r.role)&&types.includes(r.type)&&(r.tags===undefined||Array.isArray(r.tags)&&r.tags.every(tag=>typeof tag==='string')))}function el(tag,text,cls){let e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}function persist(){try{localStorage.setItem(key,JSON.stringify(library));$('status').textContent='Saved locally.'}catch(e){$('status').textContent='Browser storage unavailable. Export before closing.'}render();editList()}function filters(id,values,selected,change){$(id).replaceChildren(...values.map(v=>{let b=el('button',v,v===selected?'active':'');b.onclick=()=>{change(v);render()};return b}))}function render(){const tag=renderTagFilter();filters('roles',['All roles',...roles],role,v=>role=v);filters('types',['All types',...types],type,v=>type=v);$('count').textContent=library.length;let q=$('search').value.toLowerCase();let found=library.filter(r=>(role==='All roles'||r.role===role||r.role==='Everyone')&&(type==='All types'||r.type===type)&&(!tag||tagsFor(r).some(label=>label.toLowerCase()===tag))&&[r.title,r.description,r.body,...tagsFor(r)].join(' ').toLowerCase().includes(q));$('results').replaceChildren(...found.map(r=>{let c=el('div',undefined,'tile'),b=el('button','Open resource →');b.onclick=()=>read(r);c.append(el('span',r.type+' · '+r.role,'tag'),el('h3',r.title),el('p',r.description),tagSummary(r),b);return c}));if(!found.length)$('results').append(el('p','No matching resources. Try another search.'))}function markdown(s){return window.AdAIBlocks.render(s)}function read(r){current=r;$('reading').replaceChildren(el('span',r.role+' · '+r.type,'tag'),el('h2',r.title),markdown(r.body),tagSummary(r));$('readstatus').textContent='';$('reader').showModal()}function download(name,content,mime){let url=URL.createObjectURL(new Blob([content],{type:mime})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}$('copy').onclick=async()=>{try{if (!await window.copyAdAIText(current.body)) throw new Error("Clipboard unavailable");$('readstatus').textContent='Copied.'}catch{$('readstatus').textContent='Clipboard unavailable. Download the file instead.'}};$('download').onclick=()=>download(current.title.replace(/[^a-z0-9]+/gi,'-')+'.md',current.body,'text/markdown');function options(id,items){$(id).replaceChildren(...items.map(v=>new Option(v,v)))}if($('admin')){options('role',roles);options('type',types);function editList(){ $('edit').replaceChildren(new Option('New resource',''),...library.map(r=>new Option(r.title,r.id)));fill()}function fill(){let r=library.find(r=>r.id===$('edit').value);$('name').value=r?.title||'';$('role').value=r?.role||'Everyone';$('type').value=r?.type||'Guide';$('desc').value=r?.description||'';$('resource-tags-edit').value=r?tagsFor(r).join(', '):'';$('body').value=r?.body||'';window.AdAIBlocks.mount($('body'))}$('edit').onchange=fill;$('manage').onclick=()=>{editList();$('admin').showModal()};const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);$('save').onclick=()=>{if(!$('name').value.trim()||!$('body').value.trim()){$('status').textContent='Title and content are required.';return}const tags = [...new Map($('resource-tags-edit').value.split(',').map(tag => tag.trim()).filter(Boolean).map(tag => [tag.toLowerCase(), tag])).values()];if(tags.length>12||tags.some(tag=>tag.length>40)){$('status').textContent='Use up to 12 tags of 40 characters each.';return;}let r={tags,id:$('edit').value||uid(),title:$('name').value.trim(),role:$('role').value,type:$('type').value,description:$('desc').value,body:$('body').value};library=[...library.filter(x=>x.id!==r.id),r];persist()};$('remove').onclick=()=>{if($('edit').value&&confirm('Delete this resource locally?')){library=library.filter(r=>r.id!==$('edit').value);persist()}};$('upload').onchange=async()=>{for(let f of $('upload').files){let body=await f.text();library.push({id:uid(),title:body.match(/^#\s+(.+)$/m)?.[1]||f.name.replace(/\.md$/i,''),role:'Everyone',type:'Guide',description:'Imported Markdown resource',body})}persist();$('upload').value=''};$('export').onclick=()=>download('resources.json',JSON.stringify(library,null,2),'application/json');$('reset').onclick=()=>{if(confirm('Discard local edits and reload published resources?')){localStorage.removeItem(key);location.reload()}};} $('resource-tag').onchange=render;$('search').oninput=render;(async()=>{try{let res=await fetch('/api/resources',{cache:'no-cache'});if(!res.ok)res=await fetch('/resources.json',{cache:'no-cache'});if(res.ok){let data=await res.json();if(valid(data))library=data}}catch{}try{let saved=JSON.parse(localStorage.getItem(key));if($('admin')&&valid(saved))library=saved}catch{}render()})();
if($('publish'))$('publish').onclick=async()=>{const token=$('adminToken').value;$('adminToken').value='';if(!token){$('status').textContent='Enter your administrator access key.';return}if(!confirm('Publish this entire library for all visitors?'))return;$('publish').disabled=true;try{const res=await fetch('/admin?api=resources',{method:'PUT',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(library)});if(!res.ok)throw Error('Publishing failed (HTTP '+res.status+'). Check access key and Cloudflare configuration.');localStorage.removeItem(key);$('status').textContent='Published. Changes may take up to a minute to reach all visitors.'}catch(e){$('status').textContent=e.message}finally{$('publish').disabled=false}};