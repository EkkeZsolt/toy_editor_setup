const keywords = ["i32", "f32", "str", "print", "read", "if", "else", "while"];

export function toyCompletions(context) {
  const word = context.matchBefore(/[A-Za-z_][A-Za-z0-9_]*/);
  if (!word && context.matchBefore(/\S/)) return null;

  const source = context.state.doc.toString();
  const cursor = context.pos;
  const before = source.slice(0, cursor);
  const declarations = [...source.matchAll(/\b(?:i32|f32|str)\s+([A-Za-z_][A-Za-z0-9_]*)/g)].map((match) => match[1]);
  const prefix = word?.text ?? "";
  const line = before.slice(before.lastIndexOf("\n") + 1);
  let names = [...keywords, ...declarations];

  if (/\bprint\s+$/.test(line)) names = [...declarations, "0", '"text"'];
  else if (/\bread\s+$/.test(line)) names = declarations;
  else if (/=\s*$/.test(line)) names = ["0", "0.0", '"text"', ...declarations];
  else if (/\b(if|while)\s*\([^)]*$/.test(line)) names = [...declarations, "0"];

  const unique = [...new Set(names)].filter((name) => name.toLowerCase().startsWith(prefix.toLowerCase()));
  if (!unique.length) return null;
  return {
    from: word?.from ?? cursor,
    options: unique.map((label) => ({
      label,
      type: declarations.includes(label) ? "variable" : "keyword",
      detail: declarations.includes(label) ? "declared in this file" : "Toy completion",
      apply: label,
    })),
    validFor: /^[A-Za-z_][A-Za-z0-9_]*$/,
  };
}
