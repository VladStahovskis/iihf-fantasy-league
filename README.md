# IIHF Fantasy League

A holiday 3v3 arcade hockey game with four tutorial drills, two difficulty levels, and elemental powers for the Fire Hawks and Ice Penguins. Built with TypeScript, Canvas 2D, and Web Audio. No runtime dependencies.

## Run locally

Use Node.js 24 and npm. From the project directory, run `npm ci` and then `npm run dev`. Open the local URL printed by Vite.

## Build the offline game

Run `npm test` and `npm run build`. Open the generated **dist/index.html** directly in a browser. This single file contains the game and can be shared on its own. The root index.html is the development entry point.

## Controls

| Action | Keyboard |
| --- | --- |
| Skate and aim | WASD or arrow keys |
| Pass or switch skater | Z or J |
| Shoot or poke check | X or K |
| Tactical power | Space or L |
| Restart | R |

Complete three passes to charge a super shot. Touch devices use the on-screen joystick and buttons.

See [GDD.md](GDD.md) for the game design.
