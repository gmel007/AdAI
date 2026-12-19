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


  function shoppingList(kit) {
    const heading = kit.querySelector("h5").textContent.trim();
    const rows = [["Gear", "Quantity", "Unit price (USD)", "Line total (USD)", "Product link"]];
    let total = 0;
    for (const input of kit.querySelectorAll("[data-av-item]")) {
      if (input.checked) continue;
      const { cents, quantity, subtotal } = rowCost(input);
      if (!quantity) continue;
      const item = input.closest(".av-budget-item");
      const link = item.querySelector("a");
      const name = (link?.textContent ?? item.querySelector("span").textContent.replace(/ · \$[\d,.]+$/, "")).trim();
      rows.push([name, String(quantity), (cents / 100).toFixed(2), (subtotal / 100).toFixed(2), link?.href ?? ""]);
      total += subtotal;
    }
    rows.push(["Estimated total", "", "", (total / 100).toFixed(2), ""]);
    rows.push(["Setup: " + heading, "", "", "", ""]);
    rows.push(["Prices are estimates before tax, shipping, installation, or licensing. Allowances have no product link.", "", "", "", ""]);
    return rows.map(row => row.map(cell => '"' + cell.replaceAll('"', '""') + '"').join(",")).join("\r\n") + "\r\n";
  }

  function downloadShoppingList(kit) {
    const budget = kit.querySelector("h5").textContent.match(/\$([\d,]+)/)?.[1].replaceAll(",", "");
    const file = new Blob(["\uFEFF", shoppingList(kit)], { type: "text/csv;charset=utf-8" });
    const objectURL = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = objectURL;
    link.download = "adai-av-shopping-list" + (budget ? "-under-" + budget : "") + ".csv";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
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
  }
  controls.hidden = false;
})();
