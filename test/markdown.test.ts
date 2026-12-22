import { describe, expect, it } from "vitest";
import { parseStep, sectionId, sectionsOf } from "../src/domain/markdown.js";

const QUIZ = `---
readingTime:
  minutes: 1
---

# 03.0 Storing Ideas

Intro text.

![diagram](/.learn/assets/x.png)

1. What is a variable?

   - [ ] A fixed number
   - [x] A labeled container

- Bulleted question?

    - [x] Yes
    - [ ] No

Steps that are not a quiz:

1. Open the editor
2. Run the code
`;

const OPEN = `# 03.1 Name it

### Your Turn: Explain in your own words
What makes a good variable name?

\`\`\`question eval="Mentions descriptive names."
CORRECT: A descriptive name like profile_picture.
INCORRECT: Any name is fine.
\`\`\`

Outro.
`;

describe("parseStep", () => {
  it("extracts numbered and bulleted quiz questions with 1-based correct options", () => {
    const step = parseStep(QUIZ);
    expect(step.title).toBe("03.0 Storing Ideas");
    expect(step.quiz).toEqual([
      { n: 1, prompt: "What is a variable?", options: ["A fixed number", "A labeled container"], correct: [2] },
      { n: 2, prompt: "Bulleted question?", options: ["Yes", "No"], correct: [1] },
    ]);
  });

  it("keeps ordinary numbered lists and strips frontmatter, title, images and answer keys", () => {
    const { body } = parseStep(QUIZ);
    expect(body).toContain("1. Open the editor");
    expect(body).toContain("2. Run the code");
    expect(body).not.toMatch(/\[x\]|\[ \]|readingTime|!\[|^# /m);
  });

  it("extracts open questions with rubric, prompt and examples, and removes them from the body", () => {
    const step = parseStep(OPEN);
    expect(step.open).toHaveLength(1);
    expect(step.open[0].rubric).toBe("Mentions descriptive names.");
    expect(step.open[0].prompt).toBe("What makes a good variable name?");
    expect(step.open[0].examples).toEqual([
      { verdict: "correct", text: "A descriptive name like profile_picture." },
      { verdict: "incorrect", text: "Any name is fine." },
    ]);
    expect(step.body).not.toContain("CORRECT:");
    expect(step.body).toContain("Pregunta abierta 1");
  });
});

describe("sections", () => {
  it("gives every ## and ### heading a stable id, without accents, unique within the unit", () => {
    const body = [
      "Intro.",
      "## ¿Qué es una **variable**?",
      "Text.",
      "### Ejemplo",
      "```pseudocode",
      "## not a heading inside code",
      "```",
      "## Ejemplo",
      "#### too deep to count",
      "## Ejemplo",
    ].join("\n");
    expect(sectionsOf(body)).toEqual([
      { id: "que-es-una-variable", title: "¿Qué es una variable?", level: 2 },
      { id: "ejemplo", title: "Ejemplo", level: 3 },
      { id: "ejemplo-2", title: "Ejemplo", level: 2 },
      { id: "ejemplo-3", title: "Ejemplo", level: 2 },
    ]);
  });

  it("parseStep returns the body's sections, and an id never comes out empty", () => {
    expect(parseStep(OPEN).sections).toEqual([{ id: "your-turn-explain-in-your-own-words", title: "Your Turn: Explain in your own words", level: 3 }]);
    expect(sectionId("¡¿?!")).toBe("seccion");
  });
});
