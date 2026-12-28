# WorldForge: Action-Conditioned Generative World Model Simulator

An interactive 3D world simulator that runs in the browser. Explore four open worlds on foot or in a truck, interact with physical objects, and change the weather and time of day while you play. Each session can be recorded as frames with matching control inputs, which is the data an action-conditioned world model learns from.

![React](https://img.shields.io/badge/React-19-149eca) ![Three.js](https://img.shields.io/badge/Three.js-0.187-black) ![WebGL2](https://img.shields.io/badge/WebGL2-GLSL-990000) ![Node.js](https://img.shields.io/badge/Node.js-20.19+-339933) ![Express](https://img.shields.io/badge/Express-5-444444) ![Python](https://img.shields.io/badge/Python-PyTorch-ee4c2c)

| Industrial | Wilderness |
|---|---|
| ![Industrial world](simulator/public/assets/worlds/industrial.webp) | ![Wilderness world](simulator/public/assets/worlds/nature.webp) |
| **City** | **Desert** |
| ![City world](simulator/public/assets/worlds/city.webp) | ![Desert world](simulator/public/assets/worlds/desert.webp) |

> **Note:** the images above are real-time 3D renders, not AI-generated video. The AI world model is designed and tested as code, but it has not been trained yet.

## Contents

[Features](#features) · [Tools used](#tools-used) · [Architecture](#architecture) · [How it was built](#how-it-was-built) · [Realism techniques](#realism-techniques) · [Installation](#installation) · [Controls](#controls) · [Testing](#testing) · [Project structure](#project-structure) · [Limitations](#limitations) · [Credits](#credits)

## Features

- **Four worlds:** an open-cast mine, a forest valley, a city with traffic signals, and a desert outpost
- **First-person movement:** acceleration, gravity, jumping, sprinting, slopes and collisions
- **Drivable truck:** suspension, handbrake, skid marks and wheel dust
- **Object interaction:** pick up, throw and push objects, and switch each world's power on or off
- **Six weather types:** clear, overcast, rain, storm, fog and dust
- **Day and night:** a time slider or an automatic cycle
- **Three graphics presets:** Low, Medium and Ultra, with adaptive resolution for slower machines
- **Session recorder:** saves frames, actions and camera poses for model training

## Tools used

| Area | Tools | Purpose |
|---|---|---|
| Frontend | React 19, JavaScript, HTML5, CSS3 | User interface |
| 3D graphics | Three.js, React Three Fiber, WebGL2, GLSL | Rendering and custom shaders |
| Post-processing | postprocessing, N8AO | Bloom, depth of field, ambient occlusion |
| Physics | Rapier (WebAssembly) | Collisions, rigid bodies, vehicle |
| Vegetation | ez-tree | Procedural trees |
| State | Zustand | Settings and app state |
| Backend | Node.js, Express 5 | Session storage and model gateway |
| AI | Python, PyTorch | 3D causal VAE and diffusion transformer |
| Asset processing | Python, NumPy, OpenCV | Textures and HDRI preparation |
| Build and testing | Vite, Node test runner, unittest, Playwright | Bundling and tests |
| Development | Git, GitHub, VS Code, Claude (AI assistant) | Version control, editing, code generation |

## Architecture

```mermaid
flowchart LR
    U["User: keyboard and mouse"] --> C["React + Three.js client"]
    C --> P["Rapier physics"]
    P --> C
    C --> R["WebGL2 renderer"]
    R --> S["Screen"]
    C -->|"frames + actions"| E["Express API"]
    E --> D[("Session files")]
    E -->|"predict request"| M["Python model service"]
    D --> T["PyTorch training"]
    T -->|"checkpoint"| M
```

### What happens in each frame

```mermaid
flowchart TD
    A["Read keyboard and mouse"] --> B["Encode action vector"]
    B --> C{"Driving?"}
    C -->|"No"| D["Move walker"]
    C -->|"Yes"| E["Update truck, skid marks, dust"]
    D --> F["Step physics"]
    E --> F
    F --> G["Update camera"]
    G --> H["Update sun, weather and shadows"]
    H --> I["Render scene"]
    I --> J["Ambient occlusion, motion blur, bloom, colour grade"]
    J --> K["Display frame"]
    K --> A
```

### How a world loads

```mermaid
flowchart TD
    A["Select a world"] --> B["Load textures and HDRIs"]
    B --> C["Generate terrain with ridged noise"]
    C --> D["Construct buildings and roads"]
    D --> E["Grow trees"]
    E --> F["Batch geometry for the GPU"]
    F --> G["Start physics"]
    G --> H["Compile shaders and play"]
    H -->|"Change world"| I["Free memory"]
    I --> A
```

### AI world model pipeline

```mermaid
flowchart LR
    A["Recorded frames"] --> B["3D causal VAE encoder"]
    B --> C["Latent history"]
    X["Action vectors"] --> D["Action-conditioned diffusion transformer"]
    C --> D
    N["Random noise"] --> D
    D --> E["Next latent frame"]
    E --> C
    E --> F["VAE decoder"]
    F --> G["Predicted frames"]
```

| AI component | Status |
|---|---|
| Session recorder and API | Working |
| 3D causal VAE and action-conditioned transformer | Implemented and unit-tested, not trained |
| Training script and model service | Implemented; checked with a 5-step test run |
| WebRTC streaming | Interface only |

Without trained weights, the prediction API returns an error instead of fake frames.

## How it was built

```mermaid
flowchart TD
    A["1. Requirements and architecture"] --> B["2. Collect CC0 scans and HDRIs"]
    B --> C["3. Build engine: terrain, lighting, physics"]
    C --> D["4. Build the four worlds"]
    D --> E["5. Add effects and interface"]
    E --> F["6. Build API and AI model code"]
    F --> G["7. Test"]
    G -->|"Issues found"| H["Fix"]
    H --> G
    G -->|"All pass"| I["8. Push to GitHub"]
```

1. **Architecture:** the project was divided into separate modules for environments, physics, lighting, materials, effects, backend and AI.
2. **Assets:** scanned ground, rock, wood and metal textures were resized and packed so that each material needs only two images.
3. **Engine:** one height grid drives rendering, physics and grass, so the visible ground always matches the ground you walk on.
4. **Worlds:** buildings and machines are assembled in code from instanced parts, which keeps draw calls low.
5. **Effects and interface:** weather, smoke, particles, post-processing, HUD and settings were added.
6. **Backend and AI:** an Express API stores recordings, and a Python package holds the world model.
7. **Testing:** automated tests pressed real keys in a browser in all four worlds. They caught faults such as the truck driving backwards, which were then fixed.

## Realism techniques

| # | Technique | Implementation |
|---|---|---|
| 1 | Photogrammetry | Scanned CC0 surface textures blended across the terrain |
| 2 | Detailed models | Instanced construction kit with level of detail |
| 3 | Ridged noise | Ridged multifractal noise for mountains and cliffs |
| 4 | HDRI lighting | Day, sunset and night HDRIs blended by sun height |
| 5 | Shadow maps | Dynamic sun shadows with ambient occlusion |
| 6 | Edge wear | Shader-based chips, rust, dust and scratches |
| 7 | Volumetric smoke | Ray-marched 3D noise with self-shadowing |
| 8 | Skid decals | Live tyre marks based on wheel slip |
| 9 | Instanced particles | GPU rain, dust, leaves and sparks |
| 10 | Motion blur and colour grade | Camera reprojection blur and filmic tone mapping |

## Installation

**Requirements:** [Git](https://git-scm.com), [Node.js](https://nodejs.org) 20.19 or newer, and a browser with hardware acceleration.

```bash
git clone https://github.com/YUVARAJESHWARI-S/WorldForge-Action-Conditioned-Generate-World-Model-Simulator.git
cd WorldForge-Action-Conditioned-Generate-World-Model-Simulator/simulator
npm install
npm run dev
```

Open http://localhost:5173. If it runs slowly, choose the **Low** preset.

**Production build**

```bash
npm run build
npm start
```

Open http://localhost:8787.

## Controls

| Key | On foot | In the truck |
|---|---|---|
| W A S D | Move | Drive and steer |
| Mouse | Look around | Orbit camera |
| Space | Jump | Handbrake |
| Shift | Sprint | Extra power |
| E | Pick up, use or enter | Exit |
| F | Throw | |
| R | | Reset truck |
| H | Hide HUD | Hide HUD |
| Esc | Pause and settings | Pause and settings |

## Testing

| Test | Covers | Command (inside `simulator/`) |
|---|---|---|
| Unit and API | Noise, terrain, physics, signals, API | `npm test` |
| Browser playtest | Movement, driving, interaction, menus | `python tools/playtest.py` |
| AI model | Shapes, causality, training loss | `cd ai`, then `python -m unittest discover -s tests` |

The browser playtest needs Playwright, Chrome and the production build running. The AI tests need the packages in `ai/requirements.txt`.

## Project structure

```
simulator/
├── src/
│   ├── components/     Menu, HUD, pause panel
│   ├── environments/   Four worlds and world builder
│   ├── terrain/        Height field, roads, water
│   ├── materials/      Weathered surfaces, facades, rock
│   ├── lighting/       Sky, weather, HDRI, shadows
│   ├── particles/      Rain, dust, sparks, smoke
│   ├── physics/        Rapier world
│   ├── player/         Walking and interaction
│   ├── vehicles/       Truck and car models
│   ├── postfx/         Motion blur, colour grade
│   └── ai/             Recorder and model client
├── server/             Express API
├── ai/                 PyTorch model, training, service
├── public/assets/      Textures, HDRIs, images
├── tests/              Automated tests
└── tools/              Asset, capture and playtest scripts
```

The files outside `simulator/` belong to an earlier prototype, a command-driven forest and city world. Its guide is in [DOCUMENTATION.md](DOCUMENTATION.md).

## Limitations

- The AI model is untrained. Useful results need a GPU and many hours of recordings.
- Browser graphics cannot match Unreal Engine 5.
- Buildings and vehicles are modelled in code, not scanned.
- Traffic drives straight and does not turn at junctions.

## Future work

- Train the world model on recorded sessions
- Stream generated frames through WebRTC
- Add KTX2 texture compression to reduce GPU memory use
- Add more vehicles, animals and building interiors

## Credits

- **Textures and HDRIs:** [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), CC0
- **Trees:** [ez-tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck, MIT
- **Full list:** [simulator/ASSETS.md](simulator/ASSETS.md)

## Author

**Yuvarajeshwari S**
B.E. Electronics and Communication Engineering, Sathyabama
[GitHub](https://github.com/YUVARAJESHWARI-S) · [LinkedIn](https://www.linkedin.com/in/yuvarajeshwari-s)
