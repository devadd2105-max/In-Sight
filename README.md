# In-Sight: Inside the Camera

An interactive camera engineering lab that shows what happens inside a digital camera when you press the shutter, from the light entering the lens to the file written on the card.

This project does not teach you how to take better photos. It teaches how the camera itself works.

## Experiences

| # | Lab | What you can do |
|---|-----|-----------------|
| 1 | **Press the shutter** | Rotate a generic 3D mirrorless or DSLR camera. Fire it with a mechanical, electronic first-curtain (EFCS) or fully electronic shutter and step through a timeline covering AF, metering, curtain travel, readout, processing, encoding and the card write. Views: external, X-ray, exploded, section cut, isolate, lens only, sensor close-up. Tap any part to inspect it. |
| 2 | **Follow the light** | An exact 2D ray trace through spherical surfaces using Snell's law, with glass dispersion. Shows chromatic and spherical aberration, vignetting, focus and the diffraction limit. Includes a DoF calculator and a focal-length comparison. |
| 3 | **Sensor & readout** | Photons in a Bayer patch and a single-pixel cross-section. A shot-noise and read-noise model showing why ISO is gain, not light. A rolling vs global shutter demo and sensor format comparison. |
| 4 | **Exposure** | A scene driven by EV = log₂(N²/t), with motion blur, thin-lens background blur, noise and clipping all computed from the same numbers. Supports M, A and S modes, has a meter and three challenges. |
| 5 | **Build the photograph** | A 10-stage pipeline: readout → black level → demosaic → white balance → noise reduction → colour matrix → tone → sharpen → JPEG → storage. Includes a RAW vs JPEG rescue experiment. |

Each lab also has quizzes, XP and badges. Progress is saved in the browser.

## Accuracy labels

Everything in the lab is labelled with one of these:

- **VERIFIED**: standard physics or documented fact
- **SIMPLIFIED**: a real mechanism, reduced for teaching
- **ILLUSTRATIVE**: conceptual geometry. The 3D camera is generic and is not a copy of any real model.
- **UNKNOWN**: not enough evidence, so the value is left out

The **Sources** tab lists every claim with its basis and limitations. No camera-specific internal layouts or specifications are included.

## Run it

It is static HTML and JavaScript with no build step.

```
python3 -m http.server
# open http://localhost:8000
```

Or enable GitHub Pages on the `main` branch.

Three.js r128 and OrbitControls load from a CDN for the 3D view.

## Structure

```
index.html        layout and styles
js/app.js         routing, XP, badges, quizzes, claim register
js/camera3d.js    3D camera + capture timeline
js/optics.js      ray tracer, DoF, field of view
js/sensor.js      photosites, noise, rolling shutter, formats
js/exposure.js    exposure simulator + challenges
js/isp.js         image processing pipeline + RAW vs JPEG
```

## Roadmap

Built: modules 1–5 and 8–10, plus partial autofocus. Planned: autofocus lab, image stabilisation lab, camera electronics explorer, photograph autopsy, and verified real-camera models.
