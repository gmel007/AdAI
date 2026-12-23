(() => {
  const types = { paragraph: "Paragraph", heading: "Heading", list: "List", quote: "Quote", image: "Image", text: "Preformatted text" };
  const node = (tag, text) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    return element;
  };
  const imagePattern = /^!\[([^\]]*)\]\((https:\/\/[^\s()]+)\)$/;
  const make = (kind, text = "", alt = "") => ({ kind, text, alt });

  function parse(source) {
    const chunks = source.trim().split(/\n[ \t]*\n/).filter(Boolean);
    return chunks.map(chunk => {
      let matched = chunk.match(/^(#{1,6})\s+([^\n]+)$/);
      if (matched) return { ...make("heading", matched[2]), level: matched[1].length };
      matched = chunk.match(imagePattern);
      if (matched) return make("image", matched[2], matched[1]);
      const lines = chunk.split("\n");
      if (lines.every(line => /^>\s?/.test(line))) return make("quote", lines.map(line => line.replace(/^>\s?/, "")).join("\n"));
      if (lines.every(line => /^[-*]\s/.test(line))) return make("list", lines.map(line => line.replace(/^[-*]\s/, "")).join("\n"));
      if (chunk.startsWith("```") && chunk.endsWith("```")) return make("text", lines.slice(1, -1).join("\n"));
      return make("paragraph", chunk);
    });
  }

  function serialize(block) {
    if (!block.text.trim()) return "";
    switch (block.kind) {
      case "heading": return "#".repeat(block.level || 2) + " " + block.text.trim().replace(/\n+/g, " ");
      case "list": return block.text.split("\n").filter(line => line.trim()).map(line => "- " + line).join("\n");
      case "quote": return block.text.split("\n").map(line => "> " + line).join("\n");
      case "image": {
        const syntax = "![" + block.alt.replace(/[\[\]\n]/g, "") + "](" + block.text.trim() + ")";
        return imagePattern.test(syntax) && validImage(block.text.trim()) ? syntax : "";
      }
      case "text": return "```\n" + block.text + "\n```";
      default: return block.text.trim();
    }
  }

  function enhanceImages(article) {
    for (const paragraph of article.querySelectorAll("p")) {
      const match = paragraph.textContent.match(imagePattern);
      if (!match || !validImage(match[2])) continue;
      const image = node("img");
      image.src = match[2];
      image.alt = match[1];
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      image.className = "adai-content-image";
      paragraph.replaceChildren(image);
    }
    return article;
  }

  function validImage(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch { return false; }
  }

  function mount(source) {
    if (!source) return;
    if (source.blockEditor) {
      source.blockEditor.refresh();
      return;
    }
    const editor = node("div");
    editor.className = "adai-block-editor";
    const canvas = node("div");
    const insert = node("div");
    insert.className = "adai-block-toolbar";
    const type = node("select");
    type.setAttribute("aria-label", "Block type");
    for (const [id, label] of Object.entries(types)) type.add(new Option(label, id));
    const add = node("button", "+ Add block");
    add.type = "button";
    const feedback = node("p");
    feedback.setAttribute("role", "status");
    insert.append(type, add);
    editor.append(canvas, insert, feedback);
    source.before(editor);
    source.hidden = true;
    source.required = false;
    let blocks = [];

    function sync() {
      source.value = blocks.map(serialize).filter(Boolean).join("\n\n");
      source.dispatchEvent(new Event("input", { bubbles: true }));
    }

    function refresh() {
      blocks = parse(source.value);
      if (!blocks.length) blocks.push(make("paragraph"));
      paint();
    }

    function paint() {
      canvas.replaceChildren();
      blocks.forEach((block, index) => {
        const card = node("fieldset");
        card.className = "adai-editor-block";
        card.append(node("legend", types[block.kind] + " " + (index + 1)));
        const toolbar = node("div");
        toolbar.className = "adai-block-toolbar";
        const move = (label, disabled, action) => {
          const button = node("button", label);
          button.type = "button";
          button.disabled = disabled;
          button.onclick = action;
          toolbar.append(button);
        };
        function swap(target) {
          [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
          sync();
          paint();
          canvas.children[target].querySelector("textarea, input")?.focus();
        }
        move("Move up", index === 0, () => swap(index - 1));
        move("Move down", index === blocks.length - 1, () => swap(index + 1));
        move("Remove", false, () => {
          if (block.text.trim() && !confirm("Remove this block from the draft?")) return;
          blocks.splice(index, 1);
          sync();
          paint();
          (canvas.children[index] ?? canvas.lastElementChild)?.querySelector("textarea, input")?.focus();
        });
        const input = block.kind === "image" || block.kind === "heading" ? node("input") : node("textarea");
        const label = node("label", block.kind === "image" ? "Image URL (HTTPS)" : block.kind === "list" ? "List items, one per line" : types[block.kind]);
        input.value = block.text;
        if (input.tagName === "TEXTAREA") input.rows = 3;
        label.append(input);
        card.append(toolbar, label);
        input.oninput = () => {
          block.text = input.value;
          feedback.textContent = block.kind === "image" && block.text && !validImage(block.text) ? "Use a valid HTTPS image URL." : "";
          sync();
        };
        if (block.kind === "image") {
          const alt = node("input");
          const altLabel = node("label", "Image description");
          alt.value = block.alt;
          alt.oninput = () => { block.alt = alt.value; sync(); };
          altLabel.append(alt);
          card.append(altLabel);
        }
        canvas.append(card);
      });
    }

    add.onclick = () => {
      blocks.push(make(type.value));
      paint();
      canvas.lastElementChild.querySelector("textarea, input")?.focus();
    };
    source.blockEditor = { refresh };
    refresh();
  }

  function markdown(s){let a=node('article'),code=null,list=null;for(let line of s.split('\n')){if(line.startsWith(String.fromCharCode(96).repeat(3))){if(code){a.append(code);code=null}else code=node('pre','');continue}if(code){code.textContent+=line+'\n';continue}let m=line.match(/^(#{1,6})\s+(.*)$/);if(m){list=null;a.append(node('h'+Math.min(6,m[1].length+2),m[2]));continue}if(/^[-*]\s|^\d+\.\s/.test(line)){if(!list){list=node(/^\d/.test(line)?'ol':'ul');a.append(list)}list.append(node('li',line.replace(/^([-*]|\d+\.)\s+/,'')));continue}list=null;if(line.trim())a.append(node(line.startsWith('> ')?'blockquote':'p',line.replace(/^> /,'').replace(/\*\*(.*?)\*\*/g,'$1')))}if(code)a.append(code);return a}

  function* resourceUrls(text) {
  for (const match of text.matchAll(/https?:\/\/[^\s<>"\u201c\u201d]+/gi)) {
    let address = match[0].replace(/[.,;!?]+$/, "");
    const opening = (address.match(/\(/g) ?? []).length;
    while (address.endsWith(")") && (address.match(/\)/g) ?? []).length > opening) address = address.slice(0, -1);
    let url;
    try { url = new URL(address); } catch { continue; }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) continue;
      yield { match, address, url };
    }
  }

  function resourceWebsiteUrls(source) {
    const urls = new Set();
    for (const block of parse(source)) {
      if (!["paragraph", "quote", "list"].includes(block.kind)) continue;
      for (const { url } of resourceUrls(block.text)) urls.add(url.href);
    }
    return [...urls];
  }

  function linkResourceUrls(article, title, website, locale) {
    const spanish = locale === "es";
    for (const element of article.querySelectorAll("p, li, blockquote")) {
      if (element.firstElementChild) continue;
      const text = element.textContent;
      const fragment = document.createDocumentFragment();
      let offset = 0;
      for (const { match, address, url } of resourceUrls(text)) {
        const host = url.hostname.replace(/^www\./i, "");
        const label = url.href === website?.url ? website.label
          : /\.pdf$/i.test(url.pathname) ? (spanish ? "Abrir PDF de " : "Open PDF from ") + host : (spanish ? "Visitar " : "Visit ") + host;
        const link = node("a", label);
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener";
        link.setAttribute("aria-label", spanish ? label + " — " + title + " (se abre en una pestaña nueva)" : label + " for " + title + " (opens in a new tab)");
        fragment.append(text.slice(offset, match.index), link);
        offset = match.index + address.length;
      }
      if (offset) {
        fragment.append(text.slice(offset));
        element.replaceChildren(fragment);
      }
    }
  }

  function render(source, resourceTitle, website, locale) {
    const article = enhanceImages(markdown(source));
    if (resourceTitle) linkResourceUrls(article, resourceTitle, website, locale);
    return article;
  }

  window.AdAIBlocks = { mount, render, resourceWebsiteUrls };
})();
