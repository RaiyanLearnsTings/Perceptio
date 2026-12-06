// Webcam + MediaPipe hand tracking in the browser.
// The MediaPipe library and model are downloaded the first time a camera
// game starts, so players who never use the camera never load them.

const MP_VERSION = '0.10.14';
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let landmarkerPromise = null;
let stream = null;
let lastVideoTime = -1;
let lastHands = [];

async function createLandmarker() {
  const { FilesetResolver, HandLandmarker } = await import(`${MP_BASE}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
  });
  try {
    return await HandLandmarker.createFromOptions(fileset, options('GPU'));
  } catch {
    return await HandLandmarker.createFromOptions(fileset, options('CPU'));
  }
}

function cameraErrorMessage(err) {
  if (!navigator.mediaDevices?.getUserMedia) return 'This browser can’t use a camera here.';
  switch (err?.name) {
    case 'NotAllowedError': return 'Camera access was blocked.';
    case 'NotFoundError': return 'No camera was found.';
    case 'NotReadableError': return 'The camera is being used by another app.';
    default: return 'The camera or hand tracker didn’t start.';
  }
}

// Starts the webcam into `video` and loads the hand model.
// Throws an Error with a readable message if anything fails.
export async function startCamera(video) {
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-media');
    landmarkerPromise ??= createLandmarker();
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    await landmarkerPromise;
    lastVideoTime = -1;
    lastHands = [];
  } catch (err) {
    // Let a later attempt retry the model download if that was what failed
    if (err?.name !== 'NotAllowedError') landmarkerPromise = null;
    stopCamera();
    throw new Error(cameraErrorMessage(err));
  }
}

export function stopCamera() {
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
    stream = null;
  }
}

// Returns the hands in the latest video frame as arrays of 21
// {x, y} points in video pixels, mirrored like a selfie view.
export async function detectHands(video) {
  const landmarker = await landmarkerPromise;
  if (!landmarker || video.readyState < 2) return lastHands;
  if (video.currentTime === lastVideoTime) return lastHands;
  lastVideoTime = video.currentTime;

  const result = landmarker.detectForVideo(video, performance.now());
  const vw = video.videoWidth, vh = video.videoHeight;
  lastHands = (result.landmarks || []).map((hand) =>
    hand.map((p) => ({ x: (1 - p.x) * vw, y: p.y * vh })));
  return lastHands;
}

// ============================================================
// Hand geometry helpers (ported from HandTracker.py)
// ============================================================

export const WRIST = 0;
export const INDEX_MCP = 5, INDEX_PIP = 6, INDEX_TIP = 8;   // MCP = knuckle
export const MIDDLE_PIP = 10, MIDDLE_TIP = 12;

const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// A straight finger's tip is much farther from the wrist than its middle joint
function isFingerExtended(hand, tip, pip) {
  return d(hand[WRIST], hand[tip]) > d(hand[WRIST], hand[pip]) * 1.2;
}

export const isIndexUp = (hand) => isFingerExtended(hand, INDEX_TIP, INDEX_PIP);
export const isMiddleUp = (hand) => isFingerExtended(hand, MIDDLE_TIP, MIDDLE_PIP);
export const isHandOpen = (hand) => isIndexUp(hand) && isMiddleUp(hand);
export const handLength = (hand) => d(hand[WRIST], hand[MIDDLE_TIP]);
