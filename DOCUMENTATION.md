# WorldForge documentation
## Run
`npm install` then `npm run dev` (or double-click start.bat). Open http://localhost:5173.
## LLM mode (optional)
Copy `.env.example` to `.env`, add your Anthropic API key (usage is billed), restart. The log under the message shows whether a step used `LLM` or `local rules`.
## Files
src/App.jsx UI and action log; src/World.jsx 3D scene; src/commands.js parser; src/worldmodel.js transitions and prompt; vite.config.js API route; eval.js evaluation.
## Demo script
1. show all animals 2. start a thunderstorm (birds shelter) 3. wait 9 hours 4. make it sunny 5. hide humans
## Test
`npm test`, `npm run eval`

## City side
Chennai-inspired, stylised: gopuram, station, lighthouse, beach, autos, buses. Commands: show city / temple / station / beach. Walk with W A S D (click outside the text box first).

Places: mall, bus stand, auto stand, hospital, school, college, church, mosque, police, fire, bank, cinema, market, hotel, petrol, park, it park, library, stadium, post office, metro. Use `show <place>` or the list in the command box.

Mouse look 360°: click the top-left button, then just move the mouse. W A S D to walk. Click again to stop.

Cursor rotate: move the mouse over the scene (no click) to turn; rest at the left or right edge to keep turning.
