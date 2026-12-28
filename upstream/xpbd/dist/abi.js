// SPDX-License-Identifier: Apache-2.0
// Worker-safe wire types. No dependency on DOM, GPU objects, or shader source.
export const PHYSICS_LAYOUT = 1;
export const GUIDE_KNOTS = 16;
export const GUIDE_GROUP_SIZE = 32;
export const MAX_GUIDES = 1800;
export const POSE_STATIONS = GUIDE_KNOTS + 1;
export const STATION_FLOATS = 8;
export const GUIDE_FLOATS = GUIDE_KNOTS * STATION_FLOATS;
export const SKIN_FLOATS = 8;
export const STATION_BYTES = STATION_FLOATS * Float32Array.BYTES_PER_ELEMENT;
export const GUIDE_BYTES = GUIDE_KNOTS * STATION_BYTES;
export const POSE_BYTES = POSE_STATIONS * STATION_BYTES;
export const SKIN_BYTES = SKIN_FLOATS * Float32Array.BYTES_PER_ELEMENT;
export const XPBD_UNIFORM_WORDS = 48;
export const XPBD_UNIFORM_BYTES = XPBD_UNIFORM_WORDS * Float32Array.BYTES_PER_ELEMENT;
export const SIM_STEP = 1 / 720;
export const MAX_SIM_STEPS = 16;
export const WIND_THRESHOLD = 0.005;
export const DEFAULT_XPBD_PARAMS = Object.freeze({
    enabled: true, inertia: 1, stiffness: 0.5, damping: 0.14, wind: 0,
});
/** Fill missing UI settings and clamp to the Studio control ranges. */
export function normalizeXpbdParams(input = {}) {
    const value = (key, min, max) => {
        const x = input[key] ?? DEFAULT_XPBD_PARAMS[key];
        if (!Number.isFinite(x))
            throw new RangeError(`Non-finite XPBD ${key}`);
        return Math.max(min, Math.min(max, x));
    };
    return {
        enabled: input.enabled ?? DEFAULT_XPBD_PARAMS.enabled,
        inertia: value('inertia', 0, 2.5), stiffness: value('stiffness', 0, 1),
        damping: value('damping', 0.04, 0.28), wind: value('wind', 0, 1.5),
    };
}
