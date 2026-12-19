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
  }
  controls.hidden = false;
})();
