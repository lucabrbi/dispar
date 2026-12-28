# How DISPAR works

One photo goes in. Within a few seconds there is a small scene that can be filmed from any nearby lens position. This page follows a photo through every stage, with the numbers the code uses.

[![Six stages of one photo](../media/steps.jpg)](https://github.com/user-attachments/assets/fca9210d-5f24-43d2-a601-a3ba887f0882)

<sub>Click to watch these six stages move.</sub>

| Stage | File | Runs on |
| --- | --- | --- |
| Shoot | [`src/camera.ts`](../src/camera.ts) | Main thread |
| Measure | [`src/engine/model.ts`](../src/engine/model.ts) | Worker, WebGPU or WebAssembly |
| Snap | [`src/engine/depth.ts`](../src/engine/depth.ts) | Worker |
| Split and paint | [`src/engine/layers.ts`](../src/engine/layers.ts) | Worker |
| Mesh | [`src/engine/scene.ts`](../src/engine/scene.ts) | Worker |
| Render | [`src/render/`](../src/render) | WebGL 2 |
| Motion and crop | [`src/motion.ts`](../src/motion.ts) | Main thread |
| Export | [`src/export/save.ts`](../src/export/save.ts) | WebCodecs |

## 1. Shoot

DISPAR asks for a 2880 × 2160 stream. If the browser can take a larger still, it uses that. Otherwise it takes three frames in a row, scores each with a Laplacian (sharp pictures have strong second derivatives) and keeps the sharpest.

The photo stays at up to 3072 pixels on its long side for the final picture. The analysis runs on a copy 1024 pixels long, so a 3:4 photo has 768 × 1024 = 786,432 depth points.

## 2. Measure

Depth Anything V2 Small estimates **disparity**, which is proportional to one over distance. Its input sides must be multiples of 14. The short side depends on the device:

| Path | Short side |
| --- | --- |
| WebGPU, standard | 518 |
| WebGPU, fast phone | 644 |
| WebGPU, fast computer | 770 |
| Processor only | 392 |

At start-up the app times a blank run and only moves to the larger size if the device is quick enough. A marker is saved while it tries. If the page dies during the attempt, the next visit sees the marker and stays on the standard size.

The result is stretched to 0–1 using a histogram that ignores the most extreme 0.4% at the far end and 0.2% at the near end, so one stray pixel can't flatten the scene.

## 3. Snap

Depth networks give soft edges that miss the true outline by several pixels. Move the lens and that error becomes a torn rim. Snapping happens in four steps.

**Find the steps.** A sliding minimum and maximum (van Herk's method, constant time per pixel at any radius) marks every pixel whose neighbourhood spans more than 0.04 in disparity.

**Model both sides.** For each marked pixel, nearby pixels that are clearly near or clearly far build two Gaussian-weighted colour models, each with a mean μ and variance σ². The pixel's colour *c* is scored against both:

$$e_{near}=\frac{\lVert c-\mu_{near}\rVert^2}{\sigma_{near}^2},\qquad e_{far}=\frac{\lVert c-\mu_{far}\rVert^2}{\sigma_{far}^2}$$

Colour only gets a say when the two sides truly look different:

$$trust=\frac{\lVert\mu_{near}-\mu_{far}\rVert^2}{\lVert\mu_{near}-\mu_{far}\rVert^2+\sigma_{near}^2+\sigma_{far}^2}$$

The score combines the original depth with that evidence, and a steep sigmoid sends the pixel to one side. This runs twice, with a 3 × 3 median after each pass.

**Claim and settle.** Depth often stops just short of a hairline. In the claim step, the nearer object takes bordering pixels that share its colours. In the settle step, each edge pixel joins the side most of its similar-coloured neighbours are on, which smooths the outline.

**Join.** Some depth steps have no visible outline, such as a finger meeting its own palm. Tearing there looks wrong. Where the colours on both sides match, the step becomes a short slope that bends instead.

## 4. Split

Behind every object is a strip the camera never saw. Its width depends on how far the lens will move and how big the depth step is, so DISPAR starts at each edge and walks inwards underneath the object. It carries the background's depth with it and stops at

$$reach = 0.105\,W\,\Delta d + 5 \text{ pixels}$$

where *W* is the width of the analysis copy. Nothing beyond that can come into view, so no time is spent painting it. The canvas also gains a 7% border for movement at the frame's edge.

## 5. Paint

The hidden strip is filled by a PatchMatch-style search on an image pyramid of up to six levels. Colour first grows in at the coarsest level. Each finer level then looks for the best 5 × 5 patch elsewhere in the photo by propagating good neighbours and sampling at random.

The matching cost for target *i* and source *s* has four parts:

$$C(i,s)=\sum_{patch} w\lVert c_i-c_s\rVert^2+\lambda_d\,(d_s-d_i)^2+\lambda_x\lVert s-i\rVert^2+\lambda_g\lVert c_s-g_i\rVert^2$$

- **Texture.** Known pixels count three times as much as guesses.
- **Depth.** λ<sub>d</sub> is 7.5 times larger when the source is nearer than the target. This keeps foreground out of the background.
- **Distance.** Nearby texture is usually the right texture.
- **Guide.** *g* is the plain colour carried up from the coarser level, so a stray detail isn't cloned into an empty wall.

Each painted pixel remembers where it was copied from. The renderer uses that address to add fine grain back from the full-size photo.

## 6. Render

A one-off pass lifts depth to as much as 2048 pixels, weighting neighbours by distance and by how closely their colours match. Then two meshes are drawn, back to front:

- **The back layer** carries the painted photo.
- **The front layer** is stretched slightly past every outline. The pixel shader then cuts the true edge with a soft alpha. The outline comes from the image and not from the triangles, so it stays smooth.

Disparity becomes distance with the farthest point at 0.18 of the nearest one's inverse depth:

$$\frac{1}{Z}=0.18+0.82\,d$$

For a lens that moves sideways, the full perspective projection reduces to the line in the README: Δu = x (d<sub>still</sub> − d). Movement is linear in disparity, which is why the still point holds perfectly.

**Vertigo** moves the camera back while narrowing the view by the matching factor. Here *z* is the camera's position along its line of sight, negative as it backs away, and Z<sub>still</sub> is the still point's distance:

$$f=\frac{Z_{still}-z}{Z_{still}}$$

The still point keeps its size while everything else stretches away.

**Blur** takes 63 samples on a golden-angle spiral. Each is weighted by its own circle of confusion, so a sharp subject doesn't bleed into a soft background. Bright points count for more, as they do in a real lens. If the browser can't reach the phone's torch, **flash** is simulated with the inverse square of distance, so near things light up and far things don't.

![Four lens positions firing in turn](../media/lenses.svg)

## 7. Crop

When the lens moves, the edge of the photo swings into view. A fixed crop would waste picture, so DISPAR works out the smallest one that is safe. It samples 196 points around the border, projects them through 16 moments of the chosen motion, and zooms by the worst case, up to a limit of 1.4. Change the motion, depth or still point and the crop is solved again.

## 8. Save

- **MP4.** H.264 at up to 1080 pixels on the short side. A wiggle at 12 steps a second is written at 24 frames a second, so each step is exactly two frames.
- **GIF.** GIF only counts in hundredths of a second, and 1/12 s is 8.33 of them. DISPAR spreads the rounding as 8, 9, 8, 8, 9, 8, so the loop keeps perfect time. Each frame has its own palette and an 8 × 8 ordered dither.
- **Photo.** The current view at the photo's own size.
- **3D splat.** A standard Gaussian splat `.ply`: one splat for each sampled point of the photo, plus the painted background behind it. The example scenes hold around half a million each.

## Privacy

There is no server to send a photo to. The page is static files, and its Content Security Policy only allows connections back to the site itself, to fetch the app and the depth network.

## Tests

With Chrome installed, and a Motion JPEG file to stand in for the camera:

```bash
npm run build
```

```bash
npm run serve
```

Then, in a second terminal:

```bash
node test/flow.mjs /tmp camera.mjpeg phone
```

[`flow.mjs`](../test/flow.mjs) shoots, develops, uses every dial and motion by touch, checks that the picture really moves on screen, and saves all four formats. It has four screen sizes: `phone`, `small`, `land` and `desk`. [`capture.mjs`](../test/capture.mjs) collected the screens and depth data used in the images and film.
