import React, { useRef, useEffect, useState } from 'react';
import { GameState, ClawState, Ingredient, HandGesture, Point, Particle, CustomIngredientData } from '../types';
import { GAME_CONFIG, INGREDIENTS_DATA, POT_IMAGE_URL } from '../constants';

interface GameEngineProps {
  gameState: GameState;
  gesture: HandGesture;
  onScore: (item: Ingredient) => void;
  customImages: CustomIngredientData[];
}

const GameEngine: React.FC<GameEngineProps> = ({ gameState, gesture, onScore, customImages }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number | null>(null);
  
  // Game State Refs
  const clawPos = useRef<Point>({ x: 300, y: 50 });
  const clawState = useRef<ClawState>(ClawState.IDLE);
  const items = useRef<Ingredient[]>([]);
  const grabbedItem = useRef<Ingredient | null>(null);
  const lastGesture = useRef<HandGesture>(gesture);
  const potRect = useRef({ x: 0, y: 0, width: 200, height: 150 });
  
  // Particles for Steam
  const particles = useRef<Particle[]>([]);
  const particleIdCounter = useRef(0);

  // Images Cache
  const imagesRef = useRef<Record<string, HTMLImageElement>>({});
  
  // Track which custom images have been spawned
  const processedCustomIds = useRef<Set<string>>(new Set());

  // Initialize Items
  useEffect(() => {
    const loadImages = async () => {
      const load = (src: string) => new Promise<HTMLImageElement>((resolve) => {
        const img = new Image();
        // REMOVED all complex headers/cache busters to fix loading
        // Simple src assignment is most robust for this file host
        img.src = src; 
        
        img.onload = () => {
            resolve(img);
        };
        img.onerror = (e) => {
             console.warn(`Failed to load image: ${src}`, e);
             // Resolve anyway to prevent game hanging, will show fallback
             resolve(img);
        }
      });

      // Load Pot
      imagesRef.current['pot'] = await load(POT_IMAGE_URL);
      
      // Load All Ingredients
      for (const data of INGREDIENTS_DATA) {
        imagesRef.current[data.name] = await load(data.url);
      }
    };

    loadImages().then(() => {
        spawnIngredients();
    });
  }, []);

  // Handle uploaded images
  useEffect(() => {
    customImages.forEach(data => {
        if (!processedCustomIds.current.has(data.id)) {
            const img = new Image();
            img.src = data.url;
            img.onload = () => {
                imagesRef.current[data.id] = img;
                spawnCustomIngredient(data.id);
                processedCustomIds.current.add(data.id);
            };
        }
    });
  }, [customImages]);

  const spawnIngredients = () => {
     const newItems: Ingredient[] = [];
     const canvasWidth = window.innerWidth > 800 ? 800 : window.innerWidth;
     const canvasHeight = 600;

     // Iterate through all available ingredient types
     INGREDIENTS_DATA.forEach(type => {
        // Quantity 1-2 for each type
        const count = Math.floor(Math.random() * 2) + 1;
        
        for (let i = 0; i < count; i++) {
            // Calculate random size variations
            const baseSize = GAME_CONFIG.ITEM_SIZE;
            const scale = 0.9 + Math.random() * 0.4; 
            
            let width = baseSize * scale;
            let height = baseSize * scale;

            // Adjust for aspect ratio if image is loaded
            const img = imagesRef.current[type.name];
            if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
                const ratio = img.naturalWidth / img.naturalHeight;
                if (ratio > 1) {
                    // Wider than tall
                    width = baseSize * scale * ratio;
                    height = baseSize * scale;
                } else {
                    // Taller than wide
                    width = baseSize * scale;
                    height = (baseSize * scale) / ratio;
                }
            }

            // Cap extremely large items
            const MAX_DIM = 180;
            if (width > MAX_DIM) {
                const r = MAX_DIM / width;
                width = MAX_DIM;
                height *= r;
            }
            if (height > MAX_DIM) {
                const r = MAX_DIM / height;
                height = MAX_DIM;
                width *= r;
            }

            newItems.push({
                id: `item-${type.name}-${i}-${Date.now()}`,
                name: type.name,
                imageUrl: type.url,
                // Spawn on the LEFT side (0 to 60% width)
                x: Math.random() * (canvasWidth * 0.5) + 50,
                y: canvasHeight - 80 - (Math.random() * 150),
                width: width,
                height: height,
                rotation: Math.random() * 360,
                isHeld: false,
                isInPot: false,
                floatOffset: Math.random() * Math.PI * 2
            });
        }
     });

     items.current = newItems;
  };

  const spawnCustomIngredient = (id: string) => {
    const canvasWidth = window.innerWidth > 800 ? 800 : window.innerWidth;
    const canvasHeight = 600;
    
    // Spawn custom items on left as well
    const randomXOffset = (Math.random()) * (canvasWidth * 0.5);
    
    // Size logic for custom items
    let width = GAME_CONFIG.ITEM_SIZE;
    let height = GAME_CONFIG.ITEM_SIZE;
    const img = imagesRef.current[id];
    if (img && img.naturalWidth > 0) {
         const ratio = img.naturalWidth / img.naturalHeight;
         if (ratio > 1) { width *= ratio; } 
         else { height /= ratio; }
    }
    
    items.current.push({
        id: `custom-${id}`,
        name: id,
        imageUrl: '',
        x: Math.max(50, randomXOffset),
        y: canvasHeight - 80 - Math.random() * 50,
        width: width,
        height: height,
        rotation: 0,
        isHeld: false,
        isInPot: false,
        floatOffset: Math.random() * Math.PI * 2
    });
  };

  const createSteam = (x: number, y: number) => {
      particles.current.push({
          id: particleIdCounter.current++,
          x: x + (Math.random() - 0.5) * 40,
          y: y,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -1 - Math.random(),
          life: 1.0,
          size: 5 + Math.random() * 10
      });
  };

  const updatePhysics = (width: number, height: number, time: number) => {
    const cState = clawState.current;
    const pSize = GAME_CONFIG.POT_SIZE;
    
    // Update Pot Rect position (Fixed to Bottom Right)
    potRect.current = { 
        x: width - pSize + 40,
        y: height - pSize + 60,
        width: pSize, 
        height: pSize 
    };

    // 1. Claw X Movement
    if ((cState === ClawState.IDLE || cState === ClawState.HOLDING) && gesture.isDetected) {
        const targetX = (1 - gesture.x) * width; 
        clawPos.current.x += (targetX - clawPos.current.x) * 0.15; 
        clawPos.current.x = Math.max(50, Math.min(width - 50, clawPos.current.x));
    }

    // 2. Claw State Machine
    if (cState === ClawState.IDLE) {
        if (gesture.isFist && !lastGesture.current.isFist) {
            clawState.current = ClawState.DESCENDING;
        }
    } else if (cState === ClawState.DESCENDING) {
        clawPos.current.y += GAME_CONFIG.CLAW_DROP_SPEED;
        
        // Grabbing Collision
        let hitItem = false;
        
        let bestItem: Ingredient | null = null;
        let minDist = 1000;

        for (const item of items.current) {
            if (!item.isInPot && !item.isHeld) {
                const dx = clawPos.current.x - item.x;
                const dy = clawPos.current.y - item.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                
                // Use average dimension for radius check
                const radius = (item.width + item.height) / 4; 
                // Increased grab forgiveness
                if (dist < radius + 25 && dist < minDist) {
                    minDist = dist;
                    bestItem = item;
                }
            }
        }

        if (bestItem) {
            clawState.current = ClawState.GRABBING;
            grabbedItem.current = bestItem;
            bestItem.isHeld = true;
            hitItem = true;
        }

        if (!hitItem && clawPos.current.y > height - 60) {
            clawState.current = ClawState.ASCENDING;
        }

    } else if (cState === ClawState.GRABBING) {
        clawState.current = ClawState.ASCENDING;
    } else if (cState === ClawState.ASCENDING) {
        clawPos.current.y -= GAME_CONFIG.CLAW_LIFT_SPEED;
        if (clawPos.current.y <= 60) {
            clawPos.current.y = 60;
            if (grabbedItem.current) {
                clawState.current = ClawState.HOLDING;
            } else {
                clawState.current = ClawState.IDLE;
            }
        }
    } else if (cState === ClawState.HOLDING) {
        // Release Logic
        if (gesture.isOpenPalm && !lastGesture.current.isOpenPalm && grabbedItem.current) {
            const item = grabbedItem.current;
            item.isHeld = false;
            grabbedItem.current = null;
            clawState.current = ClawState.IDLE;

            const p = potRect.current;
            const potTarget = { 
                x: p.x + p.width/2 - 20, 
                y: p.y + p.height * 0.45 
            };
            
            const dx = potTarget.x - item.x;
            const dy = potTarget.y - item.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            const speedMultiplier = Math.min(dist * 0.05, 14);
            
            item.velocity = {
                x: (dx / dist) * speedMultiplier,
                y: -6 
            };
        }
    }

    // 3. Item Physics
    items.current.forEach(item => {
        if (item.isHeld) {
            item.x = clawPos.current.x;
            item.y = clawPos.current.y + 30;
            item.rotation = (Math.sin(time / 200) * 10);
            item.velocity = { x: 0, y: 0 };
        } else if (item.isInPot) {
             const p = potRect.current;
             const centerY = p.y + p.height * 0.6; 
             
             item.x += Math.sin(time / 1000 + (item.floatOffset || 0)) * 0.2;
             const bob = Math.sin(time / 500 + (item.floatOffset || 0)) * 3;
             item.y = centerY + bob;

             if (item.x < p.x + 80) item.x = p.x + 80;
             if (item.x > p.x + p.width - 80) item.x = p.x + p.width - 80;
             
             item.rotation += 0.5;

        } else if (item.velocity) {
            item.x += item.velocity.x;
            item.y += item.velocity.y;
            item.velocity.y += GAME_CONFIG.GRAVITY;
            item.rotation += item.velocity.x * 2;

            const p = potRect.current;
            
            const mouthTop = p.y + p.height * 0.35;
            const mouthBottom = p.y + p.height * 0.65;
            const mouthLeft = p.x + p.width * 0.2;
            const mouthRight = p.x + p.width * 0.8;
            
            if (item.y > mouthTop && item.y < mouthBottom &&
                item.x > mouthLeft && item.x < mouthRight) {
                 
                 if (item.velocity.y > 0) {
                     item.isInPot = true;
                     item.velocity = undefined;
                     onScore(item);
                     for(let k=0; k<8; k++) createSteam(item.x, item.y);
                 }
            }

            if (item.y > height - 60 && !item.isInPot) {
                item.y = height - 60;
                item.velocity = undefined;
                item.rotation = 0;
            }
            
            if (item.x < 30 || item.x > width - 30) {
                if (item.velocity) item.velocity.x *= -0.5;
                item.x = Math.max(30, Math.min(width-30, item.x));
            }
        }
    });

    // 4. Steam Particles
    if (Math.random() < 0.2) { 
        const p = potRect.current;
        createSteam(p.x + p.width/2 + (Math.random()-0.5)*50, p.y + p.height * 0.45);
    }

    particles.current.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.01;
        p.size += 0.15;
    });
    particles.current = particles.current.filter(p => p.life > 0);

    lastGesture.current = gesture;
  };

  const draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.clearRect(0, 0, width, height);
    
    const p = potRect.current;

    // --- Layer 1: Pot Background ---
    const potImg = imagesRef.current['pot'];
    // Strict check: if image loaded successfully (naturalWidth > 0), use it.
    const isPotValid = potImg && potImg.complete && potImg.naturalWidth > 0;

    if (isPotValid) {
        ctx.drawImage(potImg, p.x, p.y, p.width, p.height);
    } else {
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.arc(p.x + p.width/2, p.y + p.height/2 + 20, p.width/2.5, 0, Math.PI, false);
        ctx.fill();
        ctx.fillStyle = '#FFF';
        ctx.font = '20px Arial';
        ctx.fillText('HOT POT', p.x + p.width/2 - 40, p.y + p.height/2 + 50);
    }

    // --- Layer 2: Soup & Ingredients inside ---
    ctx.save();
    ctx.beginPath();
    // Adjusted mask to fit the new pixel art pot shape
    ctx.ellipse(p.x + p.width/2, p.y + p.height * 0.58, p.width * 0.35, p.height * 0.15, 0, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#991b1b'; 
    ctx.fillRect(p.x, p.y, p.width, p.height);

    items.current.forEach(item => {
        if (item.isInPot) {
            drawItem(ctx, item);
        }
    });

    ctx.fillStyle = 'rgba(239, 68, 68, 0.4)'; 
    ctx.fillRect(p.x, p.y, p.width, p.height);
    
    ctx.restore();

    // --- Layer 3: Items outside pot ---
    const sortedItems = items.current.filter(i => !i.isInPot).sort((a, b) => a.y - b.y);
    sortedItems.forEach(item => {
        drawItem(ctx, item);
    });

    // --- Layer 4: Claw ---
    drawClaw(ctx);

    // --- Layer 5: Steam Particles ---
    particles.current.forEach(p => {
        ctx.save();
        ctx.globalAlpha = p.life * 0.6;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
  };

  const drawItem = (ctx: CanvasRenderingContext2D, item: Ingredient) => {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate((item.rotation * Math.PI) / 180);
    
    // Select image based on ID or Name mapping
    const img = item.name.startsWith('custom-') ? imagesRef.current[item.name] : imagesRef.current[item.name];
    
    // Robust check: Only draw if completely loaded and has dimensions
    if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, -item.width/2, -item.height/2, item.width, item.height);
    } else {
        // Fallback drawing if image failed to load
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-item.width/2, -item.height/2, item.width, item.height);
        ctx.strokeStyle = '#000';
        ctx.strokeRect(-item.width/2, -item.height/2, item.width, item.height);
        
        ctx.fillStyle = '#000';
        ctx.font = '8px Arial';
        ctx.textAlign = 'center';
        // Show truncated name so user knows which item failed
        ctx.fillText(item.name.substring(0, 8), 0, 4);
    }

    if (!item.isInPot && !item.isHeld && item.y > 500) {
            ctx.shadowColor = 'rgba(0,0,0,0.3)';
            ctx.shadowBlur = 5;
            ctx.shadowOffsetY = 5;
    }
    
    ctx.restore();
  };

  const drawClaw = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    ctx.translate(clawPos.current.x, clawPos.current.y);
    
    // Rope
    ctx.strokeStyle = '#374151'; 
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -clawPos.current.y);
    ctx.stroke();

    // Claw Body
    ctx.fillStyle = cStateColor(clawState.current);
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    // Highlight
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(-5, -5, 5, 0, Math.PI * 2);
    ctx.fill();
    
    // Prongs
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#9ca3af'; 
    const openAmount = (clawState.current === ClawState.GRABBING || clawState.current === ClawState.HOLDING) ? 12 : 35;
    
    // Left
    ctx.beginPath();
    ctx.moveTo(-12, 5);
    ctx.bezierCurveTo(-30, 20, -openAmount - 10, 40, -openAmount, 50);
    ctx.stroke();
    
    // Right
    ctx.beginPath();
    ctx.moveTo(12, 5);
    ctx.bezierCurveTo(30, 20, openAmount + 10, 40, openAmount, 50);
    ctx.stroke();

    ctx.restore();
  };

  const cStateColor = (state: ClawState) => {
      switch(state) {
          case ClawState.GRABBING: return '#ef4444'; 
          case ClawState.HOLDING: return '#22c55e'; 
          default: return '#3b82f6';
      }
  };

  // Game Loop
  const tick = (time: number) => {
    if (gameState !== GameState.PLAYING) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
    }

    updatePhysics(canvas.width, canvas.height, time);
    draw(ctx, canvas.width, canvas.height);

    requestRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    requestRef.current = requestAnimationFrame(tick);
    return () => {
        if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameState, gesture]);

  return (
    <canvas 
        ref={canvasRef} 
        className="w-full h-full block touch-none"
    />
  );
};

export default GameEngine;