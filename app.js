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
const defaultTagCategories = [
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
let tagCategories = structuredClone(defaultTagCategories);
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

function validTaxonomy(value) {
  const validName = name => typeof name === "string" && name === name.trim() && name.length > 0 && name.length <= 40;
  return Array.isArray(value) && value.length <= 30 && value.every(group =>
    Array.isArray(group) && group.length === 2 && validName(group[0]) &&
    Array.isArray(group[1]) && group[1].length <= 40 && group[1].every(name => validName(name) && !name.includes(","))
  );
}

const resourceUndo = [];
const resourceRedo = [];
let savedResourceDraft;

function resourceSnapshot() {
  return JSON.stringify({ resources: library, taxonomy: tagCategories });
}

function updateResourceHistory() {
  const undo = $("resource-undo");
  const redo = $("resource-redo");
  if (!undo || !redo) return;
  const busy = $("publish").disabled;
  undo.disabled = busy || resourceUndo.length === 0;
  redo.disabled = busy || resourceRedo.length === 0;
}

function resetResourceHistory(snapshot) {
  savedResourceDraft = snapshot;
  resourceUndo.length = 0;
  resourceRedo.length = 0;
  updateResourceHistory();
}

function recordResourceChange() {
  const next = resourceSnapshot();
  if (next === savedResourceDraft) return;
  if (savedResourceDraft !== undefined) {
    resourceUndo.push(savedResourceDraft);
    if (resourceUndo.length > 30) resourceUndo.shift();
  }
  savedResourceDraft = next;
  resourceRedo.length = 0;
  updateResourceHistory();
}

function restoreResourceHistory(from, to, message) {
  if ($("publish").disabled || !from.length) return;
  to.push(savedResourceDraft);
  savedResourceDraft = from.pop();
  const restored = JSON.parse(savedResourceDraft);
  library = restored.resources;
  tagCategories = restored.taxonomy;
  persist(false, false);
  renderTaxonomyEditor();
  updateResourceHistory();
  if ($("status").textContent === "Saved locally.") $("status").textContent = message;
  return true;
}

function renderTaxonomyEditor() {
  const editor = $("resource-category-editor");
  if (!editor) return;

  function notify(message) {
    $("resource-category-status").textContent = message;
  }

  function askName(title, current, taken, subtopic = false) {
    const answer = window.prompt(title, current);
    if (answer === null) return;
    const name = answer.trim();
    if (!name || name.length > 40) {
      notify("Enter a name between 1 and 40 characters.");
      return;
    }
    if (subtopic && name.includes(",")) {
      notify("Use a subtopic name without commas.");
      return;
    }
    if (taken.some(existing => existing.toLowerCase() === name.toLowerCase())) {
      notify("That name is already in use.");
      return;
    }
    return name;
  }

  function button(label, name, action, disabled = false) {
    const control = el("button", label);
    control.type = "button";
    control.disabled = disabled;
    control.setAttribute("aria-label", name);
    control.onclick = () => {
      action();
      const next = [...editor.querySelectorAll("button")].find(candidate =>
        candidate.getAttribute("aria-label") === name && !candidate.disabled);
      (next ?? $("resource-category-editor-heading")).focus();
    };
    return control;
  }

  function save(message) {
    persist(false);
    renderTaxonomyEditor();
    notify(message);
  }

  function move(items, from, to, name) {
    [items[from], items[to]] = [items[to], items[from]];
    save("Moved " + name + ".");
  }

  function moveTopic(source, index, destination, position) {
    const sourceTopics = source[1];
    const destinationTopics = destination[1];
    if (source !== destination && destinationTopics.length >= 40) {
      notify("This category already has 40 subtopics.");
      return;
    }
    if (source === destination && index < position) position--;
    if (source === destination && index === position) return;
    const [topic] = sourceTopics.splice(index, 1);
    destinationTopics.splice(position, 0, topic);
    save("Moved " + topic + " to " + destination[0] + ".");
  }

  let dragged;
  function clearDrop() {
    editor.querySelector("[data-drop-position]")?.removeAttribute("data-drop-position");
  }

  function dragHandle(name, item) {
    const handle = el("span", "⠿", "resource-taxonomy-handle");
    handle.title = "Drag " + name;
    handle.setAttribute("aria-hidden", "true");
    handle.draggable = true;
    handle.ondragstart = event => {
      dragged = item;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", name);
    };
    handle.ondragend = () => {
      dragged = undefined;
      clearDrop();
    };
    return handle;
  }

  function dropTarget(row, accepts, place, drop) {
    row.ondragover = event => {
      if (!dragged || !accepts(dragged)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      clearDrop();
      row.dataset.dropPosition = place(event, dragged);
    };
    row.ondragleave = event => {
      if (!row.contains(event.relatedTarget)) row.removeAttribute("data-drop-position");
    };
    row.ondrop = event => {
      if (!dragged || !accepts(dragged)) return;
      event.preventDefault();
      const item = dragged;
      dragged = undefined;
      clearDrop();
      drop(item, place(event, item));
    };
  }

  function edge(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    return event.clientY < rect.top + rect.height / 2 ? "before" : "after";
  }

  const allTopics = () => tagCategories.flatMap(([, topics]) => topics);
  editor.replaceChildren();
  for (const [index, category] of tagCategories.entries()) {
    const [name, topics] = category;
    const section = el("section", undefined, "resource-taxonomy-category");
    const heading = el("div", undefined, "resource-taxonomy-row");
    heading.append(dragHandle(name, { kind: "category", index }), el("h4", name));
    dropTarget(heading, item => item.kind === "category" ? item.index !== index : item.category !== category,
      (event, item) => item.kind === "category" ? edge(event) : "inside",
      (item, position) => {
        if (item.kind === "topic") {
          moveTopic(item.category, item.index, category, topics.length);
          return;
        }
        const target = index + (position === "after" ? 1 : 0);
        const destination = target - (item.index < target ? 1 : 0);
        if (item.index === destination) return;
        const [moved] = tagCategories.splice(item.index, 1);
        tagCategories.splice(destination, 0, moved);
        save("Moved " + moved[0] + ".");
      });
    section.append(heading);
    section.append(
      button("Rename", "Rename category " + name, () => {
        const next = askName("Rename category", name, tagCategories.filter(item => item !== category).map(([label]) => label));
        if (next === undefined || next === name) return;
        if (selectedTags.delete(categoryKey(name))) selectedTags.add(categoryKey(next));
        category[0] = next;
        save("Renamed category to " + next + ".");
      }),
      button("Delete", "Delete category " + name, () => {
        if (!window.confirm("Delete the category “" + name + "”? Its tags will remain on resources under Other tags.")) return;
        selectedTags.delete(categoryKey(name));
        tagCategories.splice(index, 1);
        save("Deleted category " + name + ". Its tags and resources were kept.");
      }),
      button("Up", "Move category " + name + " up", () => move(tagCategories, index, index - 1, name), index === 0),
      button("Down", "Move category " + name + " down", () => move(tagCategories, index, index + 1, name), index === tagCategories.length - 1)
    );
    const list = el("ol");
    for (const [topicIndex, topic] of topics.entries()) {
      const item = el("li", undefined, "resource-taxonomy-row");
      item.append(dragHandle(topic, { kind: "topic", category, index: topicIndex }), el("span", topic));
      dropTarget(item, drag => drag.kind === "topic" && (drag.category !== category || drag.index !== topicIndex),
        edge, (drag, position) => moveTopic(drag.category, drag.index, category, topicIndex + (position === "after" ? 1 : 0)));
      item.append(
        button("Rename", "Rename subtopic " + topic, () => {
          const oldKey = tagKey(topic);
          const next = askName("Rename subtopic", topic, allTopics().filter(value => value !== topic), true);
          if (next === undefined || next === topic) return;
          if (selectedTags.delete(oldKey)) selectedTags.add(tagKey(next));
          library = library.map(resource => {
            const tags = tagsFor(resource);
            if (!tags.some(tag => tagKey(tag) === oldKey)) return resource;
            const renamed = tags.map(tag => tagKey(tag) === oldKey ? next : tag);
            return { ...resource, tags: [...new Map(renamed.map(tag => [tagKey(tag), tag])).values()] };
          });
          const tagField = $("resource-tags-edit");
          tagField.value = tagField.value.split(',').map(tag => tagKey(tag.trim()) === oldKey ? ' ' + next : tag).join(',').trim();
          topics[topicIndex] = next;
          save("Renamed subtopic and updated its resources.");
        }),
        button("Delete", "Delete subtopic " + topic, () => {
          if (!window.confirm("Delete the subtopic “" + topic + "”? This removes the tag from resources and keeps the resources themselves.")) return;
          const key = tagKey(topic);
          selectedTags.delete(key);
          library = library.map(resource => {
            const tags = tagsFor(resource);
            const remaining = tags.filter(tag => tagKey(tag) !== key);
            return remaining.length === tags.length ? resource : { ...resource, tags: remaining };
          });
          const field = $("resource-tags-edit");
          field.value = field.value.split(",").filter(tag => tagKey(tag.trim()) !== key).join(",").trim();
          topics.splice(topicIndex, 1);
          save("Deleted subtopic " + topic + ". All resources were kept.");
        }),
        button("Up", "Move subtopic " + topic + " up", () => move(topics, topicIndex, topicIndex - 1, topic), topicIndex === 0),
        button("Down", "Move subtopic " + topic + " down", () => move(topics, topicIndex, topicIndex + 1, topic), topicIndex === topics.length - 1)
      );
      const destination = el("select");
      destination.setAttribute("aria-label", "Move subtopic " + topic + " to another category");
      destination.append(new Option("Move to category…", ""));
      for (const [targetIndex, target] of tagCategories.entries()) {
        if (target !== category && target[1].length < 40) destination.append(new Option(target[0], String(targetIndex)));
      }
      destination.disabled = destination.options.length <= 1;
      destination.onchange = () => {
        if (!destination.value) return;
        const target = tagCategories[Number(destination.value)];
        moveTopic(category, topicIndex, target, target[1].length);
        editor.querySelectorAll("select").forEach(control => {
          if (control.getAttribute("aria-label") === "Move subtopic " + topic + " to another category") control.focus();
        });
      };
      item.append(destination);
      list.append(item);
    }
    section.append(list, button("Add subtopic", "Add subtopic to " + name, () => {
      const topic = askName("Add a subtopic to " + name, "", allTopics(), true);
      if (topic === undefined) return;
      topics.push(topic);
      save("Added " + topic + ". Assign it using the Tags field on a resource.");
    }, topics.length >= 40));
    editor.append(section);
  }
  editor.append(button("Add category", "Add category", () => {
    const name = askName("Name of the new category", "", tagCategories.map(([label]) => label));
    if (name === undefined) return;
    tagCategories.push([name, []]);
    save("Added " + name + ".");
  }, tagCategories.length >= 30));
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

const suggestedWebsiteLabels = new Map([
  ["mxuyysi1bk1vyttq1xm", ["https://adventistconnect.org/frame/site-upgrade/", "Request a site upgrade"]],
  ["mxuyyt1zjecc0ai42yp", ["https://www.gcyouthministries.org/resources/spiritual-gifts-assessment/", "Take the assessment"]],
  ["mxuyyuaqa69b8x2hqep", ["https://www.ministrymagazine.org/", "Read Ministry Magazine"]],
  ["mxuyyung55k1k0a0dfq", ["https://disciple.org.au/resources/search-engine-optimisation-seo/", "Read the SEO guide"]],
  ["mxuyywxg70mlhulllz", ["https://varialabs.com/", "Explore VariaLabs"]],
  ["mxuyyy7vxtyohtax9ha", ["https://communications.adventistchurch.com/templates/", "Browse communications templates"]],
  ["mxuyyquprm42iyc8n5j", ["https://media.adventistexchange.org/pages/home.php", "Browse Adventist media"]],
  ["mxuz8u72n007lmgdo9k", ["https://shop.fulleryouthinstitute.org/collections/growing-young", "Browse Growing Young resources"]],
  ["mxuz8ujkvszcw0qwfjb", ["https://openbible.com/downloads.htm", "Browse Bible downloads"]],
  ["mxuz8uohl6zl7dl262", ["https://getjoan.com/shop/joan-6-re/", "View the room booking display"]],
  ["mxuz8uyfw8qgnw4l0ys", ["https://www.nadadventist.org/about/brand-guidelines/color-typography/", "View color and typography guidelines"]],
  ["mxuz8v8fs64hz9tfp9d", ["https://www.yodeck.com/docs/user-manual/player/", "Read the Yodeck player guide"]],
  ["mxuz8vit0yj991ab0hjc", ["https://www.ypsisda.net/ministry-toolkit/communication-director.pdf", "Open the communication guide (PDF)"]],
  ["mxuz8vsra841fepfey", ["https://www.flickr.com/photos/iadmedia/", "Browse the photo archive"]],
  ["mxuz8w2iw1v8f3ezjgf", ["https://tooolkit.com/", "Browse church design toolkits"]],
  ["mxuz8wcyu17vn4rw61g", ["https://prochurchmedia.com/design-resources/", "Browse church design resources"]],
  ["mxuz8wmvv5or0bpwgkp", ["https://videohive.net/category/premiere-pro-templates/logo-stings#", "Browse logo animations"]],
  ["mxuz8wwt1gnptp3cemw", ["https://procontent.renewedvision.com/", "Browse worship media"]],
  ["mxuz8x7p2zifs18jkvw", ["https://www.qrcode-tiger.com/", "Create a QR code"]],
  ["mxuz8xheubx3s2zi9c", ["https://www.canva.com/", "Open Canva"]],
  ["mxuz8xqwvqd8pm6k0z", ["https://linktr.ee/admin", "Sign in to Linktree"]],
  ["mxuz8y26bljuhe71ubg", ["https://elements.envato.com/", "Browse Envato assets"]],
  ["mxuz8ybquu8s97co5ug", ["https://photography.tutsplus.com/video/c/post-production/s/motion-graphics", "Browse motion graphics tutorials"]],
  ["mxuz8ylgcad1n8b3yq", ["https://free-psd-templates.com/30-free-macbook-mockups-premium-version/", "Browse MacBook mockups"]],
  ["mxuz8yw4dxmr0ar186d", ["https://placeit.net/mockups/iphone?page=4&f_types=image&f_devices=iPhone%20XS%20Max&f_tags=iPhone", "Browse iPhone mockups"]],
  ["mxuz8z5uw3nforq0uic", ["https://mailchimp.com/", "Explore Mailchimp"]],
  ["mxw35qixkmvjde4wpef", ["https://ellenwhiteresearch.com/#context", "Read Ellen White in context"]],
]);

function defaultWebsiteLabel(resourceId, url) {
  const suggestion = suggestedWebsiteLabels.get(resourceId);
  return suggestion && suggestion[0] === url ? suggestion[1] : "Visit website";
}

function resourceWebsite(resource) {
  const urls = window.AdAIBlocks.resourceWebsiteUrls(resource.body);
  const url = urls.includes(resource.websiteUrl) ? resource.websiteUrl : urls[0];
  if (!url) return;
  return { url, label: resource.websiteLabel?.trim() || filterLabel(defaultWebsiteLabel(resource.id, url)) };
}

function resourceRow(resource) {
  const row = el("li", undefined, "library-row");
  const label = el("div");
  const heading = el("h3");
  const title = el("button", resource.title, "library-title");
  title.type = "button";
  title.onclick = () => read(resource);
  heading.append(title);
  label.append(heading, el("small", filterLabel(resource.type) + " · " + filterLabel(resource.role)));
  row.append(label);
  const website = resourceWebsite(resource);
  if (website) {
    const { url, label } = website;
    const link = el("a", label, "library-visit");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.setAttribute("aria-label", libraryText(label + " for " + resource.title + " (opens in a new tab)", label + " — " + resource.title + " (se abre en una pestaña nueva)"));
    row.append(link);
  }
  return row;
}

const spanishTag = tagKey("Spanish");
let libraryInSpanish = false;
const searchable = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const spanishLabels = new Map(Object.entries({
  "All roles": "Todos los públicos",
  "Everyone": "Todos",
  "Pastors": "Pastores",
  "Elders": "Ancianos",
  "Church leaders": "Líderes de iglesia",
  "All types": "Todos los tipos",
  "Guide": "Guía",
  "Prompt": "Instrucción para IA",
  "Template": "Plantilla",
  "AI and Digital Literacy": "IA y alfabetización digital",
  "AI Basics": "Fundamentos de IA",
  "AI Prompts": "Instrucciones para IA",
  "Responsible AI": "IA responsable",
  "Privacy": "Privacidad",
  "Source Verification": "Verificación de fuentes",
  "Bible Study and Theology": "Estudio bíblico y teología",
  "Bible Study": "Estudio bíblico",
  "Biblical Interpretation": "Interpretación bíblica",
  "Theology": "Teología",
  "Sabbath School": "Escuela Sabática",
  "Discussion Questions": "Preguntas para conversar",
  "Preaching and Pastoral Ministry": "Predicación y ministerio pastoral",
  "Sermon Prep": "Preparación de sermones",
  "Sermon Illustrations": "Ilustraciones para sermones",
  "Expository Preaching": "Predicación expositiva",
  "Pastoral Ministry": "Ministerio pastoral",
  "Church Leadership and Administration": "Liderazgo y administración de iglesia",
  "Church Leadership": "Liderazgo de iglesia",
  "Board Meetings": "Reuniones de junta",
  "Meeting Agendas": "Agendas de reunión",
  "Volunteer Coordination": "Coordinación de voluntarios",
  "Facilities": "Instalaciones",
  "Room Scheduling": "Reserva de salas",
  "Discipleship, Youth and Outreach": "Discipulado, jóvenes y misión",
  "Discipleship": "Discipulado",
  "New Member Follow-Up": "Seguimiento de nuevos miembros",
  "Outreach": "Evangelización",
  "Youth Ministry": "Ministerio juvenil",
  "Pathfinders": "Conquistadores",
  "Lesson Planning": "Planificación de lecciones",
  "Assessments": "Evaluaciones",
  "Sabbath": "Sábado",
  "Fellowship": "Convivencia",
  "Event Planning": "Planificación de eventos",
  "Communications and Websites": "Comunicaciones y sitios web",
  "Communications": "Comunicaciones",
  "Church Websites": "Sitios web de iglesias",
  "Announcements": "Anuncios",
  "Social Media": "Redes sociales",
  "Email Marketing": "Comunicación por correo electrónico",
  "QR Codes": "Códigos QR",
  "Design and Worship Media": "Diseño y medios para la adoración",
  "Design and Media": "Diseño y medios",
  "Branding": "Identidad visual",
  "Photography": "Fotografía",
  "Motion Graphics": "Gráficos animados",
  "Worship Media": "Medios para la adoración",
  "Stock Media": "Recursos multimedia de archivo",
  "Mockups": "Maquetas",
  "Church Technology": "Tecnología para iglesias",
  "Digital Signage": "Señalización digital",
  "Adventist and Spanish Resources": "Recursos adventistas y en español",
  "Adventist Resources": "Recursos adventistas",
  "Spanish": "Español",
  "Tutorials, Templates and Downloads": "Tutoriales, plantillas y descargas",
  "Tutorials": "Tutoriales",
  "Templates": "Plantillas",
  "Downloads": "Descargas",
  "Books": "Libros",
  "Articles": "Artículos",
  "Visit website": "Visitar sitio web"
}));
const libraryText = (en, es) => libraryInSpanish ? es : en;
const filterLabel = name => libraryInSpanish ? spanishLabels.get(name) ?? name : name;

function updateLibraryLanguage() {
  const section = $("library");
  section.lang = libraryText("en", "es");
  for (const element of section.querySelectorAll("[data-library-en]")) element.hidden = libraryInSpanish;
  for (const element of section.querySelectorAll("[data-library-es]")) element.hidden = !libraryInSpanish;
  $("search").placeholder = libraryText("Search prompts, sermons, discipleship, administration…", "Buscar instrucciones, sermones, discipulado, administración…");
  $("search").setAttribute("aria-label", libraryText("Search resources", "Buscar recursos"));
  $("resource-tag-options").setAttribute("aria-label", libraryText("Resource tags", "Etiquetas de recursos"));
  $("resource-tags-clear").textContent = libraryText("Clear tags", "Borrar etiquetas");
  const toggle = $("resource-spanish");
  toggle.textContent = libraryText("Español", "English");
  toggle.lang = libraryText("es", "en");
}


function showOnlyResourceTag(key) {
  browseCategories.clear();
  selectedTags.clear();
  if (key) selectedTags.add(key);
  role = "All roles";
  type = "All types";
  $("search").value = "";
  render();
}

function tagSummary(resource) {
  const tags = el("div", undefined, "resource-tag-chips");
  if (!tagsFor(resource).length) return "";
  tags.setAttribute("role", "group");
  tags.setAttribute("aria-label", "Resource tags for " + resource.title);
  for (const tag of tagsFor(resource)) {
    const chip = el("button", filterLabel(tag), "tag");
    chip.type = "button";
    chip.setAttribute("aria-label", libraryText("See all resources tagged ", "Ver todos los recursos con la etiqueta ") + filterLabel(tag));
    chip.onclick = () => {
      if ($("reader").open) $("reader").close();
      $("resource-tag-panel").open = true;
      showOnlyResourceTag(tagKey(tag));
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

  const optionsKey = JSON.stringify([libraryInSpanish, groups, [...labels].sort()]);
  const container = $("resource-tag-options");
  if (optionsKey !== tagOptionsKey) {
    tagOptionsKey = optionsKey;
    container.replaceChildren();
    for (const [category, keys] of groups) {
      const section = el("div", undefined, "resource-tag-category");
      const group = el("details", undefined, "resource-tag-subtopics");
      group.append(el("summary", libraryText("Subtopics", "Subtemas"), "resource-tag-subtopic-label"));
      group.firstElementChild.setAttribute("aria-label", libraryText("Subtopics for ", "Subtemas de ") + filterLabel(category));
      group.append(...keys.map(key => filterCheckbox(key, filterLabel(labels.get(key)))));
      section.append(filterCheckbox(categoryKey(category), filterLabel(category)), group);
      container.append(section);
    }
    if (otherTags.length) {
      const other = el("details", undefined, "resource-tag-category");
      other.append(el("summary", libraryText("Other tags", "Otras etiquetas")), ...otherTags.map(key => filterCheckbox(key, filterLabel(labels.get(key)))));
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
  const selected = [...selectedTags].map(key => filterLabel(available.get(key)));
  $("resource-tag-summary").textContent = selected.length
    ? libraryText("Filter by tags (" + selected.length + " selected)", "Filtrar por etiquetas (" + selected.length + " seleccionadas)")
    : libraryText("Filter by tags", "Filtrar por etiquetas");
  $("resource-tags-active").textContent = selected.length ? libraryText("Showing matches for ", "Resultados para ") + selected.join(" + ") : "";
  $("resource-tags-clear").disabled = selected.length === 0;
  $("resource-spanish").setAttribute("aria-pressed", String(libraryInSpanish));
}

const $=id=>document.getElementById(id), roles=['Everyone','Pastors','Elders','Church leaders'], types=['Guide','Prompt','Template'];let library=window.seedResources, role='All roles',type='All types',current=null;const key='adai-library-v1';function valid(a){return Array.isArray(a)&&a.every(r=>['id','title','role','type','description','body'].every(k=>typeof r[k]==='string')&&roles.includes(r.role)&&types.includes(r.type)&&(r.websiteLabel===undefined||typeof r.websiteLabel==='string')&&(r.tags===undefined||Array.isArray(r.tags)&&r.tags.every(tag=>typeof tag==='string')))}function el(tag,text,cls){let e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}function persist(refreshEditor = true, record = true){if (record) recordResourceChange();try{localStorage.setItem(key,savedResourceDraft);$('status').textContent='Saved locally.'}catch(e){$('status').textContent='Browser storage unavailable. Export before closing.'}render();if(refreshEditor)editList()}
const browseCategories = new Set();

function setLibraryChoices(id, label, choices, selected) {
  const select = $(id);
  select.setAttribute("aria-label", label);
  select.replaceChildren(...choices.map(([value, name]) => new Option(name, value)));
  select.value = selected;
}

function renderCategoryButtons(counts, total) {
  const group = $("resource-category");
  const focused = group.contains(document.activeElement) ? document.activeElement.value : null;
  const categories = [
    ["", libraryText("All categories", "Todas las categorías"), total],
    ...tagCategories.map(([category]) => {
      const key = categoryKey(category);
      return [key, filterLabel(category), counts.get(key) || 0];
    }),
  ];
  const buttons = categories.map(([key, name, count]) => {
    const button = el("button");
    button.type = "button";
    button.value = key;
    button.setAttribute("aria-pressed", String(key ? browseCategories.has(key) : browseCategories.size === 0));
    button.append(el("span", name), el("span", String(count), "library-category-count"));
    button.onclick = () => {
      if (!key) browseCategories.clear();
      else if (!browseCategories.delete(key)) browseCategories.add(key);
      render();
    };
    return button;
  });
  group.replaceChildren(...buttons);
  if (focused !== null) buttons.find(button => button.value === focused)?.focus();
}

function renderResourceGroups(matches, categories) {
  const topics = tagCategories
    .map(([category, tags]) => [categoryKey(category), tags.map(tagKey)])
    .filter(([key]) => categories.has(key));
  const groups = new Map([...categories.keys()].map(key => [key, []]));
  groups.set("", []);
  for (const { resource, keys } of matches) {
    let category = "";
    let best = 0;
    for (const [key, tags] of topics) {
      const score = tags.filter(tag => keys.has(tag)).length;
      if (score > best) {
        category = key;
        best = score;
      }
    }
    groups.get(category).push(resourceRow(resource));
  }
  const sections = [];
  for (const [key, rows] of groups) {
    if (!rows.length) continue;
    const group = el("details", undefined, "library-result-group");
    group.open = true;
    const heading = key ? filterLabel(categories.get(key)) : libraryText("Other resources", "Otros recursos");
    const list = el("ul", undefined, "library-results");
    list.append(...rows);
    const summary = el("summary");
    const title = el("h2", heading);
    title.append(" ", el("span", String(rows.length), "library-category-count"));
    summary.append(title);
    group.append(summary, list);
    sections.push(group);
  }
  $("results").replaceChildren(...sections);
  $("resource-group-actions").hidden = sections.length === 0;
}

function setResourceGroupsOpen(open) {
  for (const group of $("results").children) group.open = open;
}

$("resource-expand-all").onclick = () => setResourceGroupsOpen(true);
$("resource-collapse-all").onclick = () => setResourceGroupsOpen(false);

function render() {
  updateLibraryLanguage();
  renderTagFilter();
  $("count").textContent = library.length;

  const terms = searchable($("search").value).trim().split(/\s+/).filter(Boolean);
  const categoryCounts = new Map();
  const matches = [];
  for (const resource of library) {
    if (role !== "All roles" && resource.role !== role && resource.role !== "Everyone") continue;
    if (type !== "All types" && resource.type !== type) continue;
    if (!matchesSelectedTags(resource)) continue;
    const title = searchable(resource.title);
    const summary = searchable([resource.description, ...tagsFor(resource), ...tagsFor(resource).map(filterLabel)].join(" "));
    const body = terms.length ? searchable(resource.body) : "";
    let score = 0;
    for (const term of terms) {
      score += title.includes(term) ? 6 : summary.includes(term) ? 3 : body.includes(term) ? 1 : -Infinity;
    }
    if (score < 0) continue;
    const keys = resourceFilterKeys(resource);
    for (const key of keys) {
      categoryCounts.set(key, (categoryCounts.get(key) || 0) + 1);
    }
    matches.push({ resource, keys, score });
  }

  const categories = new Map(tagCategories.map(([category]) => [categoryKey(category), category]));
  for (const key of browseCategories) {
    if (!categories.has(key)) browseCategories.delete(key);
  }
  renderCategoryButtons(categoryCounts, matches.length);
  setLibraryChoices("roles", libraryText("Audience", "Público"), ["All roles", ...roles].map(v => [v, filterLabel(v)]), role);
  setLibraryChoices("types", libraryText("Resource type", "Tipo de recurso"), ["All types", ...types].map(v => [v, filterLabel(v)]), type);

  const reset = $("resource-reset");
  reset.hidden = !(browseCategories.size || role !== "All roles" || type !== "All types" || terms.length ||
    [...selectedTags].some(key => !libraryInSpanish || key !== spanishTag) || (libraryInSpanish && !selectedTags.has(spanishTag)));
  reset.textContent = libraryText("Clear filters", "Borrar filtros");
  const locale = libraryText("en", "es");
  const visibleCategories = browseCategories.size
    ? new Map([...categories].filter(([key]) => browseCategories.has(key)))
    : categories;
  const visibleResources = matches
    .filter(({ keys }) => !browseCategories.size || [...browseCategories].some(key => keys.has(key)))
    .sort((a, b) => b.score - a.score || a.resource.title.localeCompare(b.resource.title, locale));
  renderResourceGroups(visibleResources, visibleCategories);
  const total = visibleResources.length;
  $("resource-result-count").textContent = total
    ? libraryText(`${total} ${total === 1 ? "resource" : "resources"}`, `${total} ${total === 1 ? "recurso" : "recursos"}`)
    : libraryText("No matching resources. Try another search or clear the filters.", "No se encontraron recursos. Prueba otra búsqueda o borra los filtros.");
}

$("roles").onchange = event => { role = event.target.value; render(); };
$("types").onchange = event => { type = event.target.value; render(); };
$("resource-reset").onclick = () => {
  showOnlyResourceTag(libraryInSpanish ? spanishTag : null);
  $("search").focus();
};

function resourceDetails(resource) {
  const website = resourceWebsite(resource);
  const content = window.AdAIBlocks.render(resource.body, resource.title, website, libraryText("en", "es"));
  if (content.querySelector("a")) content.append(el("p", libraryText("Links open in a new tab.", "Los enlaces se abren en una pestaña nueva."), "privacy-note"));
  return content;
}
function read(resource) {
  current = resource;
  const reader = $("reader");
  reader.lang = libraryText("en", "es");
  $("resource-reader-close").textContent = libraryText("Close", "Cerrar");
  $("copy").textContent = libraryText("Copy resource text", "Copiar texto del recurso");
  $("download").textContent = libraryText("Download .md", "Descargar .md");
  const title = el("h2", resource.title);
  title.id = "resource-reader-title";
  $("reading").replaceChildren(
    el("span", filterLabel(resource.role) + " · " + filterLabel(resource.type), "tag"),
    title, ...(resource.description ? [el("p", resource.description)] : []), resourceDetails(resource), tagSummary(resource)
  );
  $("readstatus").textContent = "";
  reader.showModal();
}function download(name,content,mime){let url=URL.createObjectURL(new Blob([content],{type:mime})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}$('copy').onclick=async()=>{try{if (!await window.copyAdAIText(current.body)) throw new Error("Clipboard unavailable");$('readstatus').textContent=libraryText("Copied.", "Texto copiado.")}catch{$('readstatus').textContent=libraryText("Clipboard unavailable. Download the file instead.", "No se pudo copiar el texto. Puedes descargar el archivo.")}};$('download').onclick=()=>download(current.title.replace(/[^a-z0-9]+/gi,'-')+'.md',current.body,'text/markdown');function options(id,items){$(id).replaceChildren(...items.map(v=>new Option(v,v)))}if($('admin')){
function updateWebsiteChoices(preferred) {
  const picker = $('resource-website');
  const urls = window.AdAIBlocks.resourceWebsiteUrls($('body').value);
  const selected = preferred ?? picker.value;
  picker.replaceChildren(new Option("First link in resource", ""), ...urls.map(url => new Option(url, url)));
  picker.value = urls.includes(selected) ? selected : "";
  picker.disabled = urls.length === 0;
  updateWebsiteLabelPlaceholder(urls[0]);
}
function updateWebsiteLabelPlaceholder(firstUrl) {
  const url = $('resource-website').value || firstUrl;
  $('resource-website-label').placeholder = defaultWebsiteLabel($('edit').value, url);
}
$('resource-website').onchange = () => updateWebsiteLabelPlaceholder(window.AdAIBlocks.resourceWebsiteUrls($('body').value)[0]);
$('body').addEventListener('input', () => updateWebsiteChoices());
options('role',roles);options('type',types);function editList(selectedId = ""){ $('edit').replaceChildren(new Option('New resource',''),...library.map(r=>new Option(r.title,r.id)));if(library.some(resource=>resource.id===selectedId))$('edit').value=selectedId;fill()}function fill(){let r=library.find(r=>r.id===$('edit').value);$('name').value=r?.title||'';$('role').value=r?.role||'Everyone';$('type').value=r?.type||'Guide';$('desc').value=r?.description||'';$('resource-tags-edit').value=r?tagsFor(r).join(', '):'';$('body').value=r?.body||'';window.AdAIBlocks.mount($('body'));updateWebsiteChoices(r?.websiteUrl ?? '');$('resource-website-label').value=r?.websiteLabel ?? ''}$('edit').onchange=fill;function restore(from, to, message, fallback) {
  const selected = $('edit').value;
  if (!restoreResourceHistory(from, to, message)) return;
  editList(selected);
  $('resource-category-status').textContent = message;
  if (document.activeElement.disabled) fallback.focus();
}
$('resource-undo').onclick=()=>restore(resourceUndo,resourceRedo,"Change undone.",$('resource-redo'));
$('resource-redo').onclick=()=>restore(resourceRedo,resourceUndo,"Change redone.",$('resource-undo'));
$('manage').onclick=async()=>{await resourceLibraryLoaded;editList();renderTaxonomyEditor();updateResourceHistory();if(!$('admin').open)$('admin').showModal()};const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);$('save').onclick=()=>{if(!$('name').value.trim()||!$('body').value.trim()){$('status').textContent='Title and content are required.';return}const tags = [...new Map($('resource-tags-edit').value.split(',').map(tag => tag.trim()).filter(Boolean).map(tag => [tag.toLowerCase(), tag])).values()];if(tags.length>12||tags.some(tag=>tag.length>40)){$('status').textContent='Use up to 12 tags of 40 characters each.';return;}const websiteUrl=$('resource-website').value;const websiteLabel=$('resource-website-label').value.trim();let r={tags,...(websiteLabel ? {websiteLabel} : {}),...(websiteUrl ? {websiteUrl} : {}),id:$('edit').value||uid(),title:$('name').value.trim(),role:$('role').value,type:$('type').value,description:$('desc').value,body:$('body').value};library=[...library.filter(x=>x.id!==r.id),r];persist()};$('remove').onclick=()=>{if($('edit').value&&confirm('Delete this resource locally?')){library=library.filter(r=>r.id!==$('edit').value);persist()}};$('upload').onchange=async()=>{for(let f of $('upload').files){let body=await f.text();library.push({id:uid(),title:body.match(/^#\s+(.+)$/m)?.[1]||f.name.replace(/\.md$/i,''),role:'Everyone',type:'Guide',description:'Imported Markdown resource',body})}persist();$('upload').value=''};$('export').onclick=()=>download('resources.json',JSON.stringify(library,null,2),'application/json');$('reset').onclick=()=>{if(confirm('Discard local edits and reload published resources?')){localStorage.removeItem(key);location.reload()}};} $('resource-spanish').onclick = () => {
  libraryInSpanish = !libraryInSpanish;
  showOnlyResourceTag(libraryInSpanish ? spanishTag : null);
};
$('resource-tags-clear').onclick=()=>{selectedTags.clear();render()};$('search').oninput=render;const resourceLibraryLoaded=(async()=>{try{let res=await fetch('/api/resources?include=taxonomy',{cache:'no-cache'});if(!res.ok)res=await fetch('/resources.json',{cache:'no-cache'});if(res.ok){let data=await res.json();if(valid(data))library=data;else if(valid(data?.resources)){library=data.resources;if(validTaxonomy(data.taxonomy))tagCategories=data.taxonomy}}}catch{}try{let saved=JSON.parse(localStorage.getItem(key));if($('admin')&&valid(saved))library=saved;else if($('admin')&&valid(saved?.resources)){library=saved.resources;if(validTaxonomy(saved.taxonomy))tagCategories=saved.taxonomy}}catch{}if($('admin'))resetResourceHistory(resourceSnapshot());render()})();
if($('publish'))$('publish').onclick=async()=>{const token=$('adminToken').value;$('adminToken').value='';if(!token){$('status').textContent='Enter your administrator access key.';return}if(!confirm('Publish this entire library for all visitors?'))return;$('publish').disabled=true;updateResourceHistory();const submitted=resourceSnapshot();try{const res=await fetch('/admin?api=resources',{method:'PUT',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:submitted});if(!res.ok)throw Error('Publishing failed (HTTP '+res.status+'). Check access key and Cloudflare configuration.');if(submitted===resourceSnapshot()){localStorage.removeItem(key);resetResourceHistory(submitted);$('status').textContent='Published. Changes may take up to a minute to reach all visitors.'}else{$('status').textContent='Published. Newer changes are still in your draft.'}}catch(e){$('status').textContent=e.message}finally{$('publish').disabled=false;updateResourceHistory()}};