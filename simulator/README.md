# WorldForge simulator

An interactive 3D world simulator in the browser: an open-cast mine, a forest valley, a city with traffic and a desert. Walk, drive, throw things, change the weather and the time of day.

**This is a conventional real-time 3D renderer. No frame is AI-generated.** The repository also holds the architecture for an action-conditioned world model (`ai/`), which is untrained. See [ARCHITECTURE.md](ARCHITECTURE.md).

## Run

Needs [Node.js](https://nodejs.org) 20.19+ (or 22.12+) and a browser with WebGL2 and hardware acceleration.

```bash
cd simulator
npm install
npm run dev        # opens http://localhost:5173, API on :8787
```

On Windows you can double-click `start.bat`. For the production build: `npm run build`, then `npm start`, then open http://localhost:8787.

## Controls

| Key | On foot | In the truck |
|---|---|---|
| W A S D / arrows | Move | Drive and steer |
| Mouse | Look | Orbit camera |
| Space | Jump | Handbrake |
| Shift | Sprint | Extra power |
| E | Pick up, use, enter truck | Leave truck |
| F / click | Throw | |
| R | | Set upright |
| H | Hide HUD | Hide HUD |
| Esc | Pause and settings | Pause and settings |

Each world has a power switch that really stops and starts it (conveyors, campfire, street lights, pump).

## If it runs slowly

Choose **Low** on the start screen and leave *Adaptive resolution* on. Check that the browser uses the graphics card (`chrome://gpu` should say "Hardware accelerated" for WebGL).

## Test

```bash
npm test                              # noise, terrain, physics, traffic signals, API
npm run build && npm start            # then, in a second terminal:
python tools/playtest.py              # real key presses in headless Chrome (pip install playwright)
cd ai && python -m unittest discover -s tests   # needs: pip install -r requirements.txt
```

## Limits

- The look is stylised-realistic, not Unreal Engine 5: there is no Nanite, Lumen or ray tracing in WebGL.
- Buildings, vehicles and machines are modelled in code, not scanned. Scanned data is used for ground, rock, wood, bark and metal surfaces and for the sky lighting.
- Textures are compressed as WebP, which saves download size but not GPU memory (KTX2 would).
- Skyscrapers have no interiors, and traffic drives straight on without turning.

Asset sources and licences: [ASSETS.md](ASSETS.md).
