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
