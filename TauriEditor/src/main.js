import { invoke } from "@tauri-apps/api/core";
import { createEditor } from "./editor.js";
import { localSuggestion } from "./suggestions.js";
import { examples, commandReference } from "./examples.js";
import "./styles.css";

const root = document.querySelector("#app");
root.innerHTML = `
  <main class="shell">
    <header class="topbar">
      <a class="brand" href="#" aria-label="Toy Studio home"><span class="brand-mark">T</span><span>Toy <b>Studio</b></span></a>
      <div class="file-tab"><span class="file-dot"></span><span id="file-name">untitled.toy</span> <span class="dirty">●</span></div>
      <div class="top-actions"><button class="examples-button" id="open-examples">Examples &amp; Commands</button><span class="local-badge"><i></i>LOCAL ONLY</span><button class="run-button" id="run" disabled><span>▶</span> Run <kbd>F5</kbd></button></div>
    </header>
    <section class="workspace">
      <div class="editor-column">
        <div class="section-bar"><span>EDITOR</span><span class="language-label">Toy&nbsp; / &nbsp;UTF-8</span></div>
        <div id="editor"></div>
        <div class="editor-foot"><span><span id="status-dot" class="status-dot pending"></span><span id="status">Checking…</span></span><span id="position">Ln 1, Col 1</span></div>
      </div>
      <aside class="side-panel">
        <div class="panel-block">
          <div class="section-bar"><span>SMART COMPLETION</span><span class="spark">✦</span></div>
          <div class="completion-card"><div class="completion-icon">✧</div><div><strong>Local suggestions</strong><p id="suggestion-hint">Type a prefix for inline completion. Press Tab for choices.</p></div><kbd>Tab</kbd></div>
          <p class="muted-note">Suggestions are generated on this computer from Toy syntax and your code. No AI service or network is used.</p>
        </div>
        <div class="panel-block diagnostics-block">
          <div class="section-bar"><span>PROBLEMS</span><span id="problem-count" class="count">0</span></div>
          <div id="diagnostics" class="diagnostics"><div class="empty-state"><span>✓</span><p>All clear. Diagnostics will appear here.</p></div></div>
        </div>
        <div class="panel-block input-block">
          <div class="section-bar"><span>PROGRAM INPUT</span><span class="input-caption">For read statements</span></div>
          <textarea id="program-input" rows="3" placeholder="Enter one value per line…"></textarea>
        </div>
      </aside>
    </section>
    <footer class="bottom-bar"><span>Toy Language</span><span>i32&nbsp; · &nbsp;f32&nbsp; · &nbsp;str</span><span class="footer-right">Offline editor <span class="footer-dot"></span></span></footer>
    <section class="output-panel"><div class="section-bar"><span>OUTPUT</span><button id="clear-output" class="text-button">Clear</button></div><pre id="output">Run your program to see its output here.</pre></section>
  </main>`;

root.insertAdjacentHTML("beforeend", `
  <section id="welcome" class="welcome-overlay" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
    <div class="welcome-dialog">
      <header class="welcome-header"><div><div class="eyebrow">TOY STUDIO · START HERE</div><h1 id="welcome-title">Learn by opening an example</h1><p>Choose a small program, read the command guide, then run or edit it.</p></div><button id="close-welcome" class="icon-button" aria-label="Close welcome screen">×</button></header>
      <div class="welcome-grid">
        <nav class="example-nav" aria-label="Example programs"><div class="welcome-section-title">EXAMPLE PROGRAMS</div><div id="example-list"></div></nav>
        <section class="example-preview"><div class="welcome-section-title">SELECTED EXAMPLE</div><h2 id="example-title"></h2><p id="example-description"></p><pre id="example-code"></pre><div class="preview-actions"><button id="start-empty" class="secondary-button">Start with current code</button><button id="open-example" class="primary-button">Open example</button></div></section>
        <aside class="command-guide"><div class="welcome-section-title">TOY COMMAND GUIDE</div><pre id="command-reference"></pre><div class="guide-note">Full reference is also saved at <b>TauriEditor/docs/TOY_COMMANDS.txt</b>.</div></aside>
      </div>
      <footer class="welcome-footer">Examples are ordinary Toy programs. Editing one never changes the saved example file.</footer>
    </div>
  </section>`);

const runButton = document.querySelector("#run");
const status = document.querySelector("#status");
const statusDot = document.querySelector("#status-dot");
const diagList = document.querySelector("#diagnostics");
const problemCount = document.querySelector("#problem-count");
const outputView = document.querySelector("#output");
const welcome = document.querySelector("#welcome");
let latestSource = "i32 number = 5;\nprint number;\n";
let validSource = null;
let checkTimer;
let selectedExampleId = "full-tour";

