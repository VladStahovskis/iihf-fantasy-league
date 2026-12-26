# IIHF Fantasy League

A holiday 3v3 arcade hockey game with four tutorial drills, two difficulty levels, and elemental powers for the Fire Hawks and Ice Penguins. Built with TypeScript, Canvas 2D, and Web Audio. No runtime dependencies.

## Play offline

1. [Download the game ZIP](https://github.com/VladStahovskis/iihf-fantasy-league/archive/refs/heads/main.zip) and extract it.
2. Double-click `index.html` in the extracted folder.
3. Choose **Tutorial** or **Play 3v3 Quick Match**.

No installation, Node.js, npm, or internet connection is needed to play after downloading.

**Sharing just the game?** Send only `dist/index.html`. It contains the entire game and opens directly in a modern browser. The top-level `index.html` redirects to that file when opened locally, so it needs the `dist` folder next to it.

## Development

To edit or rebuild the game, use Node.js 24 and npm. Run `npm ci` in the project directory, then `npm run dev` and open the local URL printed by Vite.

Run `npm test` and `npm run build` after changes. Commit the regenerated `dist/index.html` alongside game changes to keep offline downloads up to date.

Kid Mode is selected by default. Skate toward the right net and shoot from the attacking half for help aiming. Arcade Mode offers faster opponents and less aim assistance.

## Controls

| Action | Keyboard |
| --- | --- |
| Skate and aim | WASD or arrow keys |
| Pass or switch skater | Z or J |
| Shoot or poke check | X or K |
| Tactical power | Space or L |
| Pause or resume | Esc or P |
| Restart | R |

Complete three passes to charge a super shot. Touch devices use the on-screen joystick and buttons.

See [GDD.md](GDD.md) for the game design.
