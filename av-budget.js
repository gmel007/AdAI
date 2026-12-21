(() => {
  const guide = document.getElementById("church-av-gear");
  if (!guide) return;

  const storageKey = "adai-av-owned-gear-v1";
  const kits = [...guide.querySelectorAll("[data-av-kit]")];
  const controls = guide.querySelector(".av-budget-controls");
  const reset = document.getElementById("av-budget-reset");
  const checks = [...guide.querySelectorAll("[data-av-item]")];
  const gearIds = new Set(checks.map(input => input.dataset.avItem));
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const money = cents => format.format(cents / 100);
  const owned = new Set();
  const costKey = "adai-av-cost-overrides-v1";
  const overrides = new Map();
  const rows = new Map();
  const adjustmentKey = "adai-av-adjustments-v1";
  const zeroAdjustments = { discount: 0, taxRate: 0, shipping: 0, exempt: false };
  const adjustments = new Map();
  const customKey = "adai-av-custom-gear-v1";
  const custom = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved)) for (const id of saved) if (gearIds.has(id)) owned.add(id);
  } catch {}

  function readNumber(value, kind) {
    const normalized = String(value).trim();
    if (!normalized || !(kind === "price" ? /^\d+(?:\.\d{0,2})?$/.test(normalized) : /^\d+$/.test(normalized))) return null;
    const number = Number(normalized);
    if (kind === "price") return number <= 1000000 ? Math.round(number * 100) : null;
    return number <= 1000 ? number : null;
  }

  try {
    const stored = JSON.parse(localStorage.getItem(costKey));
    if (stored && typeof stored === "object") {
      for (const [key, value] of Object.entries(stored)) {
        if (Number.isInteger(value?.cents) && value.cents >= 0 && value.cents <= 100000000 &&
            Number.isInteger(value.quantity) && value.quantity >= 0 && value.quantity <= 1000) overrides.set(key, value);
      }
    }
  } catch {}

  function rowCost(input) {
    const row = rows.get(input);
    const { cents, quantity } = overrides.get(row.key) ?? row.defaults;
    return { cents, quantity, subtotal: cents * quantity };
  }

  function addCostControls(kit, input) {
    const item = input.closest(".av-budget-item");
    const key = kit.dataset.avKit + ":" + input.dataset.avItem;
    const defaults = { cents: Number(input.dataset.price), quantity: Number(input.dataset.quantity ?? 1) };
    const previous = overrides.get(":" + input.dataset.avItem);
    if (previous && !overrides.has(key)) overrides.set(key, previous);
    rows.set(input, { key, defaults });
    const fields = document.createElement("div");
    fields.className = "av-cost-fields";
    const itemName = input.getAttribute("aria-label").replace(/^Already have /, "");
    const rowLabel = item.querySelector("span");
    const priceSuffix = rowLabel.lastChild;
    if (priceSuffix?.nodeType === Node.TEXT_NODE) priceSuffix.textContent = priceSuffix.textContent.replace(/ · \$[\d,.]+$/, "");
    const create = (labelText, step, max) => {
      const label = document.createElement("label");
      label.textContent = labelText;
      const field = document.createElement("input");
      field.type = "number";
      field.inputMode = step === "1" ? "numeric" : "decimal";
      field.min = "0";
      field.max = max;
      field.step = step;
      field.setAttribute("aria-label", labelText + " for " + itemName);
      label.append(field);
      fields.append(label);
      return field;
    };
    const price = create("Unit price (USD)", "0.01", "1000000");
    const quantity = create("Quantity", "1", "1000");
    const restore = () => {
      const values = overrides.get(key) ?? defaults;
      price.value = (values.cents / 100).toFixed(2);
      quantity.value = String(values.quantity);
    };
    const save = () => {
      const cents = readNumber(price.value, "price");
      const count = readNumber(quantity.value, "quantity");
      if (cents === null || count === null) return;
      overrides.set(key, { cents, quantity: count });
      try { localStorage.setItem(costKey, JSON.stringify(Object.fromEntries(overrides))); } catch {}
      render();
    };
    for (const field of [price, quantity]) {
      field.addEventListener("input", save);
      field.addEventListener("blur", restore);
    }
    restore();
    item.append(fields);
  }

  function budgetSummary(subtotal, settings = zeroAdjustments) {
    const discount = Math.min(settings.discount, subtotal);
    const tax = settings.exempt ? 0 : Math.round((subtotal - discount) * settings.taxRate / 10000);
    return { subtotal, discount, tax, taxRate: settings.taxRate, exempt: settings.exempt,
      shipping: settings.shipping, total: subtotal - discount + tax + settings.shipping };
  }

  function taxLabel(summary) {
    return summary.exempt ? "Sales tax (tax-exempt)" : "Sales tax (" + summary.taxRate / 100 + "%)";
  }

  function budgetPosition(total, cap) {
    const difference = cap - total;
    if (difference < 0) return { label: "Over budget", amount: -difference };
    if (difference === 0) return { label: "At budget limit", amount: 0 };
    return { label: "Budget remaining", amount: difference };
  }

  function summaryLines(summary, cap) {
    const position = budgetPosition(summary.total, cap);
    return [
      ["Gear subtotal", summary.subtotal],
      ["Nonprofit discount", -summary.discount],
      [taxLabel(summary), summary.tax],
      ["Shipping", summary.shipping],
      ["Final estimated total", summary.total],
      ["Setup budget", cap],
      [position.label, position.amount],
    ];
  }

  function budgetLimit(kit) {
    return adjustments.get(kit.dataset.avKit)?.limit ?? Number(kit.dataset.avKit) * 100;
  }

  function wireAdjustments(kit) {
    const key = kit.dataset.avKit;
    const fields = kit.querySelector("[data-av-adjustments]");
    const limit = fields.querySelector("[data-av-limit]");
    const discount = fields.querySelector("[data-av-discount]");
    const tax = fields.querySelector("[data-av-tax]");
    const shipping = fields.querySelector("[data-av-shipping]");
    const exempt = fields.querySelector("[data-av-exempt]");
    try {
      const saved = JSON.parse(localStorage.getItem(adjustmentKey))?.[key];
      if (saved) {
        const valid = (n, max) => Number.isInteger(n) && n >= 0 && n <= max ? n : 0;
        adjustments.set(key, {
          limit: Number.isInteger(saved.limit) && saved.limit >= 0 && saved.limit <= 100000000 ? saved.limit : null,
          discount: valid(saved.discount, 100000000), shipping: valid(saved.shipping, 100000000),
          taxRate: valid(saved.taxRate, 10000), exempt: saved.exempt === true,
        });
      }
    } catch {}

    const restore = () => {
      const values = adjustments.get(key) ?? zeroAdjustments;
      limit.value = (budgetLimit(kit) / 100).toFixed(2);
      discount.value = (values.discount / 100).toFixed(2);
      tax.value = (values.taxRate / 100).toFixed(2);
      shipping.value = (values.shipping / 100).toFixed(2);
      exempt.checked = values.exempt;
      tax.disabled = values.exempt;
    };
    const save = () => {
      const previous = adjustments.get(key) ?? zeroAdjustments;
      const read = (input, max, fallback) => {
        const value = readNumber(input.value || "0", "price");
        return value !== null && value <= max ? value : fallback;
      };
      adjustments.set(key, {
        limit: limit.value === "" ? null : read(limit, 100000000, previous.limit ?? null),
        discount: read(discount, 100000000, previous.discount),
        taxRate: read(tax, 10000, previous.taxRate),
        shipping: read(shipping, 100000000, previous.shipping),
        exempt: exempt.checked,
      });
      tax.disabled = exempt.checked;
      try { localStorage.setItem(adjustmentKey, JSON.stringify(Object.fromEntries(adjustments))); } catch {}
      render();
    };
    for (const input of [limit, discount, tax, shipping]) {
      input.addEventListener("input", save);
      input.addEventListener("blur", restore);
    }
    exempt.addEventListener("change", save);
    restore();
    fields.hidden = false;
  }

  function render() {
    for (const input of checks) input.checked = owned.has(input.dataset.avItem);
    for (const kit of kits) {
      let spend = 0;
      let saved = 0;
      for (const input of kit.querySelectorAll("[data-av-item]")) {
        const { subtotal } = rowCost(input);
        if (input.checked) saved += subtotal;
        else spend += subtotal;
      }
      const summary = budgetSummary(spend, adjustments.get(kit.dataset.avKit));
      kit.querySelector("[data-av-total]").textContent = money(summary.total);
      const cap = budgetLimit(kit);
      const position = budgetPosition(summary.total, cap);
      const headroom = kit.querySelector("[data-av-headroom]");
      headroom.textContent = position.amount ? money(position.amount) + " " + position.label.toLowerCase() : position.label;
      headroom.textContent += " · Budget limit " + money(cap);
      headroom.toggleAttribute("data-over-budget", position.label === "Over budget");
      kit.querySelector("[data-av-breakdown]").textContent = summaryLines(summary, cap).slice(0, 4)
        .map(([label, amount]) => label + " " + money(amount)).join(" · ");
      kit.querySelector("[data-av-savings]").textContent = money(saved) + " covered by gear you already have";
    }
  }


  function shoppingItems(kit) {
    const items = [];
    for (const input of kit.querySelectorAll("[data-av-item]")) {
      if (input.checked) continue;
      const { cents, quantity, subtotal } = rowCost(input);
      if (!quantity) continue;
      const item = input.closest(".av-budget-item");
      const link = item.querySelector("a");
      const name = (link?.textContent ?? item.querySelector("span").textContent.replace(/ · \$[\d,.]+$/, "")).trim();
      items.push({ name, cents, quantity, subtotal, url: link?.href ?? "" });
    }
    return items;
  }

  function snapshot(kit, name = "") {
    return {
      name,
      setup: kit.querySelector("h5").textContent.trim(),
      items: shoppingItems(kit),
      settings: { ...(adjustments.get(kit.dataset.avKit) ?? zeroAdjustments) },
      limit: budgetLimit(kit),
    };
  }

  function planSummary(plan) {
    return budgetSummary(plan.items.reduce((sum, item) => sum + item.subtotal, 0), plan.settings);
  }

  function shoppingList(plan) {
    const { items } = plan;
    const rows = [["Gear", "Quantity", "Unit price (USD)", "Line total (USD)", "Product link"]];
    for (const {name, quantity, cents, subtotal, url} of items) {
      rows.push([name, String(quantity), (cents / 100).toFixed(2), (subtotal / 100).toFixed(2), url]);
    }
    for (const [label, amount] of summaryLines(planSummary(plan), plan.limit)) {
      rows.push([label, "", "", (amount / 100).toFixed(2), ""]);
    }
    rows.push(["Setup: " + plan.setup, "", "", "", ""]);
    if (plan.name) rows.push(["Plan: " + plan.name, "", "", "", ""]);
    rows.push(["Estimated tax applies to discounted gear only. Shipping is added separately. Installation and licensing are excluded.", "", "", "", ""]);
    return rows.map(row => row.map((cell, index) => '"' + (index !== 3 && /^[\s]*[=+@-]/.test(cell) ? "'" + cell : cell).replaceAll('"', '""') + '"').join(",")).join("\r\n") + "\r\n";
  }

  function downloadShoppingList(plan, pdf = false) {
    const heading = plan.name ? plan.name + " | " + plan.setup : plan.setup;
    const slug = plan.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const budget = heading.match(/\$([\d,]+)/)?.[1].replaceAll(",", "");
    const file = pdf
      ? new Blob([buildShoppingPDF(heading, plan.items, plan.settings, plan.limit)], { type: "application/pdf" })
      : new Blob(["\uFEFF", shoppingList(plan)], { type: "text/csv;charset=utf-8" });
    const objectURL = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = objectURL;
    const suffix = plan.id ? "-" + (slug || "plan") + "-" + plan.id.slice(0, 8) : (budget ? "-under-" + budget : "");
    link.download = "adai-av-shopping-list" + suffix + (pdf ? ".pdf" : ".csv");
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
  }

  function shoppingPDFPage(heading, items, summary, cap, page, pageCount) {
    const literal = value => String(value).replace(/[·–—]/g, "-").replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, "\\$&");
    const operations = [];
    const links = [];
    const text = (value, x, y, size = 10, font = "F1", color = "0.10 0.18 0.23") =>
      operations.push("BT /" + font + " " + size + " Tf " + color + " rg 1 0 0 1 " + x + " " + y + " Tm (" + literal(value) + ") Tj ET");
    const rule = y => operations.push("0.82 0.87 0.89 RG 42 " + y + " m 570 " + y + " l S");
    const wrap = (value, limit) => {
      const lines = [""];
      for (const word of value.split(/\s+/)) {
        const last = lines.length - 1;
        if (lines[last] && lines[last].length + word.length + 1 > limit) lines.push(word);
        else lines[last] += (lines[last] ? " " : "") + word;
      }
      return lines;
    };
    text("AdAI  |  Church Technology", 42, 747, 10, "F2");
    text("AV shopping list", 42, 710, 27, "F2");
    wrap(heading, 66).forEach((line, i) => text(line, 42, 686 - i * 15, 12));
    operations.push("0.92 0.96 0.96 rg 42 620 528 27 re f");
    [["Gear", 48], ["Qty", 307], ["Unit price", 346], ["Subtotal", 424], ["Product link", 510]]
      .forEach(([label, x]) => text(label, x, 630, 9, "F2"));
    let y = 605;
    if (!items.length) {
      text("No gear to buy for this setup.", 48, y);
      y -= 28;
    }
    for (const item of items) {
      const lines = wrap(item.name, 45);
      lines.forEach((line, i) => text(line, 48, y - i * 13));
      text(item.quantity, 307, y);
      text(money(item.cents), 346, y, 9);
      text(money(item.subtotal), 424, y, 9);
      const valid = /^https:\/\//i.test(item.url);
      text(valid ? "Open link" : "-", 510, y, 9, "F2", valid ? "0.02 0.32 0.52" : "0.10 0.18 0.23");
      if (valid) links.push("<< /Type /Annot /Subtype /Link /Rect [510 " + (y-2) + " 558 " + (y+9) +
        "] /Border [0 0 0] /A << /S /URI /URI (" + literal(item.url) + ") >> >>");
      y -= Math.max(28, lines.length * 13 + 12);
      rule(y + 12);
    }
    if (page === pageCount) {
      for (const [label, amount] of summaryLines(summary, cap)) {
        text(label, 280, y - 10, 10, "F2");
        text(money(amount), 424, y - 10, 10, "F2");
        y -= 16;
      }
    }
    text("Page " + page + " of " + pageCount, 501, 35, 9);
    text("Estimated tax applies to discounted gear only. Shipping is added separately.", 42, y - 40, 9);
    text("Installation and licensing are excluded. Allowances may have no product link.", 42, y - 54, 9);


    return { stream: operations.join("\n") + "\n", links };
  }

  function buildShoppingPDF(heading, items, settings, cap) {
    const pageSize = 6;
    const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
    const total = items.reduce((sum, item) => sum + item.subtotal, 0);
    const pages = [];
    for (let index = 0; index < pageCount; index++) {
      pages.push(shoppingPDFPage(heading, items.slice(index * pageSize, (index + 1) * pageSize), budgetSummary(total, settings), cap, index + 1, pageCount));
    }
    return assemblePDF(pages);
  }


  function approvalFields(objects, fields, y, pageRef) {
    const add = object => {
      objects.push(object);
      return objects.length + " 0 R";
    };
    const appearance = (width, height, drawing) => add(
      "<< /Type /XObject /Subtype /Form /BBox [0 0 " + width + " " + height +
      "] /Resources << >> /Length " + drawing.length + " >>\nstream\n" + drawing + "endstream");
    const off = appearance(10, 10, "0.1 0.18 0.23 RG 0.6 w 0.5 0.5 9 9 re S\n");
    const on = appearance(10, 10, "0.1 0.18 0.23 RG 0.6 w 0.5 0.5 9 9 re S 1.3 w 2 5 m 4 3 l 8 7 l S\n");
    const decisionIndex = objects.length;
    const decision = add("");
    const widgetPrefix = "<< /Type /Annot /Subtype /Widget /F 4 /P " + pageRef + " 0 R ";
    const choices = [["Approved", 36], ["Declined", 144], ["Tabled", 252]].map(([label, x]) =>
      add(widgetPrefix + "/Parent " + decision + " /Rect [" + x + " " + (y - 26) + " " + (x + 10) + " " + (y - 16) +
        "] /BS << /W 0 >> /AS /Off /AP << /N << /Off " + off + " /" + label + " " + on + " >> >> >>"));
    objects[decisionIndex] = "<< /FT /Btn /Ff 32768 /T (BoardDecision) /TU (Select one church board decision) /V /Off /DV /Off /Kids [" + choices.join(" ") + "] >>";
    fields.push(decision);
    const textFields = [["BoardSignature", "Typed board signature", 122, 354, 64], ["BoardDate", "Board decision date", 407, 576, 24]]
      .map(([key, label, x, right, max]) => add(widgetPrefix + "/FT /Tx /T (" + key + ") /TU (" + label +
        ") /Rect [" + x + " " + (y - 55) + " " + right + " " + (y - 39) +
        "] /BS << /W 0 >> /MaxLen " + max + " /V () /DV () /DA (/Helv 10 Tf 0 g) /AP << /N " + appearance(right - x, 16, "") + " >> >>"));
    fields.push(...textFields);
    return [...choices, ...textFields];
  }

  function assemblePDF(pages) {
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    ];
    const kids = [];
    const fields = [];
    for (const { stream, links, approval } of pages) {
      const pageRef = objects.length + 1;
      const contentRef = pageRef + 1;
      const refs = links.map((_, i) => (contentRef + 1 + i) + " 0 R");
      kids.push(pageRef + " 0 R");
      objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " +
        contentRef + " 0 R /Annots [" + refs.join(" ") + "] >>",
        "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream", ...links);
      if (approval) {
        const widgets = approvalFields(objects, fields, approval, pageRef);
        objects[pageRef - 1] = objects[pageRef - 1].replace("] >>", " " + widgets.join(" ") + "] >>");
      }
    }
    if (fields.length) {
      objects[0] = "<< /Type /Catalog /Pages 2 0 R /AcroForm " + (objects.length + 1) + " 0 R >>";
      objects.push("<< /Fields [" + fields.join(" ") + "] /DA (/Helv 10 Tf 0 g) /DR << /Font << /Helv 3 0 R >> >> >>");
    }
    objects[1] = "<< /Type /Pages /Count " + pages.length + " /Kids [" + kids.join(" ") + "] >>";
    let pdf = "%PDF-1.4\n";
    const offsets = objects.map((object, index) => {
      const offset = pdf.length;
      pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
      return offset;
    });
    const xref = pdf.length;
    return pdf + "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n" +
      offsets.map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("") +
      "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  }

  function update() {
    try { localStorage.setItem(storageKey, JSON.stringify([...owned])); } catch {}
    render();
  }


  function wireOwned(input) {
    input.closest("label").hidden = false;
    input.addEventListener("change", () => {
      if (input.checked) owned.add(input.dataset.avItem);
      else owned.delete(input.dataset.avItem);
      update();
    });
  }

  function productURL(value) {
    if (!value || value.length > 2048) return "";
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && !url.username && !url.password && url.href.length <= 2048) return url.href;
    } catch {}
    return "";
  }

  function saveCustom() {
    try { localStorage.setItem(customKey, JSON.stringify([...custom.values()])); } catch {}
  }

  function addCustomRow(kit, item) {
    const row = document.createElement("li");
    row.className = "av-budget-item";
    const title = document.createElement("span");
    const link = item.url ? document.createElement("a") : null;
    if (link) {
      link.href = item.url;
      link.textContent = item.name;
      title.append(link);
    } else {
      title.textContent = item.name;
    }
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.avItem = item.id;
    checkbox.dataset.price = item.cents;
    checkbox.dataset.quantity = item.quantity;
    checkbox.setAttribute("aria-label", "Already have " + item.name);
    label.append(checkbox, " Already have");
    row.append(title, label);
    kit.querySelector("ul").append(row);
    checks.push(checkbox);
    gearIds.add(item.id);
    addCostControls(kit, checkbox);
    wireOwned(checkbox);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "av-remove-custom";
    remove.textContent = "Remove item";
    remove.setAttribute("aria-label", "Remove " + item.name);
    remove.onclick = () => {
      custom.delete(item.id);
      owned.delete(item.id);
      gearIds.delete(item.id);
      overrides.delete(rows.get(checkbox).key);
      try { localStorage.setItem(costKey, JSON.stringify(Object.fromEntries(overrides))); } catch {}
      rows.delete(checkbox);
      checks.splice(checks.indexOf(checkbox), 1);
      row.remove();
      saveCustom();
      update();
      kit.querySelector("[data-av-custom] summary").focus();
    };
    row.append(remove);
  }

  try {
    const saved = JSON.parse(localStorage.getItem(customKey));
    const savedOwned = JSON.parse(localStorage.getItem(storageKey));
    for (const item of Array.isArray(saved) ? saved : []) {
      const kit = kits.find(candidate => candidate.dataset.avKit === item?.kit);
      if (!kit || !/^custom-[a-f0-9-]{36}$/.test(item.id) || custom.has(item.id) ||
          typeof item.name !== "string" || !item.name.trim() || item.name.length > 100 ||
          !Number.isInteger(item.cents) || item.cents < 0 || item.cents > 100000000 ||
          !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 1000) continue;
      item.url = productURL(item.url);
      custom.set(item.id, item);
      addCustomRow(kit, item);
      if (Array.isArray(savedOwned) && savedOwned.includes(item.id)) owned.add(item.id);
    }
  } catch {}

  reset.addEventListener("click", () => {
    owned.clear();
    update();
  });
  for (const kit of kits) {
    for (const input of kit.querySelectorAll("[data-av-item]")) {
      if (rows.has(input)) continue;
      addCostControls(kit, input);
      wireOwned(input);
    }
    const form = kit.querySelector("[data-av-custom-form]");
    const status = form.querySelector("[data-av-custom-status]");
    form.onsubmit = event => {
      event.preventDefault();
      const values = new FormData(form);
      const name = values.get("gearName").trim();
      const rawURL = values.get("gearUrl").trim();
      const url = productURL(rawURL);
      const cents = readNumber(values.get("gearPrice"), "price");
      const quantity = readNumber(values.get("gearQuantity"), "quantity");
      if (!name || name.length > 100 || cents === null || !quantity || (rawURL && !url)) {
        status.textContent = "Enter a name, valid price and quantity, and an HTTPS link if you have one.";
        return;
      }
      const item = { id: "custom-" + crypto.randomUUID(), kit: kit.dataset.avKit, name, url, cents, quantity };
      custom.set(item.id, item);
      addCustomRow(kit, item);
      saveCustom();
      render();
      form.reset();
      status.textContent = "Added " + name + ".";
    };
    kit.querySelector("[data-av-custom]").hidden = false;
    wireAdjustments(kit);
  }
  render();
  for (const kit of kits) {
    kit.querySelector("[data-av-original]").hidden = true;
    kit.querySelector("[data-av-result]").hidden = false;
    const download = kit.querySelector("[data-av-download]");
    download.addEventListener("click", () => downloadShoppingList(snapshot(kit)));
    download.hidden = false;
    const pdf = kit.querySelector("[data-av-download-pdf]");
    pdf.addEventListener("click", () => downloadShoppingList(snapshot(kit), true));
    pdf.hidden = false;
  }

  const plansKey = "adai-av-saved-plans-v1";
  const comparison = document.getElementById("av-saved-plans");
  const comparisonRows = document.getElementById("av-saved-plan-rows");
  const comparisonStatus = document.getElementById("av-saved-plans-status");
  let plans = [];
  try {
    const saved = JSON.parse(localStorage.getItem(plansKey));
    if (Array.isArray(saved)) plans = saved.filter(plan =>
      typeof plan?.id === "string" && typeof plan.name === "string" && typeof plan.setup === "string" &&
      Number.isInteger(plan.limit) && plan.limit >= 0 && plan.settings && Array.isArray(plan.items) &&
      plan.items.every(item => typeof item.name === "string" && typeof item.url === "string" &&
        Number.isInteger(item.quantity) && Number.isInteger(item.cents) && Number.isInteger(item.subtotal)));
  } catch {}

  function storePlans(next) {
    try {
      localStorage.setItem(plansKey, JSON.stringify(next));
      plans = next;
      return true;
    } catch {
      return false;
    }
  }


  const planDialog = document.getElementById("av-plan-editor");
  const editForm = document.getElementById("av-plan-editor-form");
  const editItems = document.getElementById("av-edit-items");
  const editTemplate = document.getElementById("av-edit-item-template");
  const editTotal = document.getElementById("av-edit-total");
  const editError = document.getElementById("av-edit-error");
  const field = name => editForm.elements.namedItem(name);
  let editedPlan;

  function addPlanEditorItem(item = { name: "", url: "", cents: 0, quantity: 1 }) {
    const row = editTemplate.content.firstElementChild.cloneNode(true);
    const itemField = key => row.querySelector('[data-plan-item="' + key + '"]');
    itemField("name").value = item.name;
    itemField("url").value = item.url;
    itemField("cents").value = (item.cents / 100).toFixed(2);
    itemField("quantity").value = String(item.quantity);
    row.querySelector("[data-plan-item-remove]").onclick = () => {
      row.remove();
      updatePlanEditorTotal();
      document.getElementById("av-edit-add").focus();
    };
    editItems.append(row);
    return itemField("name");
  }

  function updatedPlan(source, name, limit, settings, items) {
    return { ...source, name, limit, settings, items };
  }

  function collectPlanEdits() {
    const name = field("name").value.trim();
    const limit = readNumber(field("limit").value, "price");
    const discount = readNumber(field("discount").value, "price");
    const taxRate = readNumber(field("taxRate").value, "price");
    const shipping = readNumber(field("shipping").value, "price");
    if (!name || name.length > 70 || limit === null || discount === null || shipping === null || taxRate === null || taxRate > 10000) return null;
    const items = [];
    for (const row of editItems.children) {
      const value = key => row.querySelector('[data-plan-item="' + key + '"]').value.trim();
      const itemName = value("name");
      const rawURL = value("url");
      const url = productURL(rawURL);
      const cents = readNumber(value("cents"), "price");
      const quantity = readNumber(value("quantity"), "quantity");
      if (!itemName || itemName.length > 100 || (rawURL && !url) || cents === null || !quantity) return null;
      items.push({ name: itemName, url, cents, quantity, subtotal: cents * quantity });
    }
    return updatedPlan(editedPlan, name, limit, { discount, taxRate, shipping, exempt: field("exempt").checked }, items);
  }

  function updatePlanEditorTotal() {
    field("taxRate").disabled = field("exempt").checked;
    const draft = collectPlanEdits();
    if (!draft) {
      editTotal.textContent = "Complete the fields to see the updated total.";
      return;
    }
    const summary = planSummary(draft);
    const position = budgetPosition(summary.total, draft.limit);
    editTotal.textContent = "Final estimated total " + money(summary.total) + " · " +
      (position.amount ? money(position.amount) + " " + position.label.toLowerCase() : position.label);
    editError.textContent = "";
  }

  function openPlanEditor(plan) {
    editedPlan = plan;
    document.getElementById("av-edit-setup").textContent = plan.setup;
    field("name").value = plan.name;
    field("limit").value = (plan.limit / 100).toFixed(2);
    for (const key of ["discount", "taxRate", "shipping"]) {
      field(key).value = ((plan.settings[key] ?? 0) / 100).toFixed(2);
    }
    field("exempt").checked = !!plan.settings.exempt;
    editItems.replaceChildren();
    for (const item of plan.items) addPlanEditorItem(item);
    updatePlanEditorTotal();
    planDialog.showModal();
    field("name").focus();
  }

  function nextVersionName(original, existing) {
    let version = 2;
    let candidate;
    do {
      const suffix = " (version " + version++ + ")";
      candidate = original.slice(0, 70 - suffix.length) + suffix;
    } while (existing.some(plan => plan.name.toLowerCase() === candidate.toLowerCase()));
    return candidate;
  }

  document.getElementById("av-edit-add").onclick = () => {
    addPlanEditorItem().focus();
    updatePlanEditorTotal();
  };
  document.getElementById("av-edit-cancel").onclick = () => planDialog.close();
  editForm.addEventListener("input", updatePlanEditorTotal);
  editForm.onsubmit = event => {
    event.preventDefault();
    const revised = collectPlanEdits();
    if (!revised) {
      editError.textContent = "Check the plan fields and use HTTPS for product links.";
      return;
    }
    const version = event.submitter?.value === "version";
    if (version) {
      revised.id = crypto.randomUUID();
      if (revised.name === editedPlan.name) revised.name = nextVersionName(revised.name, plans);
    }
    const next = version ? [...plans, revised] : plans.map(plan => plan.id === revised.id ? revised : plan);
    if (!storePlans(next)) {
      editError.textContent = "This browser could not save the changes.";
      return;
    }
    planDialog.close();
    renderPlans();
    comparisonStatus.textContent = (version ? "Saved new version " : "Updated ") + revised.name + ".";
    [...comparisonRows.querySelectorAll("button")].find(button =>
      button.getAttribute("aria-label") === "Edit saved plan " + revised.name)?.focus();
  };


  const comparePanel = document.getElementById("av-plan-compare");
  const compareA = document.getElementById("av-compare-a");
  const compareB = document.getElementById("av-compare-b");
  const compareResults = document.getElementById("av-compare-results");
  const compareRows = document.getElementById("av-compare-rows");
  const compareStatus = document.getElementById("av-compare-status");
  const compareDownload = document.getElementById("av-compare-download");
  const recommendation = document.getElementById("av-compare-recommendation");
  const preferredPlan = document.getElementById("av-compare-preferred");
  const recommendationNote = document.getElementById("av-compare-note");
  const boardFields = {
    church: document.getElementById("av-compare-church"),
    date: document.getElementById("av-compare-date"),
    preparer: document.getElementById("av-compare-preparer"),
  };
  const recommendationKey = "adai-av-board-recommendations-v1";
  const recommendations = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(recommendationKey));
    if (saved && typeof saved === "object") {
      for (const [key, value] of Object.entries(saved)) {
        if (typeof value?.id === "string" && typeof value.note === "string") {
          recommendations.set(key, { id: value.id, note: value.note.slice(0, 240), ...boardDetails(value) });
        }
      }
    }
  } catch {}

  function boardDetails(value) {
    const clean = (text, max) => typeof text === "string" ? text.trim().slice(0, max) : "";
    const date = clean(value.date, 10);
    return {
      church: clean(value.church, 80),
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
      preparer: clean(value.preparer, 80),
    };
  }

  function boardHeader(value) {
    const { church, date, preparer } = boardDetails(value);
    return [
      church && "Church: " + church,
      date && "Board meeting: " + date,
      preparer && "Prepared by: " + preparer,
    ].filter(Boolean);
  }

  function comparisonPairKey(a, b) {
    return JSON.stringify([a.id, b.id].sort());
  }

  function boardRecommendation(data) {
    const plan = [data.a, data.b].find(item => item.id === data.preferredId);
    return {
      headline: plan ? "Recommended plan: " + (plan.id === data.a.id ? "A" : "B") + " - " + plan.name : "",
      note: data.note?.trim().slice(0, 240) ?? "",
    };
  }

  function compareGear(first, second) {
    const identity = item => item.name.trim().replace(/\s+/g, " ").toLowerCase();
    const available = new Map(second.map((item, index) => [index, item]));
    const paired = first.map(a => ({ a, b: null }));
    for (const matchURL of [true, false]) {
      for (const pair of paired) {
        if (pair.b) continue;
        for (const [index, b] of available) {
          if (identity(pair.a) !== identity(b) || (matchURL && pair.a.url !== b.url)) continue;
          pair.b = b;
          available.delete(index);
          break;
        }
      }
    }
    return paired.concat([...available.values()].map(b => ({ a: null, b })));
  }

  const difference = cents => cents === 0 ? "No change" : (cents > 0 ? "+" : "-") + money(Math.abs(cents));

  function comparisonData(a, b) {
    const gear = compareGear(a.items, b.items).map(({ a: left, b: right }) => {
      const changes = [];
      if (!left) changes.push("Added");
      else if (!right) changes.push("Removed");
      else {
        if (left.quantity !== right.quantity) changes.push("Qty " + (right.quantity - left.quantity > 0 ? "+" : "") + (right.quantity - left.quantity));
        if (left.cents !== right.cents) changes.push("Unit " + difference(right.cents - left.cents));
        if (left.url !== right.url) changes.push("Link changed");
      }
      const delta = (right?.subtotal ?? 0) - (left?.subtotal ?? 0);
      return { name: left?.name ?? right.name, left, right, change: changes.length ? [...changes, "Line " + difference(delta)].join("; ") : "No change" };
    });
    const sa = planSummary(a), sb = planSummary(b);
    const labels = [["Gear subtotal","subtotal"],["Nonprofit discount","discount"],["Sales tax","tax"],["Shipping","shipping"],["Final estimated total","total"]];
    const totals = labels.map(([name, key]) => ({
      name,
      a: money(sa[key]) + (key === "tax" && sa.exempt ? " (exempt)" : ""),
      b: money(sb[key]) + (key === "tax" && sb.exempt ? " (exempt)" : ""),
      change: difference(sb[key] - sa[key]),
    }));
    return { a, b, gear, totals };
  }

  function itemDetails(item) {
    return item ? item.quantity + " x " + money(item.cents) + " = " + money(item.subtotal) : "Not included";
  }

  function comparisonPDF(data) {
    const literal = value => String(value).replace(/[·–—]/g, "-").replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, "\\$&");
    const wrap = (value, size) => {
      const lines = [];
      let current = "";
      for (const word of value.split(/\s+/)) {
        if (current && current.length + word.length + 1 > size) { lines.push(current); current = ""; }
        if (word.length > size) {
          if (current) { lines.push(current); current = ""; }
          for (let i = 0; i < word.length; i += size) lines.push(word.slice(i, i + size));
        } else current += (current ? " " : "") + word;
      }
      if (current) lines.push(current);
      return lines;
    };
    function drawApproval(text, ops, y) {
      text("Church board decision", 36, y, 12, true);
      const choiceY = y - 24;
      for (const [label, x] of [["Approved", 36], ["Declined", 144], ["Tabled", 252]]) {
        ops.push("0.10 0.18 0.23 RG " + x + " " + (choiceY - 2) + " 10 10 re S");
        text(label, x + 16, choiceY, 10);
      }
      const lineY = y - 55;
      text("Typed signature", 36, lineY + 2, 10);
      text("Date", 377, lineY + 2, 10);
      ops.push("0.10 0.18 0.23 RG 122 " + lineY + " m 354 " + lineY + " l S");
      ops.push("0.10 0.18 0.23 RG 407 " + lineY + " m 576 " + lineY + " l S");
    }

    const board = boardRecommendation(data);
    const header = boardHeader(data);
    const perPage = header.length ? 4 : board.headline || board.note ? 5 : 6;
    const count = Math.max(1, Math.ceil(data.gear.length / perPage));
    const pages = [];
    let approvalOnSeparatePage = false;
    for (let page = 0; page < count; page++) {
      const ops = [], links = [];
      let approval;
      const text = (content, x, y, size = 9, bold = false) => ops.push(
        "BT /" + (bold ? "F2" : "F1") + " " + size + " Tf 0.10 0.18 0.23 rg 1 0 0 1 " + x + " " + y + " Tm (" + literal(content) + ") Tj ET");
      text("AdAI | Church Technology", 36, 752, 10, true);
      text("AV plan comparison", 36, 721, 23, true);
      let headerY = 700;
      if (page === 0) {
        for (const detail of header) {
          for (const line of wrap(detail, 80)) {
            text(line, 36, headerY, 10, true);
            headerY -= 13;
          }
        }
        if (header.length) headerY -= 9;
      }
      for (const label of ["A: " + data.a.name, "B: " + data.b.name]) {
        for (const line of wrap(label, 75)) {
          text(line, 36, headerY, 10);
          headerY -= 12;
        }
        headerY -= 8;
      }
      let tableY = headerY - 10;
      if (page === 0 && (board.headline || board.note)) {
        let cursor = tableY;
        if (board.headline) {
          for (const line of wrap(board.headline, 76)) {
            text(line, 36, cursor, 10, true);
            cursor -= 12;
          }
        }
        if (board.note) {
          for (const line of wrap((board.headline ? "Why: " : "Board note: ") + board.note, 90)) {
            text(line, 36, cursor, 9);
            cursor -= 12;
          }
        }
        tableY = cursor - 12;
      }
      const xs = [36, 207, 327, 447];
      [["Gear or cost", "Plan A", "Plan B", "Change (A to B)"]].forEach(row =>
        row.forEach((label, i) => text(label, xs[i], tableY, 9, true)));
      let y = tableY - 21;
      for (const row of data.gear.slice(page * perPage, (page + 1) * perPage)) {
        const name = wrap(row.name, 32), change = wrap(row.change, 24);
        name.forEach((line, i) => text(line, xs[0], y - i * 11));
        change.forEach((line, i) => text(line, xs[3], y - i * 11));
        [row.left, row.right].forEach((item, index) => {
          const x = xs[index + 1];
          const details = wrap(itemDetails(item), 23);
          details.forEach((line, i) => text(line, x, y - i * 11, 8));
          if (item?.url && /^https:\/\//i.test(item.url)) {
            const linkY = y - details.length * 11;
            text("Product link", x, linkY, 8, true);
            links.push("<< /Type /Annot /Subtype /Link /Rect [" + x + " " + (linkY - 2) + " " + (x + 56) + " " + (linkY + 9) +
              "] /Border [0 0 0] /A << /S /URI /URI (" + literal(item.url) + ") >> >>");
          }
        });
        y -= Math.max(49, name.length * 11 + 12, change.length * 11 + 12);
        ops.push("0.82 0.87 0.89 RG 36 " + (y + 12) + " m 576 " + (y + 12) + " l S");
      }
      if (!data.gear.length) { text("Neither plan has gear to buy.", 36, y); y -= 26; }
      if (page === count - 1) {
        for (const row of data.totals) {
          const bold = row.name === "Final estimated total";
          [row.name, row.a, row.b, row.change].forEach((value, i) => text(value, xs[i], y, 9, bold));
          y -= 17;
        }
        if (y >= 135) {
          approval = Math.min(y - 16, 160);
          drawApproval(text, ops, approval);
        }
        else approvalOnSeparatePage = true;
      }
      text("USD estimates. Positive changes mean Plan B is higher.", 36, 39, 8);
      pages.push({ ops, links, approval });
    }
    if (approvalOnSeparatePage) {
      const ops = [];
      const text = (content, x, y, size = 9, bold = false) => ops.push(
        "BT /" + (bold ? "F2" : "F1") + " " + size + " Tf 0.10 0.18 0.23 rg 1 0 0 1 " + x + " " + y + " Tm (" + literal(content) + ") Tj ET");
      text("AdAI | Church Technology", 36, 752, 10, true);
      text("AV plan comparison", 36, 721, 23, true);
      let y = 695;
      for (const name of ["A: " + data.a.name, "B: " + data.b.name]) {
        for (const line of wrap(name, 75)) { text(line, 36, y, 10); y -= 13; }
      }
      drawApproval(text, ops, y - 22);
      pages.push({ ops, links: [], approval: y - 22 });
    }
    return assemblePDF(pages.map(({ ops, links, approval }, index) => {
      ops.push("BT /F1 8 Tf 0.10 0.18 0.23 rg 1 0 0 1 503 39 Tm (Page " +
        (index + 1) + " of " + pages.length + ") Tj ET");
      return { stream: ops.join("\n") + "\n", links, approval };
    }));
  }


  const recordsPanel = document.getElementById("av-board-records");
  const recordForm = document.getElementById("av-board-record-form");
  const recordFile = document.getElementById("av-board-record-file");
  const recordDecision = document.getElementById("av-board-record-decision");
  const recordDate = document.getElementById("av-board-record-date");
  const recordSave = document.getElementById("av-board-record-save");
  const recordStatus = document.getElementById("av-board-record-status");
  const recordList = document.getElementById("av-board-record-list");
  const decisions = new Set(["Approved", "Declined", "Tabled"]);
  const maxRecordBytes = 10 * 1024 * 1024;
  let activeRecordPair = "";
  let readVersion = 0;
  let pendingRecord;
  let recordDatabase;
  let pdfLibrary;

  function openRecordDatabase() {
    if (!recordDatabase) {
      recordDatabase = new Promise((resolve, reject) => {
        const request = indexedDB.open("adai-av-board-records", 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore("pdfs", { keyPath: "id" }).createIndex("pair", "pair");
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }).catch(error => {
        recordDatabase = undefined;
        throw error;
      });
    }
    return recordDatabase;
  }

  async function recordsFor(pair) {
    const db = await openRecordDatabase();
    return new Promise((resolve, reject) => {
      const store = db.transaction("pdfs").objectStore("pdfs");
      const request = pair ? store.index("pair").getAll(pair) : store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function keepRecord(record) {
    const db = await openRecordDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("pdfs", "readwrite");
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore("pdfs").add(record);
    });
  }

  function loadPDFLibrary() {
    if (!pdfLibrary) {
      pdfLibrary = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/av-pdf-lib.js?v=1.17.1";
        script.onload = () => window.PDFLib ? resolve(window.PDFLib) : reject(new Error("PDF reader unavailable"));
        script.onerror = () => reject(new Error("PDF reader unavailable"));
        document.head.append(script);
      }).catch(error => {
        pdfLibrary = undefined;
        throw error;
      });
    }
    return pdfLibrary;
  }

  async function readBoardFields(library, bytes) {
    const doc = await library.PDFDocument.load(bytes, { updateMetadata: false });
    const form = doc.getForm();
    const text = name => {
      try { return (form.getTextField(name).getText() ?? "").trim().slice(0, 100); }
      catch { return ""; }
    };
    let selected;
    try {
      const radio = form.getRadioGroup("BoardDecision");
      const marked = radio.acroField.getWidgets().map(widget => widget.getAppearanceState()?.decodeText())
        .filter(option => decisions.has(option));
      selected = marked.length === 1 ? marked[0] : marked.length ? "" : radio.getSelected();
    } catch {}
    return {
      decision: decisions.has(selected) ? selected : "",
      signature: text("BoardSignature"),
      date: text("BoardDate"),
    };
  }

  function renderRecordList(pair) {
    recordList.replaceChildren();
    if (!pair) return;
    recordsFor(pair).then(records => {
      if (pair !== activeRecordPair) return;
      recordList.replaceChildren();
      for (const record of records.sort((a, b) => b.savedAt.localeCompare(a.savedAt))) {
        const row = document.createElement("li");
        const headline = document.createElement("strong");
        headline.textContent = record.decision + " — " + record.filename;
        const details = [record.signature && "Signed by " + record.signature, record.date && "Board date " + record.date,
          "Saved " + new Date(record.savedAt).toLocaleDateString()].filter(Boolean);
        const detail = document.createElement("div");
        detail.textContent = details.join(" · ");
        const download = document.createElement("button");
        download.type = "button";
        download.textContent = "Download signed PDF";
        download.onclick = () => {
          const url = URL.createObjectURL(record.pdf);
          const link = document.createElement("a");
          link.href = url;
          link.download = record.filename;
          document.body.append(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        };
        detail.append(download);
        row.append(headline, detail);
        recordList.append(row);
      }
    }).catch(() => {
      if (pair === activeRecordPair) recordStatus.textContent = "This browser could not open its saved PDFs.";
    });
  }

  function showRecords(pair) {
    if (pair === activeRecordPair) return;
    activeRecordPair = pair;
    readVersion++;
    pendingRecord = null;
    recordForm.reset();
    recordSave.disabled = true;
    recordStatus.textContent = "";
    recordsPanel.hidden = !pair;
    renderRecordList(pair);
  }

  recordFile.onchange = async () => {
    const version = ++readVersion;
    const file = recordFile.files[0];
    pendingRecord = null;
    recordDecision.value = "";
    recordDate.value = "";
    recordSave.disabled = true;
    recordStatus.textContent = "";
    if (!file) return;
    if (file.size > maxRecordBytes) {
      recordStatus.textContent = "Choose a PDF no larger than 10 MB.";
      return;
    }
    recordStatus.textContent = "Reading the completed PDF…";
    try {
      const bytes = await file.arrayBuffer();
      if (!new TextDecoder().decode(bytes.slice(0, 5)).startsWith("%PDF-")) throw new Error("Choose a PDF file.");
      let board = { decision: "", signature: "", date: "" };
      try { board = await readBoardFields(await loadPDFLibrary(), bytes); } catch {}
      if (version !== readVersion) return;
      pendingRecord = { file, ...board };
      recordDecision.value = board.decision;
      recordDate.value = board.date;
      recordSave.disabled = false;
      recordStatus.textContent = board.decision
        ? "Read “" + board.decision + "” from the PDF. Confirm it before keeping this copy."
        : "The decision could not be read from the PDF. Choose the decision shown in the signed copy.";
    } catch (error) {
      if (version === readVersion) recordStatus.textContent = error.message;
    }
  };

  recordForm.onsubmit = async event => {
    event.preventDefault();
    if (!pendingRecord || recordSave.disabled || !decisions.has(recordDecision.value)) return;
    const pair = activeRecordPair;
    const version = readVersion;
    const { file, signature } = pendingRecord;
    const date = recordDate.value.trim();
    const decision = recordDecision.value;
    recordSave.disabled = true;
    try {
      await keepRecord({
        id: crypto.randomUUID(), pair, pdf: file, filename: file.name, decision,
        signature, date, savedAt: new Date().toISOString(),
      });
      if (pair === activeRecordPair) renderRecordList(pair);
      refreshPlanRecords();
      if (version !== readVersion) return;
      recordForm.reset();
      pendingRecord = null;
      recordStatus.textContent = "Signed PDF kept in this browser. Board decision: " + decision + ".";
    } catch {
      if (version !== readVersion) return;
      recordSave.disabled = false;
      recordStatus.textContent = "This browser could not save the PDF. Keep the original file.";
    }
  };

  function renderComparison() {
    const a = plans.find(plan => plan.id === compareA.value);
    const b = plans.find(plan => plan.id === compareB.value);
    const valid = !!a && !!b && a.id !== b.id;
    compareResults.hidden = compareDownload.disabled = recommendation.hidden = !valid;
    preferredPlan.onchange = recommendationNote.oninput = null;
    for (const input of Object.values(boardFields)) input.oninput = null;
    compareStatus.textContent = valid ? "" : "Choose two different saved plans.";
    compareRows.replaceChildren();
    compareDownload.onclick = null;
    showRecords(valid ? comparisonPairKey(a, b) : "");
    if (!valid) return;
    document.getElementById("av-compare-heading-a").textContent = "A · " + a.name;
    document.getElementById("av-compare-heading-b").textContent = "B · " + b.name;
    const data = comparisonData(a, b);
    const key = comparisonPairKey(a, b);
    const saved = recommendations.get(key);
    preferredPlan.replaceChildren(new Option("No recommendation", ""),
      new Option("A · " + a.name, a.id), new Option("B · " + b.name, b.id));
    preferredPlan.value = saved && (saved.id === a.id || saved.id === b.id) ? saved.id : "";
    recommendationNote.value = saved?.note ?? "";
    for (const [field, input] of Object.entries(boardFields)) input.value = saved?.[field] ?? "";
    const details = () => boardDetails(Object.fromEntries(Object.entries(boardFields).map(([field, input]) => [field, input.value])));
    const save = () => {
      recommendations.set(key, { id: preferredPlan.value, note: recommendationNote.value.slice(0, 240), ...details() });
      try { localStorage.setItem(recommendationKey, JSON.stringify(Object.fromEntries(recommendations))); } catch {}
    };
    preferredPlan.onchange = recommendationNote.oninput = save;
    for (const input of Object.values(boardFields)) input.oninput = save;
    const addRow = (name, left, right, change) => {
      const row = document.createElement("tr");
      const heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = name;
      row.append(heading);
      for (const value of [left, right, change]) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      }
      compareRows.append(row);
    };
    for (const row of data.gear) addRow(row.name, itemDetails(row.left), itemDetails(row.right), row.change);
    for (const row of data.totals) addRow(row.name, row.a, row.b, row.change);
    compareDownload.onclick = () => {
      const url = URL.createObjectURL(new Blob([comparisonPDF({ ...data, preferredId: preferredPlan.value, note: recommendationNote.value, ...details() })], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "adai-av-plan-comparison.pdf";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  }

  function refreshComparison() {
    comparePanel.hidden = plans.length < 2;
    for (const [index, select] of [compareA, compareB].entries()) {
      const current = select.value;
      select.replaceChildren(...plans.map(plan => new Option(plan.name + " · " + money(planSummary(plan).total), plan.id)));
      select.value = plans.find(plan => plan.id === current)?.id ?? plans[index]?.id ?? "";
    }
    renderComparison();
  }

  compareA.onchange = compareB.onchange = renderComparison;


  const decisionFilter = document.getElementById("av-plan-decision-filter");
  const dateHeading = document.getElementById("av-plan-date-heading");
  const dateSort = document.getElementById("av-plan-date-sort");
  const filterStatus = document.getElementById("av-plan-filter-status");
  const exportPlanPDF = document.getElementById("av-plan-export-pdf");
  const exportPlanCSV = document.getElementById("av-plan-export-csv");
  let dateDirection = "descending";
  let planRecordCells = new Map();
  let planRecordUrls = [];
  let planRecordRefresh = 0;

  function latestRecordsByPlan(records, planIds) {
    const latest = new Map();
    for (const record of records) {
      let pair;
      try { pair = JSON.parse(record.pair); } catch { continue; }
      if (!Array.isArray(pair) || pair.length !== 2) continue;
      for (const [index, id] of pair.entries()) {
        if (!planIds.has(id)) continue;
        const previous = latest.get(id);
        if (!previous || previous.record.savedAt < record.savedAt) {
          latest.set(id, { record, otherId: pair[1 - index] });
        }
      }
    }
    return latest;
  }


  function decisionDateValue(date) {
    if (!date) return null;
    const stamp = Date.parse(date);
    return Number.isFinite(stamp) ? stamp : null;
  }

  function comparePlanDates(a, b, direction) {
    const left = decisionDateValue(a);
    const right = decisionDateValue(b);
    if (left === null) return right === null ? 0 : 1;
    if (right === null) return -1;
    return (direction === "ascending" ? 1 : -1) * (left - right);
  }

  function applyPlanFilters() {
    const rows = [...planRecordCells.values()].map(([cell]) => cell.closest("tr"));
    rows.sort((a, b) => comparePlanDates(a.dataset.decisionDate, b.dataset.decisionDate, dateDirection));
    const selected = decisionFilter.value;
    let shown = 0;
    for (const row of rows) {
      row.hidden = !!selected && row.dataset.boardDecision !== selected;
      if (!row.hidden) shown++;
    }
    comparisonRows.append(...rows);
    dateHeading.setAttribute("aria-sort", dateDirection);
    dateSort.querySelector("span").textContent = dateDirection === "ascending" ? "↑" : "↓";
    dateSort.setAttribute("aria-label", dateDirection === "ascending"
      ? "Decision date, oldest first. Sort newest first." : "Decision date, newest first. Sort oldest first.");
    exportPlanPDF.disabled = exportPlanCSV.disabled = !shown || rows.some(row => !row.hidden && row.cells[5].textContent === "Loading…");
    filterStatus.textContent = shown ? shown + " of " + rows.length + " plans shown." :
      (rows.length ? "No plans match this filter." : "");
  }


  function visiblePlanRows(body) {
    return [...body.rows].filter(row => !row.hidden).map(row => ({
      name: row.cells[0].textContent.trim(),
      cost: Number(row.dataset.finalCost),
      decision: row.dataset.boardDecision || row.cells[5].textContent.trim(),
      date: row.dataset.decisionDate || "",
    }));
  }

  function filteredPlanCSV(rows) {
    const data = [["Plan", "Final cost (USD)", "Board decision", "Decision date"],
      ...rows.map(row => [row.name, (row.cost / 100).toFixed(2), row.decision, row.date])];
    return data.map(row => row.map((cell, index) => {
      const safe = index !== 1 && /^\s*[=+\-@\t\r\n]/.test(cell) ? "'" + cell : cell;
      return '"' + safe.replaceAll('"', '""') + '"';
    }).join(",")).join("\r\n") + "\r\n";
  }

  function filteredPlanPDF(rows, filter, direction) {
    const literal = value => String(value).replace(/[·–—]/g, "-").replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, "\\  decisionFilter.onchange = applyPlanFilters;");
    const wrap = (value, width) => {
      const lines = [];
      let line = "";
      for (const word of value.split(/\s+/)) {
        if (line && line.length + word.length + 1 > width) { lines.push(line); line = ""; }
        const pieces = word.match(new RegExp(".{1," + width + "}", "g")) ?? [];
        for (const [index, piece] of pieces.entries()) {
          if (index < pieces.length - 1) lines.push(piece);
          else line += (line ? " " : "") + piece;
        }
      }
      if (line) lines.push(line);
      return lines.length ? lines : [""];
    };
    const pages = [];
    const pageSize = 7;
    const count = Math.max(1, Math.ceil(rows.length / pageSize));
    for (let index = 0; index < count; index++) {
      const ops = [];
      const text = (value, x, y, size = 9, bold = false) => ops.push(
        "BT /" + (bold ? "F2" : "F1") + " " + size + " Tf 0.10 0.18 0.23 rg 1 0 0 1 " + x + " " + y + " Tm (" + literal(value) + ") Tj ET");
      text("AdAI | Church Technology", 36, 752, 10, true);
      text("Saved AV plans", 36, 718, 25, true);
      text("Decision filter: " + (filter || "All decisions") + " | Decision date: " +
        (direction === "ascending" ? "oldest first" : "newest first"), 36, 692, 10);
      const xs = [36, 255, 350, 453];
      ops.push("0.92 0.96 0.96 rg 30 650 552 24 re f");
      ["Plan", "Final cost (USD)", "Board decision", "Decision date"].forEach((label, column) =>
        text(label, xs[column], 658, 9, true));
      let y = 632;
      for (const row of rows.slice(index * pageSize, (index + 1) * pageSize)) {
        const columns = [wrap(row.name, 38), [money(row.cost)], wrap(row.decision, 18), wrap(row.date || "Not recorded", 22)];
        columns.forEach((lines, column) => lines.forEach((line, i) => text(line, xs[column], y - i * 12)));
        y -= Math.max(...columns.map(lines => lines.length)) * 12 + 12;
        ops.push("0.82 0.87 0.89 RG 30 " + (y + 10) + " m 582 " + (y + 10) + " l S");
      }
      text("Page " + (index + 1) + " of " + count, 503, 39, 8);
      pages.push({ stream: ops.join("\n") + "\n", links: [] });
    }
    return assemblePDF(pages);
  }

  function downloadFilteredPlans(asPDF) {
    const rows = visiblePlanRows(comparisonRows);
    if (!rows.length) return;
    const file = asPDF
      ? new Blob([filteredPlanPDF(rows, decisionFilter.value, dateDirection)], { type: "application/pdf" })
      : new Blob(["\uFEFF", filteredPlanCSV(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    const filter = decisionFilter.value ? "-" + decisionFilter.value.toLowerCase() : "-all";
    link.download = "adai-saved-av-plans" + filter + (asPDF ? ".pdf" : ".csv");
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  exportPlanPDF.onclick = () => downloadFilteredPlans(true);
  exportPlanCSV.onclick = () => downloadFilteredPlans(false);

  decisionFilter.onchange = applyPlanFilters;
  dateSort.onclick = () => {
    dateDirection = dateDirection === "descending" ? "ascending" : "descending";
    applyPlanFilters();
  };

  async function refreshPlanRecords() {
    const version = ++planRecordRefresh;
    for (const url of planRecordUrls) URL.revokeObjectURL(url);
    planRecordUrls = [];
    if (!planRecordCells.size) { applyPlanFilters(); return; }
    for (const [decision, date, pdf] of planRecordCells.values()) {
      decision.textContent = "Loading…";
      const row = decision.closest("tr");
      row.dataset.boardDecision = "";
      row.dataset.decisionDate = "";
      date.textContent = "—";
      pdf.textContent = "—";
    }
    try {
      const records = await recordsFor();
      if (version !== planRecordRefresh) return;
      const byId = new Map(plans.map(plan => [plan.id, plan]));
      const latest = latestRecordsByPlan(records, byId);
      const urls = new Map();
      for (const [id, [decision, date, pdf]] of planRecordCells) {
        const entry = latest.get(id);
        const row = decision.closest("tr");
        if (!entry) {
          decision.textContent = "Pending";
          row.dataset.boardDecision = "Pending";
          continue;
        }
        const { record, otherId } = entry;
        row.dataset.boardDecision = record.decision;
        row.dataset.decisionDate = record.date || "";
        const label = document.createElement("strong");
        label.textContent = record.decision;
        const context = document.createElement("div");
        context.textContent = "Comparison with " + (byId.get(otherId)?.name ?? "a removed plan");
        decision.replaceChildren(label, context);
        date.textContent = record.date || "Not recorded";
        if (!urls.has(record.id)) {
          const url = URL.createObjectURL(record.pdf);
          planRecordUrls.push(url);
          urls.set(record.id, url);
        }
        const link = document.createElement("a");
        link.href = urls.get(record.id);
        link.download = record.filename;
        link.textContent = "Download signed PDF";
        pdf.replaceChildren(link);
      }
    } catch {
      if (version !== planRecordRefresh) return;
      for (const [decision] of planRecordCells.values()) decision.textContent = "Saved records unavailable";
    }
    applyPlanFilters();
  }

  function renderPlans() {
    comparison.hidden = plans.length === 0;
    refreshComparison();
    comparisonRows.replaceChildren();
    planRecordCells = new Map();
    for (const plan of plans) {
      const row = document.createElement("tr");
      const summary = planSummary(plan);
      row.dataset.finalCost = String(summary.total);
      const position = budgetPosition(summary.total, plan.limit);
      const values = [plan.name, plan.setup, money(summary.total), money(plan.limit),
        position.amount ? money(position.amount) + " " + position.label.toLowerCase() : position.label];
      values.forEach((value, index) => {
        const cell = document.createElement(index === 0 ? "th" : "td");
        if (index === 0) cell.scope = "row";
        cell.textContent = value;
        row.append(cell);
      });
      const recordCells = Array.from({ length: 3 }, () => document.createElement("td"));
      planRecordCells.set(plan.id, recordCells);
      row.append(...recordCells);
      const exports = document.createElement("td");
      const actions = document.createElement("div");
      actions.className = "actions";
      for (const format of ["PDF", "CSV"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = format;
        button.setAttribute("aria-label", "Download " + plan.name + " shopping list as " + format);
        button.onclick = () => downloadShoppingList(plan, format === "PDF");
        actions.append(button);
      }
      exports.append(actions);
      const management = document.createElement("td");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove saved plan " + plan.name);
      remove.onclick = () => {
        if (!confirm("Remove the saved plan “" + plan.name + "” from this browser?")) return;
        if (!storePlans(plans.filter(item => item.id !== plan.id))) {
          comparisonStatus.textContent = "Could not remove the saved plan.";
          return;
        }
        renderPlans();
        comparisonStatus.textContent = "Removed " + plan.name + ".";
      };
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Edit";
      edit.setAttribute("aria-label", "Edit saved plan " + plan.name);
      edit.onclick = () => openPlanEditor(plan);
      management.append(edit, remove);
      row.append(exports, management);
      comparisonRows.append(row);
    }
    refreshPlanRecords();
  }

  for (const kit of kits) {
    const form = kit.querySelector("[data-av-save-plan]");
    const status = form.querySelector("[data-av-plan-status]");
    form.onsubmit = event => {
      event.preventDefault();
      const name = new FormData(form).get("planName").trim();
      if (!name || name.length > 70) {
        status.textContent = "Enter a plan name up to 70 characters.";
        return;
      }
      const plan = { ...snapshot(kit, name), id: crypto.randomUUID() };
      if (!storePlans([...plans, plan])) {
        status.textContent = "This browser could not save the plan. You can still download the shopping list.";
        return;
      }
      renderPlans();
      form.reset();
      status.textContent = "Saved " + name + ". See Compare saved AV plans below.";
    };
    form.hidden = false;
  }
  renderPlans();

  controls.hidden = false;
})();
