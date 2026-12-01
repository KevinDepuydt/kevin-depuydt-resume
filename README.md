# Kevin Depuydt Resume

Kevin Depuydt Resume made with <3 and React

## Save / Print

Use browser print feature (cmd+p) to print or save the resume as PDF.

## Data

The resume content is stored in the browser (IndexedDB). On first launch the database is filled from `src/data/seed.json`, which is generated from `scripts/legacy/{en,fr}.json` by `npm run seed`.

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
