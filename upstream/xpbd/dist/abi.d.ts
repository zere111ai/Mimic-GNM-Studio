export declare const PHYSICS_LAYOUT = 1;
export declare const GUIDE_KNOTS = 16;
export declare const GUIDE_GROUP_SIZE = 32;
export declare const MAX_GUIDES = 1800;
export declare const POSE_STATIONS: number;
export declare const STATION_FLOATS = 8;
export declare const GUIDE_FLOATS: number;
export declare const SKIN_FLOATS = 8;
export declare const STATION_BYTES: number;
export declare const GUIDE_BYTES: number;
export declare const POSE_BYTES: number;
export declare const SKIN_BYTES: number;
export declare const XPBD_UNIFORM_WORDS = 48;
export declare const XPBD_UNIFORM_BYTES: number;
export declare const SIM_STEP: number;
export declare const MAX_SIM_STEPS = 16;
export declare const WIND_THRESHOLD = 0.005;
export interface PackedGuides {
    xpbdGuideCount: number;
    /** Per knot: xyz, inverse mass, next length, free arc, pin weight, global mate index + 1 (0 = none). */
    xpbdGuides: Float32Array;
}
/** Renderer-owned: one record per packed strand parent point or split card vertex. */
export interface PackedSkin {
    /** Guide index (-1 = unbound), fractional knot, hold, local swing flag, rest offset xyz, pad. */
    xpbdSkinBinds: Float32Array;
}
/** Absolute world XYZ; top <= bottom means a fitted skull without a neck. */
export interface FittedCollider {
    headCenter: [number, number, number];
    skullRadius: number;
    headRadii: [number, number, number];
    neckCenterXY: [number, number];
    neckZBottom: number;
    neckZTop: number;
    neckBottomRadiiXY: [number, number];
    neckTopRadiiXY: [number, number];
}
type Vec3 = readonly [number, number, number] | Float32Array | Float64Array;
type Quat = readonly [number, number, number, number] | Float32Array | Float64Array;
export type GuideSpace = {
    /** Unit vector in the right-handed Z-up world; horizontal for simulated guides. */
    frontDir: Vec3;
    worldUnitsPerMeter: number;
} & ({
    collider: FittedCollider;
} | {
    collider?: null;
    headCenter: Vec3;
    headRadius: number;
});
export interface HeadMotionSample {
    /** Unit quaternion in XYZW order. Translation is in world units, acceleration in m/s². */
    rotation: Quat;
    translation: Vec3;
    orbitAccel: Vec3;
}
export interface XpbdParams {
    enabled: boolean;
    inertia: number;
    stiffness: number;
    damping: number;
    wind: number;
}
/** Inertia is applied by the host when it samples the orbit acceleration. */
export interface SolverDrive extends Omit<XpbdParams, 'inertia'> {
    shaking: boolean;
}
export interface FrameStepResult {
    /** Keep scheduling frames, including when not enough time has accrued for one step. */
    active: boolean;
    /** The head sample advanced, even for rigid geometry with zero guides. */
    advanced: boolean;
    /** True only on the last settling frame. */
    settled: boolean;
    steps: number;
    dt: number;
}
export declare const DEFAULT_XPBD_PARAMS: Readonly<XpbdParams>;
/** Fill missing UI settings and clamp to the Studio control ranges. */
export declare function normalizeXpbdParams(input?: Partial<XpbdParams>): XpbdParams;
export {};
