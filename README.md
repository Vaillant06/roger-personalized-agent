# Roger — Personalized Local AI Agent

## 1. What Roger Is, What It Can Do & How It Helps

**Roger** is a self-hosted, local AI chat web application powered by **Ollama** (`qwen2.5-coder:3b` and `qwen2.5vl:3b`), a **FastAPI** backend, a **SQLite** database, and a responsive **React** frontend — running inside a Docker container with **no API keys, no subscriptions, and no usage credits**.

### What It Can Do

- **Smart Auto Model Routing:**
  - Automatically routes **coding, general conversation, and text PDFs** to `qwen2.5-coder:3b`.
  - Automatically routes **images, screenshots, and scanned PDFs** to `qwen2.5vl:3b`.
  - Includes a manual model selector (`Auto`, `qwen2.5vl:3b`, `qwen2.5-coder:3b`) with usage hints.
- **Coding Assistance:** Explains syntax, writes functions, debugs snippets, and formats replies with syntax-highlighted code blocks and one-click copy buttons.
- **PDF & Image Understanding:** Extracts text from uploaded PDFs via `pymupdf` (or renders scanned PDF pages as PNGs for vision analysis) and inspects uploaded images.
- **Live Web Search & Automatic URL Reading:**
  - When online and **Web Search** is toggled ON, searches the web for up-to-date answers and shows clickable sources.
  - Automatically detects pasted `http://` / `https://` URLs and reads page text as context.
  - Falls back cleanly to local knowledge when offline.
- **Saved Chats & Temporary Chat:**
  - Persists conversations in SQLite (`data/chats.db`) with auto-generated titles, **Rename** / **Delete** options, and stored attachments kept separately in `uploads/`.
  - **Temporary Chat** mode runs statelessly in memory and clears on refresh.
- **Personalization & UI Controls:**
  - Set how Roger should address you and add an **"About you"** description so replies match your workflow.
  - Clear stored uploaded PDFs/images anytime from the Personalization modal.
  - Dark mode & Light mode, collapsible sidebar, live elapsed timer, live agent status, token count per reply, Pause/Stop button mid-generation, and responsive mobile + desktop layout.

### How It Helps

- Keeps your code, PDFs, screenshots, and chat history **private on your own machine**.
- Works **completely free** with zero token fees or rate limits.
- Bridges offline privacy with optional live website access whenever you need current information.

---

## 2. How to Set Up & Use

### Prerequisites

1. **Ollama** installed and running on the host machine (`http://127.0.0.1:11434`):
   ```bash
   systemctl --user enable --now ollama.service
   ```
2. **Pull the two required models:**
   ```bash
   ollama pull qwen2.5-coder:3b
   ollama pull qwen2.5vl:3b
   ```
3. **Docker** and **Docker Compose** installed.

### Start Roger

From the project root (`/home/sreenath/Sree/Projects/roger-personalized-agent`):

```bash
docker compose up -d --build
```

- **Laptop browser:** Open `http://localhost:8010`
- **Mobile browser (same Wi-Fi):** Find your laptop's LAN IP (`hostname -I`) and open `http://<your-laptop-ip>:8010`

### Useful Docker Commands

```bash
docker compose ps          # Check container status
docker compose logs -f     # View live logs
docker compose restart     # Restart container
docker compose down        # Stop and remove container (data/ and uploads/ are kept)
```

### Quick Usage Guide

1. **Personalize Roger:** Click your username at the bottom of the left sidebar to set your name, describe yourself, or delete stored uploads.
2. **Chat & Continue:** Click **New Chat** or pick any conversation under **Recents** to continue where you left off. Use the `⋮` menu on a chat to rename or delete it.
3. **Upload Files:** Click **`+`** in the typing bar to attach an image or PDF.
4. **Live Web / URLs:** Leave the **Web Search** switch ON for live queries or paste a URL directly into your message.
5. **Temporary Chat:** Click **Temporary Chat** at the top right for an unsaved session that clears on refresh.
6. **Stop Generation:** Click the orange **Pause** button (which replaces **Send** while Roger is responding) to stop immediately.

---

## 3. About the User

<!-- Write a short description about yourself, your background, and how you want Roger to help you. -->

- **Name:** *SREENATH*
- **Role / Background:** *B.tech IT Student at SSN College of Engineering, Chennai*
- **Purpose of building Roger:** *I started to build Roger in order to understand how local llm models work and make the most of it for my self-improvement*
