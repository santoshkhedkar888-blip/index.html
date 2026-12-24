import { createServer } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";
import { createCanvas, joinSession } from "@microsoft/copilot-sdk/extension";
import manifest from "./extension.json" with { type: "json" };

const servers = new Map();
const states = new Map();
const clients = new Map();
const locks = new Map();

const emptyState = () => ({
  todo: [],
  doing: [],
  done: [],
});

function stateDirectory(sessionId, workspacePath) {
  if (workspacePath) return join(workspacePath, "files");
  const copilotHome = process.env.COPILOT_HOME || join(homedir(), ".copilot");
  return join(copilotHome, "session-state", sessionId, "files");
}

function statePath(sessionId, workspacePath) {
  return join(stateDirectory(sessionId, workspacePath), "design-board.json");
}

async function loadState(sessionId, workspacePath) {
  if (states.has(sessionId)) return states.get(sessionId);
  try {
    const raw = await readFile(statePath(sessionId, workspacePath), "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && ["todo", "doing", "done"].every((column) => Array.isArray(parsed[column]))) {
      states.set(sessionId, parsed);
      return parsed;
    }
    throw new Error("The design board state file is invalid.");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  const state = emptyState();
  states.set(sessionId, state);
  return state;
}

async function saveState(sessionId, workspacePath, state) {
  const directory = stateDirectory(sessionId, workspacePath);
  await mkdir(directory, { recursive: true });
  const target = statePath(sessionId, workspacePath);
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporary, JSON.stringify(state, null, 2), "utf8");
  await rename(temporary, target);
  states.set(sessionId, state);
  for (const response of clients.get(sessionId) ?? []) {
    if (!response.destroyed) response.write(`data: ${JSON.stringify(state)}\n\n`);
  }
}

async function mutateState(sessionId, workspacePath, mutation) {
  const previous = locks.get(sessionId) ?? Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  locks.set(sessionId, previous.catch(() => {}).then(() => current));
  await previous.catch(() => {});
  try {
    const currentState = await loadState(sessionId, workspacePath);
    const nextState = JSON.parse(JSON.stringify(currentState));
    const result = await mutation(nextState);
    await saveState(sessionId, workspacePath, nextState);
    return result;
  } finally {
    release();
  }
}

function renderHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#ffffff">
  <title>Design Board</title>
  <style>
    :root { --status-bar-color: var(--background-color-default, #ffffff); }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: var(--background-color-default, #ffffff);
      color: var(--text-color-default, #1f2328);
      font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
      font-size: var(--text-body-medium, 14px);
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 56px;
      padding: 12px 20px;
      border-bottom: 1px solid var(--border-color-default, #d0d7de);
    }
    h1 { margin: 0; font-size: var(--text-title-large, 22px); }
    button, input {
      font: inherit;
    }
    button {
      border: 1px solid var(--border-color-default, #d0d7de);
      border-radius: 6px;
      background: var(--background-color-default, #ffffff);
      color: var(--text-color-default, #1f2328);
      padding: 7px 10px;
      cursor: pointer;
    }
    button.primary {
      background: var(--button-primary-bg, #0969da);
      border-color: var(--button-primary-border, #0969da);
      color: var(--color-white, #ffffff);
    }
    main {
      display: grid;
      grid-template-columns: repeat(3, minmax(220px, 1fr));
      gap: 12px;
      padding: 16px;
      overflow-x: auto;
    }
    .column {
      min-height: calc(100vh - 88px);
      border: 1px solid var(--border-color-default, #d0d7de);
      border-radius: 8px;
      background: var(--background-color-subtle, #f6f8fa);
      padding: 10px;
    }
    .column.drag-over { outline: 2px solid var(--color-focus-outline, #0969da); }
    .column-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
      font-weight: var(--font-weight-semibold, 600);
    }
    .count {
      color: var(--text-color-muted, #656d76);
      font-size: 12px;
    }
    .card {
      margin: 8px 0;
      padding: 12px;
      border: 1px solid var(--border-color-default, #d0d7de);
      border-radius: 6px;
      background: var(--background-color-default, #ffffff);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
      cursor: grab;
    }
    .card:active { cursor: grabbing; }
    .card-actions {
      display: flex;
      justify-content: flex-end;
      margin-top: 8px;
    }
    .card-actions button { padding: 3px 7px; color: var(--text-color-muted, #656d76); }
    dialog {
      width: min(440px, calc(100vw - 32px));
      border: 1px solid var(--border-color-default, #d0d7de);
      border-radius: 8px;
      background: var(--background-color-default, #ffffff);
      color: var(--text-color-default, #1f2328);
      padding: 16px;
    }
    dialog input { width: 100%; margin: 10px 0 14px; padding: 9px; border: 1px solid var(--border-color-default, #d0d7de); border-radius: 6px; }
    .dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }
  </style>
</head>
<body>
  <header>
    <h1>Design Board</h1>
    <button class="primary" id="add">Add task</button>
  </header>
  <main id="board"></main>
  <dialog id="dialog">
    <form id="form">
      <label for="title">Task</label>
      <input id="title" name="title" required maxlength="200" autocomplete="off">
      <div class="dialog-actions">
        <button type="button" id="cancel">Cancel</button>
        <button class="primary" type="submit">Add to To do</button>
      </div>
    </form>
  </dialog>
  <script>
    const board = document.querySelector("#board");
    const dialog = document.querySelector("#dialog");
    const form = document.querySelector("#form");
    const title = document.querySelector("#title");
    const labels = { todo: "To do", doing: "In progress", done: "Done" };
    let draggedId = null;

    function card(task) {
      const element = document.createElement("article");
      element.className = "card";
      element.draggable = true;
      element.dataset.id = task.id;
      element.innerHTML = "<div></div><div class='card-actions'><button type='button' title='Delete task'>Delete</button></div>";
      element.querySelector("div").textContent = task.title;
      element.querySelector("button").addEventListener("click", () => removeTask(task.id));
      element.addEventListener("dragstart", () => { draggedId = task.id; });
      element.addEventListener("dragend", () => { draggedId = null; });
      return element;
    }

    function render(state) {
      board.replaceChildren();
      for (const column of ["todo", "doing", "done"]) {
        const section = document.createElement("section");
        section.className = "column";
        section.dataset.column = column;
        section.innerHTML = "<div class='column-header'><span></span><span class='count'></span></div><div class='cards'></div>";
        section.querySelector(".column-header span").textContent = labels[column];
        section.querySelector(".count").textContent = state[column].length;
        const cards = section.querySelector(".cards");
        for (const task of state[column]) cards.append(card(task));
        section.addEventListener("dragover", (event) => { event.preventDefault(); section.classList.add("drag-over"); });
        section.addEventListener("dragleave", () => section.classList.remove("drag-over"));
        section.addEventListener("drop", (event) => {
          event.preventDefault();
          section.classList.remove("drag-over");
          if (draggedId) moveTask(draggedId, column);
        });
        board.append(section);
      }
    }

    async function api(path, body) {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {})
      });
      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "The board could not complete the request.");
      }
    }

    async function removeTask(id) {
      try { await api("/api/delete", { id }); }
      catch (error) { alert(error.message); }
    }
    async function moveTask(id, column) {
      try { await api("/api/move", { id, column }); }
      catch (error) { alert(error.message); }
    }

    document.querySelector("#add").addEventListener("click", () => {
      title.value = "";
      dialog.showModal();
      title.focus();
    });
    document.querySelector("#cancel").addEventListener("click", () => dialog.close());
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await api("/api/add", { title: title.value.trim(), column: "todo" });
        dialog.close();
      } catch (error) {
        alert(error.message);
      }
    });

    fetch("/api/state")
      .then(async (response) => {
        if (!response.ok) throw new Error(await response.text());
        return response.json();
      })
      .then(render)
      .catch((error) => alert(error.message));
    const events = new EventSource("/events");
    events.onmessage = (event) => render(JSON.parse(event.data));
  </script>
</body>
</html>`;
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    return {};
  }
}

function findTask(state, id) {
  for (const column of ["todo", "doing", "done"]) {
    const index = state[column].findIndex((task) => task.id === id);
    if (index !== -1) return { column, index, task: state[column][index] };
  }
  return null;
}

async function addTask(sessionId, workspacePath, input) {
  return mutateState(sessionId, workspacePath, (state) => {
    const title = typeof input?.title === "string" ? input.title.trim() : "";
    if (!title) throw new Error("Task title is required.");
    const column = ["todo", "doing", "done"].includes(input.column) ? input.column : "todo";
    const task = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title };
    state[column].push(task);
    return task;
  });
}

async function moveTask(sessionId, workspacePath, input) {
  return mutateState(sessionId, workspacePath, (state) => {
    if (!["todo", "doing", "done"].includes(input?.column)) throw new Error("Invalid column.");
    if (typeof input?.id !== "string" || !input.id) throw new Error("Task ID is required.");
    const found = findTask(state, input.id);
    if (!found) throw new Error("Task not found.");
    state[found.column].splice(found.index, 1);
    state[input.column].push(found.task);
    return found.task;
  });
}

async function deleteTask(sessionId, workspacePath, input) {
  return mutateState(sessionId, workspacePath, (state) => {
    if (typeof input?.id !== "string" || !input.id) throw new Error("Task ID is required.");
    const found = findTask(state, input.id);
    if (!found) throw new Error("Task not found.");
    state[found.column].splice(found.index, 1);
    return { id: input.id };
  });
}

async function startServer(instanceId, sessionId, workspacePath) {
  await loadState(sessionId, workspacePath);
  const responses = new Set();
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.url === "/" && req.method === "GET") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(renderHtml());
      return;
    }
    if (req.url === "/api/state" && req.method === "GET") {
      try {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(await loadState(sessionId, workspacePath)));
      } catch (error) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "text/plain");
        res.end(error instanceof Error ? error.message : "Could not load the board.");
      }
      return;
    }
    if (req.url === "/api/add" && req.method === "POST") {
      try {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(await addTask(sessionId, workspacePath, await readJson(req))));
      } catch (error) {
        res.statusCode = 400;
        res.setHeader("Content-Type", "text/plain");
        res.end(error instanceof Error ? error.message : "Could not add the task.");
      }
      return;
    }
    if (req.url === "/api/move" && req.method === "POST") {
      try {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(await moveTask(sessionId, workspacePath, await readJson(req))));
      } catch (error) {
        res.statusCode = 400;
        res.setHeader("Content-Type", "text/plain");
        res.end(error instanceof Error ? error.message : "Could not move the task.");
      }
      return;
    }
    if (req.url === "/api/delete" && req.method === "POST") {
      try {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(await deleteTask(sessionId, workspacePath, await readJson(req))));
      } catch (error) {
        res.statusCode = 400;
        res.setHeader("Content-Type", "text/plain");
        res.end(error instanceof Error ? error.message : "Could not delete the task.");
      }
      return;
    }
    if (req.url === "/events" && req.method === "GET") {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Connection", "keep-alive");
      res.write("retry: 1000\n\n");
      const list = clients.get(sessionId) ?? [];
      list.push(res);
      clients.set(sessionId, list);
      responses.add(res);
      req.on("close", () => {
        const remaining = (clients.get(sessionId) ?? []).filter((client) => client !== res);
        clients.set(sessionId, remaining);
        responses.delete(res);
      });
      return;
    }
    res.statusCode = 404;
    res.end("Not found");
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  const entry = { server, responses, url: `http://127.0.0.1:${port}/` };
  servers.set(instanceId, entry);
  return entry;
}

const [canvasDeclaration] = manifest.canvases;
const actionHandlers = {
  add_task: async ({ session, input }) => addTask(
    session.sessionId,
    session.workspacePath,
    input,
  ),
  move_task: async ({ session, input }) => moveTask(
    session.sessionId,
    session.workspacePath,
    input,
  ),
  delete_task: async ({ session, input }) => deleteTask(
    session.sessionId,
    session.workspacePath,
    input,
  ),
};

await joinSession({
  canvases: {
    definitions: [
      createCanvas({
        ...canvasDeclaration,
        actions: canvasDeclaration.actions.map((action) => ({
          ...action,
          handler: actionHandlers[action.name],
        })),
        open: async ({ instanceId, session }) => {
          let entry = servers.get(instanceId);
          if (!entry) entry = await startServer(
            instanceId,
            session.sessionId,
            session.workspacePath,
          );
          return { title: "Design Board", status: "Planning tasks", url: entry.url };
        },
        onClose: async ({ instanceId }) => {
          const entry = servers.get(instanceId);
          if (!entry) return;
          servers.delete(instanceId);
          for (const response of entry.responses) {
            response.end();
          }
          entry.responses.clear();
          await new Promise((resolve) => entry.server.close(resolve));
        },
      }),
    ],
  },
});
