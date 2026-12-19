document.addEventListener("click", async event => {
    const button = event.target.closest("[data-copy-start]");
    if (!button) return;
    const target = document.getElementById(button.dataset.copyStart);
    const feedback = button.nextElementSibling;
    try {
      if (!await window.copyAdAIText(target.textContent.trim())) throw new Error("Clipboard unavailable");
      feedback.textContent = "Copied ✓";
    } catch {
      feedback.textContent = "Select and copy the prompt above.";
    }
});
