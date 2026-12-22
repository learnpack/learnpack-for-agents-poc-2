# Where the imported packages come from

Real 4Geeks LearnPack packages, copied without code or assets (only `learn.json` and each step's
`README.md` + `README.es.md`), so search has real volume.

| Package | Repository | Commit | Steps |
|---|---|---|---|
| `javascript-beginner-exercises` | https://github.com/4GeeksAcademy/javascript-beginner-exercises | `799964d` | 26 |
| `javascript-functions-exercises` | https://github.com/4GeeksAcademy/javascript-functions-exercises | `b2a5d9a` | 11 |
| `javascript-arrays-exercises` | https://github.com/4GeeksAcademy/javascript-arrays-exercises | `d9cd076` | 44 |
| `python-beginner-programming-exercises` | https://github.com/4GeeksAcademy/python-beginner-programming-exercises | `5c2550e` | 22 |
| `python-lists-exercises` | https://github.com/4GeeksAcademy/python-lists-exercises | `5f45984` | 46 |
| `python-functions-programming-exercises` | https://github.com/4GeeksAcademy/python-functions-programming-exercises | `be9f5b3` | 10 |

## Universidad Demo's own copies

Universidad Demo (the demo's second tenant) never shares a piece with 4Geeks (R13): it has its own copies, with new ids
and `derived_from` pointing to the original package in `learn.json`.

| Package | Copy of | Steps |
|---|---|---|
| `universidad-demo-introduccion` | `introduction-to-programming-mastering-the-art-of-k` | 2 (`00.0-welcome-to-programming`, `01.0-what-is-programming`) |
| `universidad-demo-tipos-de-datos` | `introduction-to-programming-mastering-the-art-of-k` | 1 (`04.0-different-kinds-of-information`) |
| `universidad-demo-funciones` | `python-functions-programming-exercises` | 1 (`07-Function-that-returns`) |

## Changed for the demo

- `04.0-different-kinds-of-information`, question 3, in both `introduction-to-programming-mastering-the-art-of-k` and
  its Universidad Demo copy, in both languages: "Which data type would you use to store the state of a light?", with
  «String» instead of «Character». The original said the light is on or off, so it had nothing to improve;
  this one doesn't say a light has only two states, and storing "on" as text is a defensible answer. Moment
  2's clarification fixes exactly that, without changing the key (still option 2, Boolean).
