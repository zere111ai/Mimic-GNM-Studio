import { type FrameStepResult, type GuideSpace, type HeadMotionSample, type PackedGuides, type SolverDrive, type XpbdParams } from './abi.js';
export * from './abi.js';
type Material = Pick<XpbdParams, 'damping' | 'stiffness' | 'wind'>;
export interface GuideSolver {
    /** Uploads synchronously. The source arrays can be released immediately. */
    createRig(input: PackedGuides, space: GuideSpace): GuideRig;
}
export interface GuideRig {
    readonly guideCount: number;
    /** Borrowed storage buffer, valid until destroy(). Never destroy it separately. */
    readonly poseBuffer: GPUBuffer;
    readonly poseReady: boolean;
    /** Initialize state before stepping. Emit the identity pose for direct vertex consumers. */
    encodeReset(encoder: GPUCommandEncoder, head: HeadMotionSample, emitPose: boolean, material?: Material): void;
    /** One update per rig per submission. The caller owns the encoder and submission. */
    encodeFrame(encoder: GPUCommandEncoder, nowMs: number, drive: SolverDrive, sampleHead: (dt: number) => HeadMotionSample): FrameStepResult;
    wake(seconds: number): void;
    resetClock(): void;
    destroy(): void;
}
/** Compile both entry points once on a borrowed device. */
export declare function createGuideSolver(device: GPUDevice): Promise<GuideSolver>;
