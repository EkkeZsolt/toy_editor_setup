import { StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";

export const ghostCompletion = (getSuggestion, onHint) => {
  class GhostWidget extends WidgetType {
    constructor(text) { super(); this.text = text; }
    eq(other) { return this.text === other.text; }
    toDOM() {
      const span = document.createElement("span");
      span.className = "cm-ghost-completion";
      span.textContent = this.text;
      return span;
    }
  }
  const compute = (state) => {
    const selection = state.selection.main;
    const line = state.doc.lineAt(selection.head);
    const currentLine = state.doc.sliceString(line.from, selection.head);
    const inString = (currentLine.match(/"/g)?.length ?? 0) % 2 === 1;
    const suggestion = selection.empty && !inString ? getSuggestion(state.doc.toString(), selection.head) : null;
    onHint(suggestion ? `${suggestion.label}  ·  press Tab to accept` : "Type a prefix for inline completion. Press Tab for choices.");
    const decorations = suggestion
      ? Decoration.set([Decoration.widget({ widget: new GhostWidget(suggestion.display), side: 1 }).range(selection.head)])
      : Decoration.none;
    return { suggestion, decorations };
  };
  const field = StateField.define({
    create: compute,
    update(value, transaction) { return transaction.docChanged || transaction.selectionSet ? compute(transaction.state) : value; },
    provide: (field) => EditorView.decorations.from(field, (value) => value.decorations),
  });
  return {
    extension: field,
    accept(view) {
      const current = view.state.field(field).suggestion;
      if (!current) return false;
      view.dispatch({ changes: { from: current.from, to: current.to, insert: current.insert }, selection: { anchor: current.from + current.insert.length } });
      return true;
    },
  };
};
