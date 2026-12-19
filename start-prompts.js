for (const button of document.querySelectorAll("[data-copy-start]")) {
  button.onclick = async () => {
    const target = document.getElementById(button.dataset.copyStart);
    const feedback = button.nextElementSibling;
    try {
      if (!await window.copyAdAIText(target.textContent.trim())) throw new Error("Clipboard unavailable");
      feedback.textContent = "Copied ✓";
    } catch {
      feedback.textContent = "Select and copy the prompt above.";
    }
  };
}
