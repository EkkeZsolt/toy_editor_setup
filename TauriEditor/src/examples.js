import fullTour from "../examples/full-tour.toy?raw";
import hello from "../examples/hello.toy?raw";
import input from "../examples/input.toy?raw";
import typesAndMath from "../examples/types-and-math.toy?raw";
import conditions from "../examples/conditions.toy?raw";
import whileLoop from "../examples/while-loop.toy?raw";
import stringCompare from "../examples/string-compare.toy?raw";
import commands from "../docs/TOY_COMMANDS.txt?raw";

export const examples = [
  { id: "full-tour", title: "Complete tour", description: "Input, variables, calculations, if/else, and a while loop.", code: fullTour, input: "Mira\n17\n" },
  { id: "hello", title: "Hello, Toy", description: "Print text and a stored string.", code: hello },
  { id: "input", title: "Read input", description: "Read a name and a score, then branch on the score.", code: input, input: "Mira\n72\n" },
  { id: "types-and-math", title: "Types and math", description: "Use i32, f32, str, arithmetic, and assignment.", code: typesAndMath },
  { id: "conditions", title: "Conditions", description: "Compare values and combine conditions with logic.", code: conditions },
  { id: "while-loop", title: "While loop", description: "Repeat a block while a numeric condition stays true.", code: whileLoop },
  { id: "string-compare", title: "Compare strings", description: "Compare text with == and !=.", code: stringCompare },
];

export const commandReference = commands;
