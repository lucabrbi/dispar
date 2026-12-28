<p align="center"><img src="https://cdn.jsdelivr.net/gh/lucabrbi/dispar@8b4780de906d66d97dd2bafc05201f04f2922f49/media/loop.gif" width="100%" alt="Three scenes, each made from one photo, moving between four lens positions"></p>

<h1 align="center">DISPAR</h1>

<p align="center"><b>A four-lens 3D camera with one lens.</b><br>It runs in your phone's browser. There is nothing to buy and nothing to install.</p>

<p align="center"><a href="https://dispar-camera.netlify.app"><b>Open the camera</b></a> &nbsp;·&nbsp; <a href="#watch-it"><b>Watch the film</b></a> &nbsp;·&nbsp; <a href="docs/HOW-IT-WORKS.md"><b>How it works, in full</b></a></p>

![A person in red stands before a phone the size of a building](https://cdn.jsdelivr.net/gh/lucabrbi/dispar@8b4780de906d66d97dd2bafc05201f04f2922f49/media/monolith.jpg)

## Watch it

https://github.com/user-attachments/assets/0697d2fd-d1ae-4b90-97c9-e8ebbfbdae02

<p align="center"><sub>46 seconds, with sound. <a href="https://github.com/lucabrbi/dispar/raw/main/media/dispar.mp4">Download it in 1080p</a> (33 MB).</sub></p>

## Why I made it

There are cameras with four lenses in a row. They fire all four at the same instant, then flick between the pictures, 1-2-3-4-3-2, about twelve times a second. The subject holds still and the world swings around it. That is a wigglegram, and it looks like nothing else.

Those cameras cost £400 to £500. I already carry a very good camera. I wanted that picture from one ordinary photo, taken on the phone in my pocket.

Four rules shaped it:

- **It is a camera first.** It opens on the live view, ready to shoot. Opening an old photo is possible, but it isn't the point.
- **No extra hardware and no install.** It's a web page.
- **Your photos never leave the phone.** All the work happens on the device.
- **No gimmicks.** An earlier version had a tab full of looks. It felt like a toy, so I took it out. What is left is one picture, six ways to move it and three settings.

## The look

I wanted something expensive and experimental, like a viewfinder from a science-fiction film, and not a kids' toy. So it is brutalist and sterile: black falling into ice-blue haze, hairlines, thin angular capitals, and a circuit line that kinks around whatever you have selected. No bubbles, no bright buttons.

The shutter is four slats, one for each lens the phone doesn't have.

| | |
| --- | --- |
| ![The shutter, close up](https://cdn.jsdelivr.net/gh/lucabrbi/dispar@8b4780de906d66d97dd2bafc05201f04f2922f49/media/shutter.jpg) | ![The depth dial, close up](https://cdn.jsdelivr.net/gh/lucabrbi/dispar@8b4780de906d66d97dd2bafc05201f04f2922f49/media/dial.jpg) |

![Five phones in a concrete hall: shoot, develop, wiggle, vertigo, save](https://cdn.jsdelivr.net/gh/lucabrbi/dispar@8b4780de906d66d97dd2bafc05201f04f2922f49/media/colonnade.jpg)

## How it works

A flat photo holds one view. To invent the other three, the phone has to work out how far away everything is, then rebuild what each object was hiding. This is that process on one photo, in 18 seconds:

https://github.com/user-attachments/assets/fca9210d-5f24-43d2-a601-a3ba887f0882

![One photo pulled apart into its layers](https://cdn.jsdelivr.net/gh/lucabrbi/dispar@8b4780de906d66d97dd2bafc05201f04f2922f49/media/layers.jpg)

<sub>One shot, pulled apart using the app's own data. Right to left: the photo, the near layer, the measured depth, and the background with its hidden parts painted in.</sub>

```mermaid
flowchart LR
  A[One photo] --> B[Measure<br/>depth network]
  B --> C[Snap<br/>two-sided colour model]
  C --> D[Split<br/>walk behind each edge]
  D --> E[Paint<br/>depth-aware patch search]
  E --> F[Render<br/>two layers, WebGL 2]
  F --> G[MP4 · GIF · photo · 3D splat]
```

1. **Measure.** A small depth network gives every point a disparity: 1 is nearest, 0 is farthest. It runs on the phone's graphics chip through WebGPU, or on the processor if there isn't one.
2. **Snap.** Raw depth is soft and spills over outlines. Around every depth step, DISPAR builds a colour model of each side and moves each pixel to the side it matches, so the cut lands on the real edge.
3. **Split.** From each edge it walks in behind the object, exactly as far as the widest lens could ever see.
4. **Paint.** That hidden strip is rebuilt by a multi-scale patch search. It may only copy from things at or behind the depth it is filling, so a face never smears into a wall.
5. **Render.** Both layers are drawn live from any lens position, with depth of field worked out per pixel.

![Four lens positions firing in turn around a still point](https://cdn.jsdelivr.net/gh/lucabrbi/dispar@8b4780de906d66d97dd2bafc05201f04f2922f49/media/lenses.svg)

All the movement comes from one line. A point with disparity *d*, seen by a lens at position *x*, moves by

$$\Delta u = x\,(d_{\text{still}} - d)$$

Tap the photo and you choose *d<sub>still</sub>*. That thing holds, near things swing one way and far things the other.

The [full technical write-up](docs/HOW-IT-WORKS.md) has the projection, the edge model, the matching cost, the crop solver and the export timing.

## What it does

| Motion | What the lens does |
| --- | --- |
| **Wiggle** | Steps through four lenses, 1-2-3-4-3-2 |
| **Glide** | Slides smoothly from side to side |
| **Orbit** | Circles the still point |
| **Vertigo** | Pulls back while zooming in |
| **Focus** | Pulls focus from near to far |
| **Reframe** | Follows your finger, or the tilt of the phone |

- **Three settings:** depth, speed and blur, on one dial.
- **Four ways to save:** MP4 video, looping GIF, full-size photo, or a Gaussian splat (`.ply`) for 3D viewers.
- **Camera controls:** flip and flash. If the browser can't reach the phone's torch, the flash is simulated from the measured depth, so near things light up more than far things.
- **Always a way in:** if live view is blocked, the shutter opens the phone's own camera instead.

![Porcelain and chrome hands reaching for a phone](https://cdn.jsdelivr.net/gh/lucabrbi/dispar@8b4780de906d66d97dd2bafc05201f04f2922f49/media/chorus.jpg)

## Eight test scenes

![All eight scenes in the app](https://cdn.jsdelivr.net/gh/lucabrbi/dispar@8b4780de906d66d97dd2bafc05201f04f2922f49/media/scenes.jpg)

I didn't want to put anyone's face in a repo, so the pictures here are 3D scenes built in Blender. DISPAR was given each one as a flat image through its camera input, and told nothing about the real geometry. Every wiggle, depth map and phone screen shown is its genuine output. The phone itself and the rooms around it are renders.

The scene files are in [`scenes/`](scenes), and the film is made by the code in [`film/`](film), including its soundtrack: 120 beats a minute, so one sweep of the four lenses lasts exactly one beat.

## Run it yourself

```bash
npm install
npm run dev
```

Browsers only allow the camera on `https` or `localhost`, so to try it on a phone, use the [live site](https://dispar-camera.netlify.app) or your own `https` address.

```bash
npm run build
```

That writes a static site to `dist/`. The headers in `public/_headers` matter: they keep the page isolated so the processor path can use several threads.

## What it can't do yet

- **It guesses.** The depth and the hidden background are estimates. Glass, mirrors, loose hair and very fine gaps can still go wrong, and flaws show more with Depth turned right up.
- **The first visit is a big download.** The depth network is 19 to 27 MB, plus the engine that runs it. The network is then kept on the device.
- **Speed depends on the device.** On an M4 Pro Mac, a photo takes about 1 to 3 seconds using the graphics chip, and about 5 to 7 seconds in Safari's engine on a single processor thread.
- **Phones vary.** The automated tests use desktop Chrome and Safari's engine with a simulated camera. Flash, tilt and the share sheet have to be checked by hand on a real phone.

## Credits

Designed and made by **Luca Barbieri**. The app, scenes, film and images are © 2026 Luca Barbieri.

It stands on work by others, under their own licences: [Depth Anything V2 Small](https://github.com/DepthAnything/Depth-Anything-V2) for depth (Apache 2.0), [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT), [Mediabunny](https://github.com/Vanilagy/mediabunny) (MPL 2.0), [gifenc](https://github.com/mattdesl/gifenc) (MIT) and the [Tomorrow](https://fonts.google.com/specimen/Tomorrow) typeface (OFL 1.1). The film also uses [three.js](https://threejs.org) (MIT), and the scenes start from Blender Studio's Human Base Meshes (CC0). Details are in [`public/licences.txt`](public/licences.txt) and [`licences/`](licences).
