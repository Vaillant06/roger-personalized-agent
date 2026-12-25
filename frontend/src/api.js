async function requestJson(url, options = {}) {
  const resp = await fetch(url, options);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.detail || `Request failed (${resp.status})`);
  }
  return data;
}

export const api = {
  health: () => requestJson("/api/health"),
  getProfile: () => requestJson("/api/profile"),
  updateProfile: (payload) =>
    requestJson("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  deleteUploads: () => requestJson("/api/uploads", { method: "DELETE" }),
  listChats: () => requestJson("/api/chats"),
  createChat: (title = "New Chat") =>
    requestJson("/api/chats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }),
  renameChat: (chatId, title) =>
    requestJson(`/api/chats/${chatId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }),
  deleteChat: (chatId) =>
    requestJson(`/api/chats/${chatId}`, { method: "DELETE" }),
  getMessages: (chatId) => requestJson(`/api/chats/${chatId}/messages`),
  uploadFile: async (file, temporary = false) => {
    const form = new FormData();
    form.append("file", file);
    form.append("temporary", temporary ? "true" : "false");
    return requestJson("/api/upload", { method: "POST", body: form });
  },
};

export async function streamChat({ payload, signal, onEvent }) {
  const resp = await fetch("/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!resp.ok) {
    const data = await resp.json().catch(() => ({}));
    throw new Error(data.detail || `Stream failed (${resp.status})`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const part of parts) {
      if (!part.trim()) continue;
      let eventType = "message";
      let dataLine = "";
      for (const line of part.split("\n")) {
        if (line.startsWith("event: ")) {
          eventType = line.slice(7).trim();
        } else if (line.startsWith("data: ")) {
          dataLine += line.slice(6);
        }
      }
      if (dataLine) {
        onEvent(eventType, JSON.parse(dataLine));
      }
    }
  }
}
