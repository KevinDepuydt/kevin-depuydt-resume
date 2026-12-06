# Kevin Depuydt Resume

Kevin Depuydt Resume made with <3 and React 19. App UI: Tailwind CSS v4, shadcn/ui, lucide-react, sonner. The CV itself is rendered with styled-components.

## Save / Print

Use browser print feature (cmd+p) to print or save the resume as PDF.

## Data

The resume content is stored in the browser (IndexedDB). On first launch the database is filled from `src/data/seed.json`, which is generated from `scripts/legacy/{en,fr}.json` by `npm run seed`.

**Data safety:** the data only exists in this browser. Export it regularly from the settings page (« Exporter ») and keep the JSON file; « Importer » restores it. Clearing site data deletes everything.

## Features

- Library of entries (experiences, skills, education…) with several FR/EN text variants.
- CV composition: pick entries and variants, reorder sections, live A4 preview, print to PDF.
- Job offers: paste an offer and let Claude extract its criteria (API key stored locally in the settings page, called directly from the browser).
- ATS score of a CV against its linked offer (keyword match, structure penalties) with clickable suggestions.
- Everything is stored in the browser (IndexedDB); no backend.

User guide (in French), covering the app and the Claude Code agent that builds an ATS-optimized CV for an offer: [docs/guide-utilisation.md](docs/guide-utilisation.md).

## Available Scripts

In the project directory, you can run:

### `npm run dev`

Runs the app in development mode with Vite.\
Open [http://localhost:5173](http://localhost:5173) to view it in your browser.

### `npm test`

Runs the test suite once with Vitest.

### `npm run typecheck`

Checks the TypeScript types.

### `npm run build`

Typechecks and builds the app for production into the `dist` folder.

### `npm run preview`

Serves the production build locally.

### `npm run seed`

Regenerates `src/data/seed.json` from the legacy translation files.
