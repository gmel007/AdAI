for (const button of document.querySelectorAll("[data-copy-start]")) {
  button.onclick = async () => {
    const target = document.getElementById(button.dataset.copyStart);
    const feedback = button.nextElementSibling;
    try {
      await navigator.clipboard.writeText(target.textContent.trim());
      feedback.textContent = "Copied ✓";
    } catch {
      feedback.textContent = "Select and copy the prompt above.";
    }
  };
}
