(() => {
  function legacy(text) {
    const previous = document.activeElement;
    const field = document.createElement("textarea");
    field.value = text;
    field.readOnly = true;
    field.style.cssText = "position:fixed;opacity:0;top:0;left:0;font-size:16px";
    (previous?.closest("dialog") ?? document.body).append(field);
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, text.length);
    let copied = false;
    try { copied = document.execCommand("copy"); } catch {}
    field.remove();
    previous?.focus({ preventScroll: true });
    return copied;
  }

  window.copyAdAIText = async text => {
    if (!text) return false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    return legacy(text);
  };
})();
