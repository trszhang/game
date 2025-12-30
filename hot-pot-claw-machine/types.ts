// src/types.ts

export enum GameState {
  START = 'START',
  PLAYING = 'PLAYING',
  GAME_OVER = 'GAME_OVER',
}

export enum ClawState {
  IDLE = 'IDLE',
  DESCENDING = 'DESCENDING',
  GRABBING = 'GRABBING',
  ASCENDING = 'ASCENDING',
  HOLDING = 'HOLDING',
}

export interface Point {
  x: number;
  y: number;
}

export interface Ingredient {
  id: string;
  name: string;
  imageUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  isHeld: boolean;
  isInPot: boolean;
  floatOffset?: number;
  velocity?: Point;
}

export interface HandGesture {
  isDetected: boolean;
  x: number; // 0.0 to 1.0 (screen width ratio)
  y: number;
  isFist: boolean;
  isOpenPalm: boolean;
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  // 以下是霸王茶姬版需要的额外属性，设为可选
  rot?: number;
  vRot?: number;
}

export interface CustomIngredientData {
  id: string;
  url: string;
}