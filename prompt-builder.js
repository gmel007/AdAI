import { setupPromptCatalog } from "./prompt-catalog-ui.js?v=layout2";

export const templates = {
  announcement: ({ event, details, audience, format }) => `Write a church announcement for ${audience}.

Announcement: ${event}
Details to preserve:
${details}
Format: ${format}

Use a warm, clear tone and match the length to the format.${format === "Website" ? " Provide a short headline and scannable event details." : ""} Make the reader’s next step easy to find. Keep all supplied dates, times, locations, and signup instructions accurate. Flag any essential missing details for me to confirm.`,
  discussion: ({ topic, audience, goal, count }) => `Prepare ${count} open-ended discussion questions for ${audience}.

Bible passage or topic: ${topic}
Focus: ${goal || "Help the group understand the main idea and consider a practical response."}

Begin with a question that helps people observe the material, then move toward interpretation and practical application. Use plain language and leave room for people to work out their own answers. Where relevant, cite specific verses I can check and flag claims that need a source.`,
  agenda: ({ meeting, minutes, topics, priority }) => `Draft a ${minutes} agenda for this meeting: ${meeting}.

Topics and decisions:
${topics}
Time-sensitive items: ${priority || "No additional priorities supplied."}

Leave time for opening prayer and a closing action review. Allocate time to each item so the total fits the meeting. Label each item as an update, discussion, or decision based on the details provided. Include blank spaces for action owners and deadlines, and list any questions I need to resolve before the meeting.`,
  sermon: ({ passage, audience, focus = "Not specified" }) => `Help me prepare to preach on ${passage} for ${audience}.
Preparation focus: ${focus || "Not specified"}
Follow Haddon Robinson’s Biblical Preaching.
1. Study the passage in its literary and historical context. Tie observations to verses and flag claims I should verify.
2. Identify its subject (what the writer is talking about) and complement (what the writer says about it). Combine them into one exegetical idea and show how the passage supports it.
3. Restate that idea in one sentence for this congregation and name the response I hope for.
4. Suggest a structure that develops that one idea and purpose. Identify where listeners need explanation, evidence, or application. Tie the application to the passage.`,
  lesson: ({ topic, audience, time }) => `Plan a ${time} Bible study on ${topic} for ${audience}.
Include an opening activity, time to read the passage, a guided discussion, and one practical application. Give each part an estimated duration. Keep the format easy to lead and identify claims or Bible references I should check.`,
  outreach: ({ event, audience, details = "Not specified" }) => `Create a practical outreach plan for ${event} that serves ${audience}.
Known constraints: ${details || "Not specified"}
Suggest preparation steps, materials, volunteer roles, a day-of schedule, and follow-up. Flag missing decisions instead of guessing dates, costs, or commitments.`,
  volunteer: ({ role, commitment, signup }) => `Write a warm invitation to volunteer for ${role}.
Responsibilities and commitment: ${commitment}
Signup instructions: ${signup}
Explain why the role matters, what a volunteer can expect, and the next step. Keep the ask clear and easy to decline. Use only the signup details provided.`,
};

const form = typeof document === "undefined" ? null : document.querySelector("#prompt-form");
if (form) {
  const task = document.querySelector("#prompt-task");
  const output = document.querySelector("#finished-prompt");
  const build = form.querySelector("button[type=submit]");
  const copy = document.querySelector("#copy-finished-prompt");
  const status = document.querySelector("#prompt-status");

  const catalog = setupPromptCatalog(form, task, templates);

  function resetOutput() {
    output.value = "";
    copy.disabled = true;
    status.textContent = "";
  }

  task.addEventListener("change", () => {
    for (const group of form.querySelectorAll("[data-prompt-fields]")) {
      group.disabled = group.hidden = !catalog.selectGroup(group);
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
    output.value = catalog.build(values);
    copy.disabled = false;
    status.textContent = "Prompt ready to copy.";
  });
  copy.addEventListener("click", async () => {
    try {
      if (!await window.copyAdAIText(output.value)) throw new Error("Clipboard unavailable");
      status.textContent = "Copied ✓";
    } catch {
      output.focus();
      output.select();
      status.textContent = "Prompt selected. Use your device’s copy command.";
    }
  });
  build.disabled = false;
}
