# Third-party combat runtimes

- JoltPhysics.js 1.1.2, the official Emscripten port of Jolt Physics: https://github.com/jrouwe/JoltPhysics.js and https://github.com/jrouwe/JoltPhysics . Vendored single-thread WASM module from the npm release; MIT license in `vendor/jolt/LICENSE`. Single-thread operation avoids requiring cross-origin isolation on the existing website.
- EffekseerForWebGL: https://github.com/effekseer/EffekseerForWebGL . Runtime JS/WASM and the texture-free `Simple_Ring_Shape1.efk` example were retrieved from the project's `docs` folder, upstream revision accb827e32e60d3986fe9924237ebe81d98b55f0. MIT license in `vendor/effekseer/LICENSE`. The example is scaled, accelerated and tinted for short contact rings; no sample audio was downloaded.
- Three.js r180 official addons for environment lighting, post-processing and planar reflections, matching the existing r180 core; existing license at `vendor/three/LICENSE`.

GPU spark motion and the strike/leg IK integration are original project code. No code, character assets or audio from the reference game were copied.
