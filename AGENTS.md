# Project Rules — IIHF Fantasy League

## Non-Negotiable Constraints
1. ZERO runtime npm dependencies. Only use TypeScript, HTML5 Canvas 2D, and Web Audio API.
2. Strict separation: files in `src/core/` and `src/slices/` MUST NEVER import `window`, `document`, `HTMLCanvasElement`, or `AudioContext`.
3. Follow `GDD.md` as the source of truth for mechanics, team powers, and holiday branding.

## Verification Loop
- Every slice change MUST include Vitest unit tests covering the pure simulation logic.
- Always run `npm test` and `npm run build` before marking a task complete.
- Never modify `dist/` manually.