export const templates = {
  announcement: ({ event, details, audience, format }) => `Write a church announcement for ${audience}.

Announcement: ${event}
Details to preserve:
${details}
Format: ${format}

Use a warm, clear tone and match the length to the format. Make the reader’s next step easy to find. Keep all supplied dates, times, locations, and signup instructions accurate. Flag any essential missing details for me to confirm.`,
  discussion: ({ topic, audience, goal, count }) => `Prepare ${count} open-ended discussion questions for ${audience}.

Bible passage or topic: ${topic}
Focus: ${goal || "Help the group understand the main idea and consider a practical response."}

Begin with a question that helps people observe the material, then move toward interpretation and practical application. Use plain language and leave room for people to work out their own answers. Where relevant, cite specific verses I can check and flag claims that need a source.`,
  agenda: ({ meeting, minutes, topics, priority }) => `Draft a ${minutes} agenda for this meeting: ${meeting}.

Topics and decisions:
${topics}
Time-sensitive items: ${priority || "No additional priorities supplied."}

Leave time for opening prayer and a closing action review. Allocate time to each item so the total fits the meeting. Label each item as an update, discussion, or decision based on the details provided. Include blank spaces for action owners and deadlines, and list any questions I need to resolve before the meeting.`,
};

const form = typeof document === "undefined" ? null : document.querySelector("#prompt-form");
if (form) {
  const task = document.querySelector("#prompt-task");
  const output = document.querySelector("#finished-prompt");
  const build = form.querySelector("button[type=submit]");
  const copy = document.querySelector("#copy-finished-prompt");
  const status = document.querySelector("#prompt-status");

  function resetOutput() {
    output.value = "";
    copy.disabled = true;
    status.textContent = "";
  }

  task.addEventListener("change", () => {
    for (const group of form.querySelectorAll("[data-prompt-fields]")) {
      group.disabled = group.hidden = group.dataset.promptFields !== task.value;
    }
    resetOutput();
  });
  form.addEventListener("input", resetOutput);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const values = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
    const missing = [...form.querySelectorAll("[required]")].find(field =>
      !field.closest("fieldset").disabled && !field.value.trim());
    if (missing) {
      status.textContent = "Fill in the required details to build your prompt.";
      missing.focus();
      return;
    }
    output.value = templates[task.value](values);
    copy.disabled = false;
    status.textContent = "Prompt ready to copy.";
  });
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(output.value);
      status.textContent = "Prompt copied.";
    } catch {
      output.focus();
      output.select();
      status.textContent = "Prompt selected. Use your device’s copy command.";
    }
  });
  build.disabled = false;
}
