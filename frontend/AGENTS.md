# Frontend

Vite + React + TypeScript, MapLibre GL, TanStack Query, Tailwind CSS.

## Commands

Run from `frontend/`:

```bash
npm install
npm run dev     # :5173, proxies /api to http://localhost:8000 (override with VITE_API_PROXY)
```

Checks (all must pass before finishing):

```bash
npm run lint && npm run build && npm run test
```

`lint` runs prettier, eslint with zero warnings allowed, and knip. `build` type-checks first.

## Structure

- `src/api/`: `types.ts` mirrors `docs/API.md` exactly; fetch client; query hooks.
- `src/features/`: trip form, route list, map, heatmap, timeline.
- `src/lib/`: pure helpers (formatting, risk palette, geometry).

## Conventions

- Use MapLibre directly. Create sources and layers once and update them with `setData`;
  never re-create a source on render.
- Scrubbing the heatmap slider only swaps prebuilt frames: no network requests and no
  re-render of the map tree.
- Format times with `Intl` and the IANA zone returned by the API.
- Risk colours are defined once in `src/lib/risk.ts`: low `#2E9E5B`, moderate `#E8B10E`,
  high `#F07C1D`, severe `#D62F2F`, no travel `#5B1A7A`. Risk is always shown as text and colour.
- Lint and type settings live in `eslint.config.js` and `tsconfig*.json`. An
  `eslint-disable` needs a description.

## Tests

Only non-trivial pure helpers: route segmentation by mile, track interpolation, heatmap frame
painting, URL state codec. No render, snapshot or formatter tests.
