"""Isolated LiteRT inference. Never import the model runtime into ComfyUI."""
import os, sys
from pathlib import Path
here = Path(__file__).resolve().parent
sys.path[:0] = [str(here/'runtime'), str(here/'deps'),
                str(here.parent/'ComfyUI-LHNodes'/'gnm_studio'/'deps')]
import numpy as np
from PIL import Image
from gnm.prediction.predictors import gmr, landmarks
from gnm.prediction.predictors.backends import tflite
from gnm.prediction.predictors.core.camera import PinholeIntrinsics
from gnm.prediction.predictors.detectors.sliding_window_detector import SlidingWindowDetector
from gnm.prediction.predictors.trackers.landmark_tracker import LandmarkTracker


def estimate(root, work, mode):
    options = tflite.TFLiteOptions(num_threads=min(os.cpu_count() or 1, 6))
    glr = landmarks.LandmarkModel.from_custom_dir(root/'glr-v4', backend_options=options)
    detector = SlidingWindowDetector(model=glr, overlap=0.5)
    model = gmr.GMRModel.from_custom_dir(root/'gmr-v4',
        signature='inference_with_camera_to_image', backend_options=options)
    predictions = []
    indices = []
    frames = sorted(work.glob('frame*.png'))
    def track(batch):
        tracker = LandmarkTracker(model=glr, detector=detector, refinement_steps=1,
            percentile_change_threshold=300., verbose=False)
        tubes = tracker.track_in_video(batch)
        return tubes[0].boxes if tubes else [None]*len(batch)

    def read(path):
        with Image.open(path) as im:
            return np.array(im.convert('RGB'))

    boxes = track([read(path) for path in frames]) if mode == 'video' else None
    for i, path in enumerate(frames):
        frame = read(path)
        box = boxes[i] if boxes is not None else track([frame])[0]
        if box is None:
            continue
        roi = model.roi_from_box(box)
        intrinsics = PinholeIntrinsics.from_image_sizes([frame.shape[1::-1]])
        pred = model.predict_from_rois([frame], [roi], camera_to_image=intrinsics.crop([roi]))
        vec = np.asarray(pred.identity[0], dtype=np.float32).reshape(253)
        if np.isfinite(vec).all():
            predictions.append(vec)
            indices.append(i)
    if not predictions:
        raise ValueError('未检测到人脸 / No face found. Use one clear, unobstructed face.')
    np.savez(work/'result.npz', ids=np.stack(predictions), indices=indices)


if __name__ == '__main__':
    estimate(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3])
