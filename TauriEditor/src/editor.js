import { basicSetup, EditorView } from "codemirror";
import { keymap } from "@codemirror/view";
import { Prec } from "@codemirror/state";
import { setDiagnostics } from "@codemirror/lint";
import { acceptCompletion, autocompletion, completionStatus, startCompletion } from "@codemirror/autocomplete";
import { toyLanguage } from "./toy-language.js";
import { ghostCompletion } from "./ghost-completion.js";
import { toyCompletions } from "./completions.js";

const starter = "i32 number = 5;\nprint number;\n";

export function createEditor(parent, { onChange, onCursor, getSuggestion, onSuggestionHint }) {
  const ghost = ghostCompletion(getSuggestion, onSuggestionHint);
  const view = new EditorView({
    parent,
    doc: starter,
    extensions: [
      basicSetup,
      toyLanguage(),
      EditorView.theme({
        "&": { height: "100%", backgroundColor: "#10131c", color: "#dfe5f4" },
        ".cm-scroller": { fontFamily: "'Cascadia Code', 'Consolas', monospace", lineHeight: "1.7", overflow: "auto" },
        ".cm-content": { caretColor: "#a78bfa", padding: "18px 0" },
        ".cm-gutters": { backgroundColor: "#10131c", color: "#525c72", border: "none", paddingRight: "10px" },
        ".cm-activeLineGutter": { backgroundColor: "#171b27", color: "#aab4ca" },
        ".cm-activeLine": { backgroundColor: "#171b27" },
        ".cm-selectionBackground, ::selection": { backgroundColor: "#39345c !important" },
        ".cm-cursor": { borderLeftColor: "#a78bfa" },
        ".cm-tooltip": { border: "1px solid #34394a", backgroundColor: "#1a1e2b", color: "#e8ebf3" },
        ".cm-diagnostic-error": { borderBottom: "2px wavy #ff6d82" },
        ".cm-diagnostic": { padding: "3px 0" },
      }, { dark: true }),
      autocompletion({ override: [toyCompletions], activateOnTyping: false }),
      ghost.extension,
      Prec.high(keymap.of([{
        key: "Tab",
        run(view) {
          if (completionStatus(view.state) === "active") return acceptCompletion(view);
          if (ghost.accept(view)) return true;
          return startCompletion(view);
        },
      }])),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) onChange(update.state.doc.toString());
        const head = update.state.selection.main.head;
        const line = update.state.doc.lineAt(head);
        onCursor({ line: line.number, column: head - line.from + 1 });
      }),
    ],
  });
  return {
    starter,
    setSource(source) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: source } });
    },
    focus() { view.focus(); },
    setDiagnostics(items) {
      const diagnostics = items.filter((item) => item.line).map((item) => {
        const line = Math.min(Math.max(1, item.line), view.state.doc.lines);
        const lineInfo = view.state.doc.line(line);
        return { from: lineInfo.from, to: lineInfo.to, severity: "error", message: item.message };
      });
      view.dispatch(setDiagnostics(view.state, diagnostics));
    },
    goToLine(number) {
      const line = view.state.doc.line(Math.min(Math.max(1, number), view.state.doc.lines));
      view.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: "center" }) });
      view.focus();
    },
  };
}
