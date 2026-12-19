for (const header of document.querySelectorAll("th[data-sort-category]")) {
  const button = header.querySelector("button");
  const arrow = button.querySelector("span");
  const body = header.closest("table").tBodies[0];
  const collator = new Intl.Collator(undefined, { sensitivity: "base" });
  button.onclick = () => {
    const reverse = header.getAttribute("aria-sort") === "ascending";
    const direction = reverse ? -1 : 1;
    const rows = [...body.rows];
    rows.sort((a, b) => direction * collator.compare(a.cells[0].textContent.trim(), b.cells[0].textContent.trim()));
    body.append(...rows);
    header.setAttribute("aria-sort", reverse ? "descending" : "ascending");
    button.setAttribute("aria-label", reverse ? "Sort by category A to Z" : "Sort by category Z to A");
    arrow.textContent = reverse ? "↓" : "↑";
  };
}
