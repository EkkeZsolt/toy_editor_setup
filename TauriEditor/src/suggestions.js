const keywords = ["i32", "f32", "str", "print", "read", "if", "else", "while"];

export function localSuggestion(source, cursor) {
  const before = source.slice(0, cursor);
  const word = before.match(/[A-Za-z_][A-Za-z0-9_]*$/)?.[0] ?? "";
  const lineStart = before.lastIndexOf("\n") + 1;
  const currentLine = before.slice(lineStart);
  const trimmed = currentLine.trimStart();
  const indent = currentLine.match(/^\s*/)?.[0] ?? "";
  const replaceFrom = cursor - word.length;
  const declarations = [...source.matchAll(/\b(?:i32|f32|str)\s+([A-Za-z_][A-Za-z0-9_]*)/g)].map((match) => match[1]);
  const used = new Set(declarations);

  if (/^\s*(if|while)\s*\($/.test(currentLine)) {
    return suggestion("condition", "condition) { … }", "condition) {\n" + indent + "    \n" + indent + "}", replaceFrom, cursor, word);
  }
  if (/^\s*(i32|f32|str)\s+[A-Za-z_][A-Za-z0-9_]*\s*=$/.test(currentLine)) {
    return suggestion("initializer", "0;", " 0;", cursor, cursor, "");
  }
  if (/^\s*print\s+$/.test(currentLine)) {
    return suggestion("print expression", "value;", "value;", cursor, cursor, "");
  }
  if (/^\s*read\s+$/.test(currentLine)) {
    const name = declarations.at(-1);
    return suggestion("read variable", `${name ?? "name"};`, `${name ?? "name"};`, cursor, cursor, "");
  }
  if (!word) return null;

  const candidates = [...keywords, ...declarations].filter((item) => item.startsWith(word) && item !== word);
  const candidate = candidates[0];
  if (!candidate) return null;
  let fullInsert = candidate;
  if (types.has(candidate)) fullInsert += " ";
  if (["print", "read"].includes(candidate)) fullInsert += " ";
  if (["if", "while"].includes(candidate)) fullInsert += " (";
  const preview = fullInsert.startsWith(word) ? fullInsert.slice(word.length) : fullInsert;
  return suggestion(candidate, preview, fullInsert, replaceFrom, cursor, word);
}

const types = new Set(["i32", "f32", "str"]);

function suggestion(label, display, insert, from, to, prefix) {
  return { label, display, insert, from, to, prefix };
}
