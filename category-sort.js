const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

function sortValue(cell, kind) {
  const label = cell.textContent.trim();
  if (kind === "price") {
    if (/^(Free|No processing cost)/i.test(label)) return 0;
    const amounts = [...label.matchAll(/\$([\d,]+(?:\.\d+)?)(?:\s*\/(month|mo\b|year))?/gi)];
    if (!amounts.length) return null;
    if (/^OBS \$0\./i.test(label) && amounts.length > 1) return Number(amounts[1][1].replaceAll(",", ""));
    return Math.min(...amounts.map(([, value, period]) =>
      Number(value.replaceAll(",", "")) * (/^mo/i.test(period ?? "") ? 12 : 1)));
  }
  if (kind === "effort") return ["Low", "Low to medium", "Medium", "High"].indexOf(label);
  if (kind === "source") return cell.querySelector("a")?.hostname ?? null;
  return label;
}

for (const header of document.querySelectorAll("th[data-sort-column]")) {
  const button = header.querySelector("button");
  const arrow = button.querySelector("span");
  const table = header.closest("table");
  const body = table.tBodies[0];
  const kind = header.dataset.sortColumn;
  const index = header.cellIndex;
  button.onclick = () => {
    const reverse = header.getAttribute("aria-sort") === "ascending";
    const direction = reverse ? -1 : 1;
    const rows = [...body.rows];
    rows.sort((a, b) => {
      const first = sortValue(a.cells[index], kind);
      const second = sortValue(b.cells[index], kind);
      if (first === null) return second === null ? 0 : 1;
      if (second === null) return -1;
      return direction * (typeof first === "number" ? first - second : collator.compare(first, second));
    });
    body.append(...rows);
    for (const other of table.querySelectorAll("th[data-sort-column]")) {
      other.removeAttribute("aria-sort");
      other.querySelector("span").textContent = "↕";
    }
    header.setAttribute("aria-sort", reverse ? "descending" : "ascending");
    arrow.textContent = reverse ? "↓" : "↑";
  };
}
