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
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved)) for (const id of saved) if (gearIds.has(id)) owned.add(id);
  } catch {}

  function render() {
    for (const input of checks) input.checked = owned.has(input.dataset.avItem);
    for (const kit of kits) {
      let spend = 0;
      let saved = 0;
      for (const input of kit.querySelectorAll("[data-av-item]")) {
        const cents = Number(input.dataset.price);
        if (input.checked) saved += cents;
        else spend += cents;
      }
      kit.querySelector("[data-av-total]").textContent = money(spend);
      kit.querySelector("[data-av-savings]").textContent = money(saved) + " covered by gear you already have";
    }
  }


  function shoppingList(kit) {
    const heading = kit.querySelector("h5").textContent.trim();
    const rows = [["Gear", "Estimated price (USD)", "Product link"]];
    let total = 0;
    for (const input of kit.querySelectorAll("[data-av-item]")) {
      if (input.checked) continue;
      const cents = Number(input.dataset.price);
      const item = input.closest(".av-budget-item");
      const link = item.querySelector("a");
      const name = (link?.textContent ?? item.querySelector("span").textContent.replace(/ · \$[\d,.]+$/, "")).trim();
      rows.push([name, (cents / 100).toFixed(2), link?.href ?? ""]);
      total += cents;
    }
    rows.push(["Estimated total", (total / 100).toFixed(2), ""]);
    rows.push(["Setup: " + heading, "", ""]);
    rows.push(["Prices are estimates before tax, shipping, installation, or licensing. Allowances have no product link.", "", ""]);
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