function showDiagnostics(items) {
  problemCount.textContent = String(items.length);
  if (!items.length) {
    diagList.innerHTML = '<div class="empty-state"><span>✓</span><p>All clear. No issues found.</p></div>';
    return;
  }
  diagList.innerHTML = items.map((item) => `<button class="diagnostic-item" data-line="${item.line ?? ""}"><span class="error-icon">!</span><span><b>${escapeHtml(item.message)}</b><small>${item.line ? `Line ${item.line}` : "Toy executable"}</small></span></button>`).join("");
  diagList.querySelectorAll(".diagnostic-item").forEach((item) => item.addEventListener("click", () => {
    if (item.dataset.line) editor.goToLine(Number(item.dataset.line));
  }));
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function setStatus(label, kind) {
  status.textContent = label;
  statusDot.className = `status-dot ${kind}`;
}

const editor = createEditor(document.querySelector("#editor"), {
  onChange(source) {
    latestSource = source;
    validSource = null;
    runButton.disabled = true;
    setStatus("Checking…", "pending");
    clearTimeout(checkTimer);
    checkTimer = setTimeout(() => checkSource(source), 450);
  },
  onCursor(position) { document.querySelector("#position").textContent = `Ln ${position.line}, Col ${position.column}`; },
  getSuggestion: localSuggestion,
  onSuggestionHint(text) { document.querySelector("#suggestion-hint").textContent = text; },
});

function renderExamplePicker() {
  const list = document.querySelector("#example-list");
  list.replaceChildren();
  for (const example of examples) {
    const button = document.createElement("button");
    button.className = `example-choice${example.id === selectedExampleId ? " selected" : ""}`;
    button.type = "button";
    button.setAttribute("aria-pressed", String(example.id === selectedExampleId));
    const title = document.createElement("strong");
    title.textContent = example.title;
    const description = document.createElement("small");
    description.textContent = example.description;
    button.append(title, description);
    button.addEventListener("click", () => {
      selectedExampleId = example.id;
      renderExamplePicker();
    });
    list.append(button);
  }
  const selected = examples.find((example) => example.id === selectedExampleId) ?? examples[0];
  document.querySelector("#example-title").textContent = selected.title;
  document.querySelector("#example-description").textContent = selected.description;
  document.querySelector("#example-code").textContent = selected.code;
  document.querySelector("#command-reference").textContent = commandReference;
}

function openSelectedExample() {
  const selected = examples.find((example) => example.id === selectedExampleId);
  if (!selected) return;
  welcome.hidden = true;
  document.querySelector("#file-name").textContent = `${selected.id}.toy`;
  document.querySelector("#program-input").value = selected.input ?? "";
  outputView.textContent = `Loaded ${selected.title}. Click Run to see the program output.`;
  editor.setSource(selected.code);
  editor.focus();
}

function closeWelcome() {
  welcome.hidden = true;
  editor.focus();
}

renderExamplePicker();
document.querySelector("#open-example").addEventListener("click", openSelectedExample);
document.querySelector("#start-empty").addEventListener("click", closeWelcome);
document.querySelector("#close-welcome").addEventListener("click", closeWelcome);
document.querySelector("#open-examples").addEventListener("click", () => { welcome.hidden = false; renderExamplePicker(); });

async function checkSource(source) {
  try {
    const result = await invoke("check_toy", { source });
    if (source !== latestSource) return;
    editor.setDiagnostics(result.diagnostics);
    showDiagnostics(result.diagnostics);
    validSource = result.valid ? source : null;
    runButton.disabled = !result.valid;
    setStatus(result.valid ? "Ready to run" : "Fix issues to run", result.valid ? "ok" : "error");
  } catch (error) {
    if (source !== latestSource) return;
    const diagnostics = [{ line: null, message: String(error) }];
    editor.setDiagnostics(diagnostics);
    showDiagnostics(diagnostics);
    validSource = null;
    runButton.disabled = true;
    setStatus("Toy executable unavailable", "error");
  }
}

async function runProgram() {
  const source = latestSource;
  runButton.disabled = true;
  setStatus("Running…", "pending");
  outputView.textContent = "Running locally…";
  try {
    if (validSource !== source) {
      const checked = await invoke("check_toy", { source });
      if (source !== latestSource) return;
      editor.setDiagnostics(checked.diagnostics);
      showDiagnostics(checked.diagnostics);
      validSource = checked.valid ? source : null;
      if (!checked.valid) {
        setStatus("Fix issues to run", "error");
        outputView.textContent = "The program has errors. Fix them before running.";
        return;
      }
    }
    const result = await invoke("run_toy", { source, input: document.querySelector("#program-input").value });
    if (source !== latestSource) return;
    outputView.textContent = [result.output.trimEnd(), ...result.diagnostics.map((item) => `Line ${item.line ?? "?"}: ${item.message}`)].filter(Boolean).join("\n") || "Program finished with no output.";
    setStatus(result.succeeded ? "Program finished" : "Runtime error", result.succeeded ? "ok" : "error");
  } catch (error) {
    outputView.textContent = String(error);
    setStatus("Could not run", "error");
  } finally {
    if (latestSource === source) runButton.disabled = validSource !== source;
  }
}

runButton.addEventListener("click", runProgram);
document.addEventListener("keydown", (event) => {
  if (event.key === "F5") { event.preventDefault(); if (!runButton.disabled) runProgram(); }
  if (event.key === "Escape" && !welcome.hidden) closeWelcome();
});
document.querySelector("#clear-output").addEventListener("click", () => { outputView.textContent = "Run your program to see its output here."; });
checkSource(latestSource);
