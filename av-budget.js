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
    const defaults = { cents: Number(input.dataset.price), quantity: 1 };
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
      kit.querySelector("[data-av-total]").textContent = money(spend);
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

  function shoppingList(kit) {
    const items = shoppingItems(kit);
    const rows = [["Gear", "Quantity", "Unit price (USD)", "Line total (USD)", "Product link"]];
    for (const {name, quantity, cents, subtotal, url} of items) {
      rows.push([name, String(quantity), (cents / 100).toFixed(2), (subtotal / 100).toFixed(2), url]);
    }
    const total = items.reduce((sum, item) => sum + item.subtotal, 0);
    rows.push(["Estimated total", "", "", (total / 100).toFixed(2), ""]);
    rows.push(["Setup: " + kit.querySelector("h5").textContent.trim(), "", "", "", ""]);
    rows.push(["Prices are estimates before tax, shipping, installation, or licensing. Allowances have no product link.", "", "", "", ""]);
    return rows.map(row => row.map(cell => '"' + cell.replaceAll('"', '""') + '"').join(",")).join("\r\n") + "\r\n";
  }

  function downloadShoppingList(kit, pdf = false) {
    const heading = kit.querySelector("h5").textContent.trim();
    const budget = heading.match(/\$([\d,]+)/)?.[1].replaceAll(",", "");
    const file = pdf
      ? new Blob([buildShoppingPDF(heading, shoppingItems(kit))], { type: "application/pdf" })
      : new Blob(["\uFEFF", shoppingList(kit)], { type: "text/csv;charset=utf-8" });
    const objectURL = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = objectURL;
    link.download = "adai-av-shopping-list" + (budget ? "-under-" + budget : "") + (pdf ? ".pdf" : ".csv");
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
  }

  function buildShoppingPDF(heading, items) {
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
    const total = items.reduce((sum, item) => sum + item.subtotal, 0);
    text("Estimated total (USD)", 290, y - 10, 12, "F2");
    text(money(total), 424, y - 10, 12, "F2");
    text("Prices are estimates before tax, shipping, installation, and licensing.", 42, y - 40, 9);
    text("Items marked as already owned are excluded. Budget allowances may have no product link.", 42, y - 54, 9);

    const stream = operations.join("\n") + "\n";
    const refs = links.map((_, index) => (index + 7) + " 0 R").join(" ");
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R /Annots [" + refs + "] >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
      "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream",
      ...links,
    ];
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

  for (const input of checks) {
    input.closest("label").hidden = false;
    input.addEventListener("change", () => {
      if (input.checked) owned.add(input.dataset.avItem);
      else owned.delete(input.dataset.avItem);
      update();
    });
  }
  reset.addEventListener("click", () => {
    owned.clear();
    update();
  });
  for (const kit of kits) {
    for (const input of kit.querySelectorAll("[data-av-item]")) addCostControls(kit, input);
  }
  render();
  for (const kit of kits) {
    kit.querySelector("[data-av-original]").hidden = true;
    kit.querySelector("[data-av-result]").hidden = false;
    const download = kit.querySelector("[data-av-download]");
    download.addEventListener("click", () => downloadShoppingList(kit));
    download.hidden = false;
    const pdf = kit.querySelector("[data-av-download-pdf]");
    pdf.addEventListener("click", () => downloadShoppingList(kit, true));
    pdf.hidden = false;
  }
  controls.hidden = false;
})();
