// The fictitious academy of the naming batch: a small content graph that has every relation the
// tasks need. Nothing here names LearnPack, 4Geeks or the repository.

export const KINDS = {
  program: { label: "Programa", type: "std.composition" },
  course: { label: "Curso", type: "std.composition" },
  lesson: { label: "Lección", type: "std.reading" },
  quiz: { label: "Cuestionario", type: "std.quiz" },
  question: { label: "Pregunta", type: "std.choice_question" },
  project: { label: "Proyecto", type: "std.project" },
  criterion: { label: "Criterio de rúbrica", type: "std.rubric_criterion" },
  video: { label: "Video", type: "std.video" },
  company_context: { label: "Contexto de empresa", type: "std.context" },
} as const;

export type KindKey = keyof typeof KINDS;

/** Which kinds each type may contain. Only std.composition composes (items). */
export const CONTAINS: Record<string, KindKey[]> = {
  "std.composition": ["lesson", "quiz", "project", "video"],
  "std.reading": ["video"],
  "std.quiz": ["question"],
  "std.project": ["criterion"],
};

export interface ItemRecord {
  id: string;
  child: string;
  role: "required" | "elective";
  measure: number | null;
  conditions: string[];
}

export interface EmbedRecord {
  id: string;
  child: string;
  display: "inline" | "link";
  countsForCompletion: boolean;
}

export interface PieceRecord {
  id: string;
  kind: KindKey;
  title: string;
  /** The version of its own version line, or null when it is contained. */
  version: string | null;
  containedIn: string | null;
  data: Record<string, unknown>;
  contains: string[];
  items: ItemRecord[];
  embeds: EmbedRecord[];
}

export interface CohortRecord {
  id: string;
  name: string;
  root: string;
  starts: string;
}

export interface FixtureState {
  pieces: Record<string, PieceRecord>;
  cohorts: CohortRecord[];
}

function piece(id: string, kind: KindKey, title: string, extra: Partial<PieceRecord> = {}): PieceRecord {
  return { id, kind, title, version: "1.0", containedIn: null, data: {}, contains: [], items: [], embeds: [], ...extra };
}

function item(id: string, child: string, role: ItemRecord["role"], measure: number | null): ItemRecord {
  return { id, child, role, measure, conditions: [] };
}

function question(id: string, prompt: string, options: Record<string, string>, correct: string, counts: boolean): PieceRecord {
  return piece(id, "question", prompt, { version: null, containedIn: "c0330", data: { prompt, options, correct, counts_for_grade: counts } });
}

function criterion(id: string, title: string): PieceRecord {
  return piece(id, "criterion", title, { version: null, containedIn: "c0340", data: { description: title, points: 25 } });
}

/** A fresh copy of the academy: every run starts from the same state. */
export function createFixture(): FixtureState {
  const list: PieceRecord[] = [
    piece("c0100", "program", "Desarrollo Web Full Stack", {
      version: "2.1",
      data: { description: "Programa de 6 meses: de HTML a aplicaciones con React y Node." },
      items: [item("i0101", "c0200", "required", 4), item("i0102", "c0300", "required", 6), item("i0103", "c0400", "required", 6)],
    }),
    piece("c0200", "course", "HTML y CSS", { version: "3.0", items: [item("i0201", "c0210", "required", null)] }),
    piece("c0210", "lesson", "Estructura de una página", { data: { body: "Toda página HTML tiene un `head` y un `body`..." } }),
    piece("c0300", "course", "JavaScript desde cero", {
      version: "3.0",
      items: [
        item("i0301", "c0310", "required", null),
        item("i0302", "c0320", "required", null),
        item("i0303", "c0330", "required", null),
        item("i0304", "c0340", "required", null),
      ],
    }),
    piece("c0310", "lesson", "Variables y tipos", {
      data: {
        body:
          "## Variables\n\nEn JavaScript declaramos variables con `let` y `const`. Usa `const` por defecto y `let` " +
          "cuando el valor tenga que cambiar.\n\n## Tipos\n\nLos tipos primitivos son string, number, boolean, null, " +
          "undefined, bigint y symbol.",
      },
      contains: ["c0311"],
      embeds: [{ id: "e0301", child: "c0600", display: "inline", countsForCompletion: false }],
    }),
    piece("c0311", "video", "Variables en 5 minutos", {
      version: null,
      containedIn: "c0310",
      data: { url: "https://video.academianorte.example/v/var5", duration_minutes: 5 },
    }),
    piece("c0320", "lesson", "Funciones", {
      data: {
        body:
          "## Funciones\n\nUna función recibe parametros y devuelve un valor. Se declara con `function` o como " +
          "arrow function.\n\n## Retorno\n\nSi no hay `return`, la función devuelve `undefined`.",
      },
      embeds: [{ id: "e0302", child: "c0600", display: "inline", countsForCompletion: false }],
    }),
    piece("c0330", "quiz", "Quiz final de JavaScript", { data: { passing_score: 70 }, contains: ["c0331", "c0332", "c0333", "c0334"] }),
    question("c0331", "¿Qué palabra clave declara una variable que no se puede reasignar?", { A: "var", B: "let", C: "const", D: "static" }, "C", true),
    question("c0332", "¿Qué imprime console.log(typeof [])?", { A: "array", B: "object", C: "list", D: "undefined" }, "B", true),
    question(
      "c0333",
      "¿Cuál de estas afirmaciones sobre const es correcta?",
      { A: "const crea una copia profunda del objeto", B: "const permite reasignar la variable", C: "const solo sirve para números", D: "const es igual a var" },
      "B",
      true,
    ),
    question("c0334", "Práctica: ¿qué devuelve [1, 2, 3].map(x => x * 2)?", { A: "[2, 4, 6]", B: "[1, 2, 3]", C: "6", D: "undefined" }, "A", false),
    piece("c0340", "project", "Proyecto: lista de tareas", {
      data: { brief: "Construye una app de lista de tareas en JavaScript, sin frameworks." },
      contains: ["c0341", "c0342", "c0343", "c0344"],
    }),
    criterion("c0341", "La app agrega y borra tareas"),
    criterion("c0342", "Las tareas se guardan en localStorage"),
    criterion("c0343", "Usa commits descriptivos"),
    criterion("c0344", "El README explica cómo correrla"),
    piece("c0400", "course", "React", { version: "2.0", items: [item("i0401", "c0410", "required", null), item("i0402", "c0420", "required", null)] }),
    piece("c0410", "lesson", "Componentes", { data: { body: "Un componente es una función que devuelve JSX..." } }),
    piece("c0420", "lesson", "Estado y hooks", { data: { body: "Con `useState` un componente guarda estado entre renders..." } }),
    piece("c0500", "course", "Testing con Jest", { version: "1.2", data: { description: "Pruebas unitarias en JavaScript." } }),
    piece("c0600", "video", "Cómo leer un mensaje de error", { data: { url: "https://video.academianorte.example/v/errores", duration_minutes: 8 } }),
    piece("c0700", "company_context", "Ferretería Andina", {
      data: { summary: "Ferretería familiar con tres sucursales que quiere vender en línea y ordenar su inventario." },
    }),
  ];
  return {
    pieces: Object.fromEntries(list.map((p) => [p.id, p])),
    cohorts: [
      { id: "k01", name: "fs-2026-03-manana", root: "c0100", starts: "2026-03-02" },
      { id: "k02", name: "fs-2026-05-noche", root: "c0100", starts: "2026-05-11" },
      { id: "k03", name: "testing-2026-04", root: "c0500", starts: "2026-04-06" },
    ],
  };
}
