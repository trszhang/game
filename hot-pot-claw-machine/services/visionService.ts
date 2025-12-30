import { FilesetResolver, HandLandmarker, DrawingUtils } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/+esm";

let handLandmarker: HandLandmarker | undefined;
let runningMode: "IMAGE" | "VIDEO" = "VIDEO";

export const createHandLandmarker = async () => {
  const vision = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
  );
  
  handLandmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
      delegate: "GPU"
    },
    runningMode: runningMode,
    numHands: 1
  });
  return handLandmarker;
};

export const detectHand = (video: HTMLVideoElement, timestamp: number) => {
  if (!handLandmarker) return null;
  const result = handLandmarker.detectForVideo(video, timestamp);
  return result;
};

export const isFist = (landmarks: any[]) => {
  // Simple heuristic: Fingers curled in. 
  // Compare tip y to pip y (proximal interphalangeal joint)
  // 8 (Index tip) > 6 (Index PIP) means curled down (in normalized coords, y increases downwards?)
  // Actually, let's use distance from wrist (0) to tips vs wrist to MCP.
  
  const wrist = landmarks[0];
  const tips = [8, 12, 16, 20]; // Index, Middle, Ring, Pinky
  const mcp = [5, 9, 13, 17]; // Knuckles
  
  let curledCount = 0;
  
  // Calculate Euclidean distance
  const dist = (p1: any, p2: any) => Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));

  for (let i = 0; i < 4; i++) {
    if (dist(landmarks[tips[i]], wrist) < dist(landmarks[mcp[i]], wrist)) {
      curledCount++;
    }
  }

  // Thumb is tricky, check if tip (4) is close to pinky mcp (17) or just check index/middle/ring/pinky
  return curledCount >= 3; 
};

export const isOpenPalm = (landmarks: any[]) => {
    const wrist = landmarks[0];
    const tips = [8, 12, 16, 20];
    const mcp = [5, 9, 13, 17];
    
    // Calculate Euclidean distance
    const dist = (p1: any, p2: any) => Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
  
    let extendedCount = 0;
    for (let i = 0; i < 4; i++) {
      if (dist(landmarks[tips[i]], wrist) > dist(landmarks[mcp[i]], wrist) * 1.2) { // 1.2 tolerance
        extendedCount++;
      }
    }
    return extendedCount >= 4;
};