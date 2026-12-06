import { StreamLanguage } from "@codemirror/language";

const keywords = new Set(["if", "else", "while", "print", "read"]);
const types = new Set(["i32", "f32", "str"]);

const toyStream = {
  startState: () => ({}),
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match(/\/\/.*$/)) return "comment";
    if (stream.match(/"(?:[^"\\]|\\.)*(?:"|$)/)) return "string";
    if (stream.match(/\d+\.\d+/)) return "number";
    if (stream.match(/\d+/)) return "number";
    if (stream.match(/[A-Za-z_][A-Za-z0-9_]*/)) {
      const word = stream.current();
      if (keywords.has(word)) return "keyword";
      if (types.has(word)) return "typeName";
      return "variableName";
    }
    if (stream.match(/==|!=|<=|>=|&&|\|\||[+*/%<>=!{}();-]/)) return "operator";
    stream.next();
    return null;
  },
};

export function toyLanguage() {
  return StreamLanguage.define(toyStream);
}
