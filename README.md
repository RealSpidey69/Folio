# SlideForge Study

SlideForge Study turns lecture files into a subject-based study workbench with cited explanations, structured diagrams, practice questions, and topic-level mastery.

## Run locally

Use Node.js 22.16 or newer and npm.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000/` for the interactive landing page or `http://localhost:3000/app` for the workbench. **Try Sample OS Deck** seeds the Operating Systems subject. The `fixtures/` directory contains a real PDF, a PPTX with speaker notes, and a Markdown file for trying the upload workflow.

```sh
npm test
npm run build
npm start
```

The server hosts the API and frontend together. Node's built-in SQLite stores workspaces, extracted text, questions, and mastery in `data/study.sqlite`. Keep this file on a persistent volume if hosting the app. A browser cookie identifies a workspace. This setup is intended for personal workspaces and does not supply account login or device sync.

## Configuration

| Environment variable  | Default       | Purpose                                                                                                         |
| --------------------- | ------------- | --------------------------------------------------------------------------------------------------------------- |
| `PORT`                | `3000`        | HTTP listener                                                                                                   |
| `SLIDEFORGE_DATA_DIR` | `data`        | Writable directory for the SQLite database                                                                      |
| `OPENAI_API_KEY`      | Unset         | Enables optional OpenAI passage selection. Retrieved excerpts and the query are sent to OpenAI when configured. |
| `OPENAI_MODEL`        | `gpt-4o-mini` | Model for optional passage selection                                                                            |

Deterministic mode runs without credentials or external services. Explanations select and organize grounded excerpts. The optional provider selects verbatim passages, and the server checks them against the retrieved text before displaying them. Visuals and quizzes use deterministic rules in both modes.

## Architecture

- `src/parsers/` extracts PDF page text, PPTX slide and speaker-note text, and Markdown or plain text sections. Legacy binary PPT support uses an optional `libreoffice` executable on the server. Save a legacy PPT as PPTX if LibreOffice is unavailable. Image-only PDFs require OCR before upload.
- `src/retrieval/` chunks source text, preserves file and location metadata, and ranks matching excerpts.
- `src/provider.ts` abstracts the explanation provider and verifies optional model output.
- `src/visuals/` generates Mermaid and structured chart specs. State and sequence diagrams require explicit source transitions. Numerical charts read labeled values such as `Job A: 8 ms`. Syllabus breakdowns count source units by topic.
- `src/exam/` builds source-backed practice and grades answers using deterministic rubrics. Mastery is rounded correct answers divided by attempts per topic. Weak-topic drills prioritize lower scores, including unattempted topics.
- `src/server.ts` hosts the API and serves the Vite build. `src/ui/` contains the landing page, workbench, and theme-aware rendering primitives.

Short-answer grading uses expected terms. It does not assess every valid paraphrase. The tests cover parser fixtures, citation grounding, chart extraction, mastery, and the main API workflow.
