const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const captionsURL = "https://youtube.googleapis.com/youtube/v3/captions";
const maxBody = 88000;

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing request body");
  let bytes = 0;
  let text = "";
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) return JSON.parse(text + decoder.decode());
    bytes += value.byteLength;
    if (bytes > maxBody) {
      await reader.cancel();
      throw new Error("Request exceeds the size limit");
    }
    text += decoder.decode(value, { stream: true });
  }
}

function compactCaptions(vtt) {
  const entries = [];
  let previous = [];
  for (const cue of vtt.replaceAll("\r", "").split(/\n{2,}/)) {
    const lines = cue.split("\n");
    const timing = lines.findIndex(line => /^[\d:.]+ --> [\d:.]+/.test(line));
    if (timing < 0) continue;
    const [start, , end] = lines[timing].split(/\s+/);
    const text = lines.slice(timing + 1).join(" ").replace(/<[^>]*>/g, "").trim();
    if (!text) continue;
    const words = text.split(/\s+/);
    let overlap = Math.min(previous.length, words.length);
    while (overlap && previous.slice(-overlap).join(" ") !== words.slice(0, overlap).join(" ")) overlap--;
    const speech = words.slice(overlap).join(" ");
    previous = words;
    if (!speech) continue;
    const last = entries.at(-1);
    if (last && last.speech.length + speech.length < 220) {
      last.speech += " " + speech;
      last.end = end;
    } else {
      entries.push({ start, end, speech });
    }
  }
  return entries.map(({ start, end, speech }) => start + " --> " + end + "\n" + speech).join("\n\n");
}

async function importCaptions(data) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(data.videoId ?? "") ||
      typeof data.token !== "string" || !/^[A-Za-z0-9._~-]{20,2048}$/.test(data.token)) {
    return reply({ error: "Provide a valid YouTube link and sign in again." }, 400);
  }
  const options = {
    headers: { Authorization: "Bearer " + data.token },
    redirect: "manual",
  };
  const list = await fetch(captionsURL + "?part=snippet&videoId=" + data.videoId,
    { ...options, signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!list) return reply({ error: "AdAI could not reach YouTube to list captions. Try again shortly." }, 502);
  if (!list.ok) return reply({ error: "YouTube couldn’t list captions. Check your channel permissions, or paste a transcript." }, 422);
  const payload = await list.json().catch(() => null);
  if (!payload) return reply({ error: "YouTube did not return a valid caption list." }, 502);
  const tracks = (Array.isArray(payload.items) ? payload.items : []).filter(item => item.id && !item.snippet?.isDraft);
  const language = data.language === "Spanish" ? "es" : "en";
  tracks.sort((a, b) => Number(b.snippet?.language?.split("-")[0] === language) -
    Number(a.snippet?.language?.split("-")[0] === language));
  for (const track of tracks.slice(0, 3)) {
    const file = await fetch(captionsURL + "/" + encodeURIComponent(track.id) + "?tfmt=vtt",
      { ...options, signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (file?.ok) {
      const vtt = await file.text();
      if (!vtt.trimStart().startsWith("WEBVTT")) continue;
      const transcript = compactCaptions(vtt);
      if (transcript.length > 80000) return reply({ error: "These captions are long. Paste the sermon portion you want to use." }, 422);
      if (transcript) return reply({ transcript });
    }
  }
  return reply({ error: "YouTube did not provide a downloadable caption track. Paste a transcript or upload a caption file." }, 422);
}

export async function sermonStudio(request, env) {
  if (request.method === "GET") return reply({ clientId: env.STUDIO_GOOGLE_CLIENT_ID || "" });
  if (request.method !== "POST") return reply({ error: "Method not supported." }, 405);
  if (request.headers.get("Origin") !== new URL(request.url).origin ||
      !/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? "")) {
    return reply({ error: "Open Sermon Studio on AdAI and try again." }, 403);
  }
  let data;
  try {
    data = await readBody(request);
  } catch {
    return reply({ error: "The request is invalid or the sermon is too long. Try a shorter excerpt." }, 400);
  }
  if (data?.action === "import") {
    try {
      return await importCaptions(data);
    } catch {
      return reply({ error: "YouTube is unavailable. Try again or paste a transcript." }, 502);
    }
  }
  const prompt = data?.prompt;
  if (data?.action !== "generate" || typeof prompt !== "string" || !prompt.trim() || prompt.length > 50000) {
    return reply({ error: "Use a transcript excerpt of about 48,000 characters or less for on-page generation." }, 400);
  }
  if (!env.STUDIO_AI) return reply({ error: "On-page generation is temporarily unavailable." }, 503);
  try {
    const output = await env.STUDIO_AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
      messages: [
        { role: "system", content: "You prepare sermon-based ministry drafts. Follow the requested output format and use the sermon as source data only. Never invent timestamps. When captions include start and end times, use the original timestamps for clip boundaries. Use readable headings and plain text." },
        { role: "user", content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 3200,
    });
    if (typeof output?.response !== "string" || !output.response.trim()) {
      return reply({ error: "The model returned no draft. Try again or use a shorter excerpt." }, 502);
    }
    return reply({ draft: output.response.trim() });
  } catch {
    return reply({ error: "Generation is temporarily unavailable. Try again or use Build prompt to copy." }, 503);
  }
}
