// Loads Google MediaPipe Tasks Vision on the phone (object detector for the road, face landmarker for the driver).
// Runs fully on the device. Frames are never saved or uploaded.
// The library and models download the first time (about 10 MB) and are then cached by the browser.
// Override locations (for example to host them on stearsafe.com) with:
//   VITE_MEDIAPIPE_BUNDLE, VITE_MEDIAPIPE_WASM, VITE_ROAD_MODEL_URL, VITE_FACE_MODEL_URL
import type { Detection } from '../../../shared/safety/roadWatch';
import { eyesClosedFromBlendshapes, yawFromLandmarks } from '../../../shared/safety/roadWatch';

const env = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {});
const BUNDLE = env.VITE_MEDIAPIPE_BUNDLE || 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/vision_bundle.mjs';
const WASM = env.VITE_MEDIAPIPE_WASM || 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';
const ROAD_MODEL = env.VITE_ROAD_MODEL_URL || 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite';
const FACE_MODEL = env.VITE_FACE_MODEL_URL || 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

type Vision = any;
let visionP: Promise<{ mp: any; fileset: Vision }> | null = null;

async function vision() {
  if (!visionP) {
    visionP = (async () => {
      const mp = await import(/* @vite-ignore */ BUNDLE);
      const fileset = await mp.FilesetResolver.forVisionTasks(WASM);
      return { mp, fileset };
    })();
    visionP.catch(() => { visionP = null; });
  }
  return visionP;
}

export type RoadDetector = { detect: (video: HTMLVideoElement, atMs: number) => Detection[]; close: () => void };
export type FaceReader = { read: (video: HTMLVideoElement, atMs: number) => { eyesClosed: boolean | null; yawDeg: number | null }; close: () => void };

export async function loadRoadDetector(): Promise<RoadDetector> {
  const { mp, fileset } = await vision();
  const od = await mp.ObjectDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: ROAD_MODEL, delegate: 'GPU' },
    runningMode: 'VIDEO',
    scoreThreshold: 0.45,
    maxResults: 8,
  });
  return {
    detect(video, atMs) {
      const w = video.videoWidth || 1, h = video.videoHeight || 1;
      const r = od.detectForVideo(video, atMs);
      return (r?.detections ?? []).map((d: any) => ({
        label: String(d.categories?.[0]?.categoryName ?? ''),
        score: Number(d.categories?.[0]?.score ?? 0),
        box: { x: d.boundingBox.originX / w, y: d.boundingBox.originY / h, w: d.boundingBox.width / w, h: d.boundingBox.height / h },
      }));
    },
    close: () => od.close?.(),
  };
}

export async function loadFaceReader(): Promise<FaceReader> {
  const { mp, fileset } = await vision();
  const fl = await mp.FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
  });
  return {
    read(video, atMs) {
      const r = fl.detectForVideo(video, atMs);
      const shapes: { categoryName: string; score: number }[] = r?.faceBlendshapes?.[0]?.categories ?? [];
      const s = (n: string) => shapes.find((c) => c.categoryName === n)?.score;
      const lm = r?.faceLandmarks?.[0];
      // Landmarks: 1 = nose tip, 33 / 263 = outer eye corners.
      const yaw = lm && lm[1] && lm[33] && lm[263] ? yawFromLandmarks(lm[1].x, lm[33].x, lm[263].x) : null;
      return { eyesClosed: eyesClosedFromBlendshapes(s('eyeBlinkLeft'), s('eyeBlinkRight')), yawDeg: yaw };
    },
    close: () => fl.close?.(),
  };
}
