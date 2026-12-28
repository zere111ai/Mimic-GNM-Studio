// SPDX-License-Identifier: Apache-2.0
import { DEFAULT_XPBD_PARAMS, GUIDE_BYTES, GUIDE_FLOATS, GUIDE_GROUP_SIZE, GUIDE_KNOTS, MAX_GUIDES, MAX_SIM_STEPS, POSE_BYTES, SIM_STEP, STATION_BYTES, STATION_FLOATS, WIND_THRESHOLD, XPBD_UNIFORM_BYTES, } from './abi.js';
import kernel from './kernel.js';
export * from './abi.js';
function checkLimit(name, required, limit) {
    if (!(required <= limit))
        throw new RangeError(`XPBD needs ${required} ${name}; device limit is ${limit}`);
}
/** Compile both entry points once on a borrowed device. */
export async function createGuideSolver(device) {
    const limits = device.limits;
    checkLimit('workgroup X size', GUIDE_GROUP_SIZE, limits.maxComputeWorkgroupSizeX);
    checkLimit('invocations per workgroup', GUIDE_GROUP_SIZE, limits.maxComputeInvocationsPerWorkgroup);
    // WGSL arrays of vec3<f32> have a 16-byte stride, not 12.
    checkLimit('workgroup bytes', GUIDE_GROUP_SIZE * GUIDE_KNOTS * 16, limits.maxComputeWorkgroupStorageSize);
    checkLimit('storage bindings', 3, limits.maxStorageBuffersPerShaderStage);
    checkLimit('uniform bytes', XPBD_UNIFORM_BYTES, Math.min(limits.maxUniformBufferBindingSize, limits.maxBufferSize));
    const module = device.createShaderModule({ label: 'xpbd.wgsl', code: kernel });
    const info = await module.getCompilationInfo();
    const errors = info.messages.filter(m => m.type === 'error');
    if (errors.length) {
        throw new Error(errors.map(m => `[xpbd.wgsl:${m.lineNum}:${m.linePos}] ${m.message}`).join('\n'));
    }
    const visibility = GPUShaderStage.COMPUTE;
    const layout = device.createBindGroupLayout({ entries: [
            { binding: 0, visibility, buffer: { type: 'uniform', minBindingSize: XPBD_UNIFORM_BYTES } },
            { binding: 1, visibility, buffer: { type: 'read-only-storage' } },
            { binding: 2, visibility, buffer: { type: 'storage' } },
            { binding: 3, visibility, buffer: { type: 'storage' } },
        ] });
    const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
    const compile = (entryPoint) => device.createComputePipelineAsync({
        label: entryPoint, layout: pipelineLayout, compute: { module, entryPoint },
    });
    const [step, pose] = await Promise.all([compile('xpbd_step'), compile('build_guide_pose')]);
    const pipelines = { layout, step, pose };
    return { createRig: (input, space) => new Rig(device, pipelines, input, space) };
}
function validateGuides({ xpbdGuideCount: count, xpbdGuides: data }, limits) {
    if (!Number.isInteger(count) || count < 0 || count > MAX_GUIDES) {
        throw new RangeError(`Invalid XPBD guide count: ${count}`);
    }
    if (!(data instanceof Float32Array) || data.length !== count * GUIDE_FLOATS) {
        throw new RangeError(`Expected ${count * GUIDE_FLOATS} Float32 guide words`);
    }
    checkLimit('workgroups', Math.ceil(count / GUIDE_GROUP_SIZE), limits.maxComputeWorkgroupsPerDimension);
    const capacity = Math.min(limits.maxBufferSize, limits.maxStorageBufferBindingSize);
    checkLimit('rest/state bytes', Math.max(STATION_BYTES, count * GUIDE_BYTES), capacity);
    checkLimit('pose bytes', Math.max(STATION_BYTES, count * POSE_BYTES), capacity);
    const groupParticles = GUIDE_GROUP_SIZE * GUIDE_KNOTS;
    for (let guide = 0; guide < count; ++guide) {
        let free = false;
        for (let knot = 0; knot < GUIDE_KNOTS; ++knot) {
            const station = guide * GUIDE_KNOTS + knot;
            const i = station * STATION_FLOATS;
            for (let j = 0; j < STATION_FLOATS; ++j) {
                if (!Number.isFinite(data[i + j]))
                    throw new RangeError(`Non-finite guide word ${i + j}`);
            }
            const mass = data[i + 3], length = data[i + 4], arc = data[i + 5], pin = data[i + 6];
            // xpbd_step indexes firstFree - 1. Pinned particles never write shared positions.
            if (mass < 0 || (knot === 0 && mass !== 0) || (free && mass === 0)) {
                throw new RangeError(`Guide ${guide} must have a contiguous pinned prefix and nonnegative inverse masses`);
            }
            free = mass > 0;
            if (length < 0 || arc < 0 || pin < 0 || pin > 1 || (knot > 0 && arc < data[i - STATION_FLOATS + 5])) {
                throw new RangeError(`Invalid guide material at station ${station}`);
            }
            const encoded = data[i + 7];
            if (encoded === 0)
                continue;
            const mate = encoded - 1;
            if (!Number.isInteger(mate) || mate < 0 || mate >= count * GUIDE_KNOTS || !free ||
                Math.floor(mate / GUIDE_KNOTS) === guide || Math.floor(mate / groupParticles) !== Math.floor(station / groupParticles) ||
                !(data[mate * STATION_FLOATS + 3] > 0) || data[mate * STATION_FLOATS + 7] !== station + 1) {
                throw new RangeError(`Invalid XPBD mate at station ${station}: expected reciprocal free particles on distinct guides in one workgroup`);
            }
        }
    }
}
function checkFloat(x, name, positive = false) {
    if (!Number.isFinite(x) || !Number.isFinite(Math.fround(x)) || (positive && !(Math.fround(x) > 0))) {
        throw new RangeError(`Invalid ${name}: ${x}`);
    }
}
function checkVector(v, size, name, positive = false) {
    if (v.length !== size)
        throw new RangeError(`Expected ${size} components for ${name}`);
    for (let i = 0; i < size; ++i)
        checkFloat(v[i], name, positive);
}
/** Write the immutable head frame once. Unfitted rigs keep all twelve tail words zero. */
function writeSpace(f, space, count) {
    const center = space.collider ? space.collider.headCenter : space.headCenter;
    const radius = space.collider ? space.collider.skullRadius : space.headRadius;
    checkVector(center, 3, 'head center');
    checkFloat(radius, 'head radius', true);
    checkVector(space.frontDir, 3, 'front direction');
    const [x, y, z] = space.frontDir;
    // Rigid facial previews can face ±Z; only active guides construct a horizontal anatomy frame.
    if ((count > 0 && z !== 0) || Math.abs(Math.hypot(x, y, z) - 1) > 1e-5) {
        throw new RangeError('Expected a unit front direction, horizontal for simulated guides');
    }
    checkFloat(space.worldUnitsPerMeter, 'world units per meter', true);
    f.set(center, 8);
    f[11] = radius;
    f.set(space.frontDir, 12);
    f[15] = space.worldUnitsPerMeter;
    const c = space.collider;
    if (!c)
        return;
    checkVector(c.headRadii, 3, 'head radii', true);
    checkVector(c.neckCenterXY, 2, 'neck center');
    checkFloat(c.neckZBottom, 'neck bottom');
    checkFloat(c.neckZTop, 'neck top');
    const hasNeck = c.neckZTop > c.neckZBottom;
    checkVector(c.neckBottomRadiiXY, 2, 'bottom neck radii', hasNeck);
    checkVector(c.neckTopRadiiXY, 2, 'top neck radii', hasNeck);
    f.set(c.headRadii, 36);
    f[39] = 1;
    f[40] = c.neckCenterXY[0] - center[0];
    f[41] = c.neckCenterXY[1] - center[1];
    f[42] = c.neckZBottom - center[2];
    f[43] = c.neckZTop - center[2];
    for (let i = 40; i < 44; ++i)
        checkFloat(f[i], 'relative neck span');
    f.set(c.neckBottomRadiiXY, 44);
    f.set(c.neckTopRadiiXY, 46);
}
function checkMaterial(m) {
    checkFloat(m.damping, 'damping');
    checkFloat(m.stiffness, 'stiffness');
    checkFloat(m.wind, 'wind');
    if (m.damping < 0 || m.damping > 1 || m.stiffness < 0 || m.stiffness > 1 || m.wind < 0 || m.wind > 1.5) {
        throw new RangeError('XPBD material out of range');
    }
}
function checkHead(head) {
    checkVector(head.rotation, 4, 'head rotation');
    if (Math.abs(Math.hypot(...head.rotation) - 1) > 1e-5)
        throw new RangeError('Expected unit head quaternion');
    checkVector(head.translation, 3, 'head translation');
    checkVector(head.orbitAccel, 3, 'orbit acceleration');
}
function settleDamping(remaining) {
    const t = Math.max(0, Math.min(1, 1 - remaining / 1.2));
    return 6 * (t * t * t * (10 + t * (-15 + t * 6)));
}
class Rig {
    device;
    pipelines;
    guideCount;
    poseBuffer;
    uniform;
    bindings;
    buffers = [];
    recorded = new WeakSet();
    words = new ArrayBuffer(XPBD_UNIFORM_BYTES);
    u32 = new Uint32Array(this.words);
    f32 = new Float32Array(this.words);
    initialized = false;
    ready = false;
    destroyed = false;
    lastMs;
    accumulator = 0;
    remaining = 0;
    constructor(device, pipelines, input, space) {
        this.device = device;
        this.pipelines = pipelines;
        validateGuides(input, device.limits);
        this.guideCount = input.xpbdGuideCount;
        writeSpace(this.f32, space, this.guideCount);
        this.u32[0] = this.guideCount;
        this.f32[4] = SIM_STEP;
        const allocate = (label, size, usage, mappedAtCreation = false) => {
            const buffer = device.createBuffer({ label, size, usage, mappedAtCreation });
            this.buffers.push(buffer);
            return buffer;
        };
        const restBytes = Math.max(STATION_BYTES, this.guideCount * GUIDE_BYTES);
        const poseBytes = Math.max(STATION_BYTES, this.guideCount * POSE_BYTES);
        const { STORAGE, UNIFORM, COPY_DST } = GPUBufferUsage;
        try {
            this.uniform = allocate('XPBD uniforms', XPBD_UNIFORM_BYTES, UNIFORM | COPY_DST);
            const rest = allocate('XPBD rest', restBytes, STORAGE, true);
            try {
                // Copy exactly the view, not its potentially much larger backing allocation.
                new Float32Array(rest.getMappedRange()).set(input.xpbdGuides);
            }
            finally {
                rest.unmap();
            }
            const state = allocate('XPBD state', restBytes, STORAGE);
            this.poseBuffer = allocate('XPBD pose', poseBytes, STORAGE);
            this.bindings = device.createBindGroup({
                layout: pipelines.layout,
                entries: [this.uniform, rest, state, this.poseBuffer].map((buffer, binding) => ({ binding, resource: { buffer } })),
            });
        }
        catch (error) {
            this.destroy();
            throw error;
        }
    }
    get poseReady() { return this.ready; }
    assertLive() {
        if (this.destroyed)
            throw new Error('XPBD rig has been destroyed');
    }
    wake(seconds) {
        this.assertLive();
        if (!Number.isFinite(seconds) || seconds < 0)
            throw new RangeError('Invalid settle duration');
        this.remaining = Math.max(this.remaining, seconds);
    }
    resetClock() {
        this.assertLive();
        this.lastMs = undefined;
        this.accumulator = 0;
    }
    encodeReset(encoder, head, emitPose, material = DEFAULT_XPBD_PARAMS) {
        this.assertLive();
        checkMaterial(material);
        this.encode(encoder, head, material, 0, 0, emitPose);
        this.resetClock();
        this.remaining = 0;
        this.initialized = true;
    }
    encodeFrame(encoder, nowMs, drive, sampleHead) {
        this.assertLive();
        if (!this.initialized)
            throw new Error('Call encodeReset before the first XPBD frame');
        if (!Number.isFinite(nowMs))
            throw new RangeError('Invalid frame timestamp');
        checkMaterial(drive);
        const wind = this.guideCount > 0 && drive.wind > WIND_THRESHOLD;
        const settling = !drive.shaking && !wind;
        if (!drive.enabled || (settling && this.remaining <= 0)) {
            this.lastMs = nowMs;
            this.accumulator = 0;
            return { active: false, advanced: false, settled: false, steps: 0, dt: 0 };
        }
        const elapsed = this.lastMs === undefined ? 1 / 60 : Math.max(0, (nowMs - this.lastMs) * 0.001);
        const available = Math.min(this.accumulator + elapsed, SIM_STEP * MAX_SIM_STEPS);
        const steps = Math.min(MAX_SIM_STEPS, Math.floor(available / SIM_STEP + 1e-7));
        const dt = steps * SIM_STEP;
        const remaining = settling ? Math.max(0, this.remaining - dt) : this.remaining;
        if (steps > 0) {
            const extraDamp = settling ? settleDamping(remaining) : 0;
            this.encode(encoder, sampleHead(dt), drive, steps, extraDamp, true);
        }
        this.lastMs = nowMs;
        this.accumulator = Math.max(0, available - dt);
        this.remaining = remaining;
        return { active: true, advanced: steps > 0, settled: settling && remaining === 0, steps, dt };
    }
    encode(encoder, head, material, steps, extraDamp, emitPose) {
        checkHead(head);
        if (!this.guideCount)
            return;
        // Queue writes precede the entire submission, not the next encoded dispatch.
        if (this.recorded.has(encoder))
            throw new Error('Only one XPBD update per rig per submission');
        this.recorded.add(encoder);
        const reset = steps === 0;
        this.u32[1] = steps;
        this.u32[2] = reset ? 1 : 0;
        const f = this.f32;
        f[5] = 1.8 + 6.5 * material.damping;
        f[6] = 0.72 + 0.26 * material.stiffness;
        f[7] = material.wind;
        // Keep previous values in the rig's own words, even if the host reuses mutable samples.
        if (!reset) {
            f.copyWithin(16, 20, 24);
            f.copyWithin(24, 28, 32);
        }
        f.set(head.rotation, 20);
        f.set(head.translation, 28);
        if (reset) {
            f.set(head.rotation, 16);
            f.set(head.translation, 24);
        }
        f.set(head.orbitAccel, 32);
        f[35] = extraDamp;
        this.device.queue.writeBuffer(this.uniform, 0, this.words);
        const groups = Math.ceil(this.guideCount / GUIDE_GROUP_SIZE);
        this.dispatch(encoder, this.pipelines.step, groups);
        if (emitPose)
            this.dispatch(encoder, this.pipelines.pose, groups);
        this.ready = emitPose;
    }
    dispatch(encoder, pipeline, groups) {
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, this.bindings);
        pass.dispatchWorkgroups(groups);
        pass.end();
    }
    destroy() {
        if (this.destroyed)
            return;
        this.destroyed = true;
        this.ready = false;
        while (this.buffers.length)
            this.buffers.pop().destroy();
    }
}
