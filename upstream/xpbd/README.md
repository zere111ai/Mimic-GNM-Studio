# @baitouwuya/webgpu-xpbd

A WebGPU reduced-guide solver for strands and hair cards. The ESM bundle embeds WGSL;
the browser compiles it on your device. No Blender, WASM, Three.js or bundler plugin
is required. TypeScript users need WebGPU ambient declarations (e.g. `@webgpu/types`).

## Integration

```ts
import { createGuideSolver, DEFAULT_XPBD_PARAMS, type HeadMotionSample } from '@baitouwuya/webgpu-xpbd';

const solver = await createGuideSolver(device); // reuse for all rigs on this GPUDevice
const rig = solver.createRig({ xpbdGuideCount, xpbdGuides }, {
  headCenter: [0, 0, 0], headRadius: 0.095, frontDir: [0, -1, 0], worldUnitsPerMeter: 1,
});
const rest: HeadMotionSample = { rotation: [0, 0, 0, 1], translation: [0, 0, 0], orbitAccel: [0, 0, 0] };
const reset = device.createCommandEncoder();
rig.encodeReset(reset, rest, true); // true: build a pose even before the first card draw
// Strands can pass false and bypass skinning until rig.poseReady.
device.queue.submit([reset.finish()]);

const drive = { ...DEFAULT_XPBD_PARAMS, shaking: false };
rig.wake(3); // seconds of settling; wind and shaking keep the simulation active
function frame(nowMs: number) {
  const encoder = device.createCommandEncoder();
  const result = rig.encodeFrame(encoder, nowMs, drive, dt => sampleHead(dt));
  // Encode skinning and drawing here. Read rig.poseBuffer after the compute passes.
  device.queue.submit([encoder.finish()]);
  if (result.active) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

- The host supplies `sampleHead(dt)` once per advancing frame: absolute unit XYZW rotation,
  translation in world units and orbit acceleration in m/s². Apply UI inertia in the host.
  `dt` is simulated seconds (720 Hz, at most 16 steps). `advanced` includes rigid head motion;
  `settled` marks the final damping step. Use `resetClock()` on resume. Reset when disabling.
- Pass either `headCenter` + `headRadius` or `collider: FittedCollider`. World axes are
  right-handed Z-up. Fitted coordinates are absolute; `neckZTop <= neckZBottom` omits the neck.
- `createRig` copies inputs synchronously. Stage it in the host's WebGPU error scopes; thrown
  failures release partial allocations. Destroy a returned rig if scope validation or staging fails.
  Each rig owns rest, state, pose and a 192-byte uniform. Submit before encoding another update
  for the same rig, **even across encoders**: queue writes precede all passes in a submission.
  After the last submission, call `rig.destroy()` (idempotent). The device remains caller-owned.

## Physics layout 1

Import `@baitouwuya/webgpu-xpbd/abi` in workers for constants, types and UI normalization.
Up to 1,800 guides, 16 knots each, in fixed groups of 32 guides. Each rest knot is eight
f32s: `xyz, inverseMass, nextLength, arcFromPin, pinWeight, globalMateIndexPlusOne`.
Every guide begins with a hard-pinned prefix. Zero means no mate; nonzero mates must be
reciprocal free knots on different guides in the same group. Do not reorder after pairing.

`poseBuffer` is read-only to consumers: 17 × 32 bytes per guide, each station
`displacementXYZ, 0, swingXYZW` in the co-moving head frame. Stations 0–15 are local;
16 is the broad director. Apply the head transform once. Zero guides use a 32-byte placeholder.
Skin records (`guide, knot, hold, localSwing, restOffsetXYZ, 0`) and skinning remain renderer-owned.

## Build and pack from the package directory

```sh
npx --yes pnpm@10.28.0 install --frozen-lockfile
npx --yes pnpm@10.28.0 run build
node --test tests/solver.test.mjs
npx --yes pnpm@10.28.0 pack --pack-destination build
```

Distribute the versioned `.tgz`, not a sibling checkout. Apache-2.0; see `LICENSE`.
