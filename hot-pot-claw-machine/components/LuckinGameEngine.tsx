import React, { useRef, useEffect } from 'react';
import { GameState, ClawState, Ingredient, HandGesture, Point, Particle, CustomIngredientData } from '../types';
import { GAME_CONFIG, INGREDIENTS_DATA, POT_IMAGE_URL } from '../constants';

// --- 瑞幸版特别配置 ---
// 注意：你需要确保 POT_IMAGE_URL 指向的是瑞幸杯子的图片
// 杯内液体的颜色（拿铁色/椰乳色）
const LIQUID_COLOR = '#d4b895';
// 液体遮罩层颜色
const LIQUID_OVERLAY_COLOR = 'rgba(212, 184, 149, 0.5)';

interface GameEngineProps {
  gameState: GameState;
  gesture: HandGesture;
  onScore: (item: Ingredient) => void;
  customImages: CustomIngredientData[];
}

const LuckinGameEngine: React.FC<GameEngineProps> = ({ gameState, gesture, onScore, customImages }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number | null>(null);
  
  // Game State Refs
  const clawPos = useRef<Point>({ x: 300, y: 50 });
  const clawState = useRef<ClawState>(ClawState.IDLE);
  const items = useRef<Ingredient[]>([]);
  const grabbedItem = useRef<Ingredient | null>(null);
  const lastGesture = useRef<HandGesture>(gesture);
  // 修改：调整为高杯子的尺寸比例，窄一点，高一点
  const potRect = useRef({ x: 0, y: 0, width: 160, height: 220 });
  
  // Particles for Splash (冰块溅射效果)
  const particles = useRef<Particle[]>([]);
  const particleIdCounter = useRef(0);

  // Images Cache
  const imagesRef = useRef<Record<string, HTMLImageElement>>({});
  
  const processedCustomIds = useRef<Set<string>>(new Set());

  // Initialize Items
  useEffect(() => {
    const loadImages = async () => {
      const load = (src: string) => new Promise<HTMLImageElement>((resolve) => {
        const img = new Image();
        img.src = src; 
        img.onload = () => { resolve(img); };
        img.onerror = (e) => { console.warn(`Failed to load: ${src}`); resolve(img); }
      });

      // Load Cup (POT_IMAGE_URL 应该是瑞幸杯子)
      imagesRef.current['pot'] = await load(POT_IMAGE_URL);
      
      // Load Ingredients (咖啡豆、冰块等)
      for (const data of INGREDIENTS_DATA) {
        imagesRef.current[data.name] = await load(data.url);
      }
    };

    loadImages().then(() => { spawnIngredients(); });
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

     INGREDIENTS_DATA.forEach(type => {
       const count = Math.floor(Math.random() * 2) + 1;
       for (let i = 0; i < count; i++) {
           const baseSize = GAME_CONFIG.ITEM_SIZE;
           const scale = 0.8 + Math.random() * 0.4; // 稍微小一点的冰块/豆子
           let width = baseSize * scale;
           let height = baseSize * scale;

           const img = imagesRef.current[type.name];
           if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
               const ratio = img.naturalWidth / img.naturalHeight;
               if (ratio > 1) { width = baseSize * scale * ratio; height = baseSize * scale; } 
               else { width = baseSize * scale; height = (baseSize * scale) / ratio; }
           }

           const MAX_DIM = 150;
           if (width > MAX_DIM) { const r = MAX_DIM/width; width = MAX_DIM; height *= r; }
           if (height > MAX_DIM) { const r = MAX_DIM/height; height = MAX_DIM; width *= r; }

           newItems.push({
               id: `item-${type.name}-${i}-${Date.now()}`,
               name: type.name,
               imageUrl: type.url,
               x: Math.random() * (canvasWidth * 0.6) + 30,
               y: canvasHeight - 80 - (Math.random() * 150),
               width: width, height: height,
               rotation: Math.random() * 360,
               isHeld: false, isInPot: false,
               floatOffset: Math.random() * Math.PI * 2
           });
       }
     });
     items.current = newItems;
  };

  const spawnCustomIngredient = (id: string) => {
    // ... (保持原样或根据需要调整)
    const canvasWidth = window.innerWidth > 800 ? 800 : window.innerWidth;
    const canvasHeight = 600;
    let width = GAME_CONFIG.ITEM_SIZE;
    let height = GAME_CONFIG.ITEM_SIZE;
    const img = imagesRef.current[id];
    if (img && img.naturalWidth > 0) {
         const ratio = img.naturalWidth / img.naturalHeight;
         if (ratio > 1) { width *= ratio; } else { height /= ratio; }
    }
    items.current.push({
        id: `custom-${id}`, name: id, imageUrl: '',
        x: Math.random() * (canvasWidth * 0.5) + 50,
        y: canvasHeight - 80 - Math.random() * 50,
        width: width, height: height, rotation: 0, isHeld: false, isInPot: false,
        floatOffset: Math.random() * Math.PI * 2
    });
  };

  // --- 修改：瑞幸版溅射效果 (Splash) ---
  // 替代原有的蒸汽。粒子向下并向外溅射，模拟冰块入水。
  const createSplash = (x: number, y: number) => {
      particles.current.push({
          id: particleIdCounter.current++,
          x: x + (Math.random() - 0.5) * 20, // 溅射源更集中
          y: y,
          vx: (Math.random() - 0.5) * 4,     // 向两侧溅射速度更快
          vy: -2 - Math.random() * 3,        // 初始向上溅起
          life: 1.0,
          size: 3 + Math.random() * 5        // 水滴较小
      });
  };

  const updatePhysics = (width: number, height: number, time: number) => {
    const cState = clawState.current;
    const p = potRect.current;
    
    // Update Pot Rect position (右下角，但更高一点)
    potRect.current = { 
        x: width - p.width - 30,
        y: height - p.height - 20,
        width: p.width, 
        height: p.height 
    };

    // 1. Claw Movement & State Machine (保持原样)
    if ((cState === ClawState.IDLE || cState === ClawState.HOLDING) && gesture.isDetected) {
        const targetX = (1 - gesture.x) * width; 
        clawPos.current.x += (targetX - clawPos.current.x) * 0.15; 
        clawPos.current.x = Math.max(50, Math.min(width - 50, clawPos.current.x));
    }

    if (cState === ClawState.IDLE) {
        if (gesture.isFist && !lastGesture.current.isFist) clawState.current = ClawState.DESCENDING;
    } else if (cState === ClawState.DESCENDING) {
        clawPos.current.y += GAME_CONFIG.CLAW_DROP_SPEED;
        let hitItem = false;
        let bestItem: Ingredient | null = null;
        let minDist = 1000;
        for (const item of items.current) {
            if (!item.isInPot && !item.isHeld) {
                const dx = clawPos.current.x - item.x;
                const dy = clawPos.current.y - item.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                const radius = (item.width + item.height) / 4; 
                if (dist < radius + 25 && dist < minDist) { minDist = dist; bestItem = item; }
            }
        }
        if (bestItem) {
            clawState.current = ClawState.GRABBING; grabbedItem.current = bestItem; bestItem.isHeld = true; hitItem = true;
        }
        if (!hitItem && clawPos.current.y > height - 60) clawState.current = ClawState.ASCENDING;
    } else if (cState === ClawState.GRABBING) {
        clawState.current = ClawState.ASCENDING;
    } else if (cState === ClawState.ASCENDING) {
        clawPos.current.y -= GAME_CONFIG.CLAW_LIFT_SPEED;
        if (clawPos.current.y <= 60) {
            clawPos.current.y = 60;
            clawState.current = grabbedItem.current ? ClawState.HOLDING : ClawState.IDLE;
        }
    } else if (cState === ClawState.HOLDING) {
        if (gesture.isOpenPalm && !lastGesture.current.isOpenPalm && grabbedItem.current) {
            const item = grabbedItem.current;
            item.isHeld = false; grabbedItem.current = null; clawState.current = ClawState.IDLE;
            const potTarget = { x: p.x + p.width/2, y: p.y + p.height * 0.2 }; // 目标点更高，在杯口
            const dx = potTarget.x - item.x;
            const dy = potTarget.y - item.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            const speedMultiplier = Math.min(dist * 0.06, 15);
            item.velocity = { x: (dx / dist) * speedMultiplier, y: -5 };
        }
    }

    // 3. Item Physics
    items.current.forEach(item => {
        if (item.isHeld) {
            item.x = clawPos.current.x; item.y = clawPos.current.y + 30;
            item.rotation = (Math.sin(time / 200) * 10); item.velocity = { x: 0, y: 0 };
        } else if (item.isInPot) {
             // 修改：杯中浮动逻辑，范围更窄
             const centerY = p.y + p.height * 0.65; 
             item.x += Math.sin(time / 1000 + (item.floatOffset || 0)) * 0.1;
             const bob = Math.sin(time / 500 + (item.floatOffset || 0)) * 2;
             item.y = centerY + bob;
             // 限制在杯子内部
             if (item.x < p.x + 30) item.x = p.x + 30;
             if (item.x > p.x + p.width - 30) item.x = p.x + p.width - 30;
             item.rotation += 0.5;
        } else if (item.velocity) {
            item.x += item.velocity.x; item.y += item.velocity.y;
            item.velocity.y += GAME_CONFIG.GRAVITY; item.rotation += item.velocity.x * 2;

            // 修改：判定入杯的区域 (杯口更窄，位置更高)
            const mouthTop = p.y;
            const mouthBottom = p.y + p.height * 0.4;
            const mouthLeft = p.x + 20;
            const mouthRight = p.x + p.width - 20;
            
            if (item.y > mouthTop && item.y < mouthBottom &&
                item.x > mouthLeft && item.x < mouthRight) {
                 if (item.velocity.y > 0) {
                     item.isInPot = true; item.velocity = undefined; onScore(item);
                     // 触发溅射
                     for(let k=0; k<12; k++) createSplash(item.x, item.y + 20);
                 }
            }
            if (item.y > height - 60 && !item.isInPot) {
                item.y = height - 60; item.velocity = undefined; item.rotation = 0;
            }
            if (item.x < 30 || item.x > width - 30) {
                if (item.velocity) item.velocity.x *= -0.5;
                item.x = Math.max(30, Math.min(width-30, item.x));
            }
        }
    });

    // 4. Particles Physics (修改为受重力影响)
    particles.current.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.2; // 添加重力，让水花落下
        p.life -= 0.02; // 消失得更快
        p.size -= 0.1;  // 变小
    });
    particles.current = particles.current.filter(p => p.life > 0 && p.size > 0);

    lastGesture.current = gesture;
  };

  const draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.clearRect(0, 0, width, height);
    const p = potRect.current;

    // --- Layer 1: Cup Background ---
    const potImg = imagesRef.current['pot'];
    if (potImg && potImg.complete && potImg.naturalWidth > 0) {
        ctx.drawImage(potImg, p.x, p.y, p.width, p.height);
    } else {
        // Fallback placeholder for cup
        ctx.fillStyle = '#003087'; // Luckin Blueish
        ctx.fillRect(p.x, p.y + 20, p.width, p.height - 20);
    }

    // --- Layer 2: Liquid & Ingredients inside ---
    ctx.save();
    ctx.beginPath();
    // 修改：关键！调整遮罩形状为适应杯口的窄椭圆
    // 参数：圆心X, 圆心Y, X轴半径, Y轴半径, 旋转, 起始角, 结束角
    ctx.ellipse(p.x + p.width/2, p.y + p.height * 0.35, p.width * 0.42, p.height * 0.12, 0, 0, Math.PI * 2);
    ctx.clip();

    // 绘制杯中液体背景
    ctx.fillStyle = LIQUID_COLOR; 
    ctx.fillRect(p.x, p.y, p.width, p.height);

    items.current.forEach(item => {
        if (item.isInPot) drawItem(ctx, item);
    });

    // 绘制液体表面的半透明覆盖层
    ctx.fillStyle = LIQUID_OVERLAY_COLOR;
    ctx.fillRect(p.x, p.y, p.width, p.height);
    ctx.restore();

    // --- Layer 3: Items outside ---
    const sortedItems = items.current.filter(i => !i.isInPot).sort((a, b) => a.y - b.y);
    sortedItems.forEach(item => drawItem(ctx, item));

    // --- Layer 4: Claw (瑞幸版可以把爪子颜色改得更冷色调一点) ---
    drawClaw(ctx);

    // --- Layer 5: Splash Particles ---
    particles.current.forEach(p => {
        ctx.save();
        ctx.globalAlpha = p.life * 0.8;
        // 冰水花颜色：白色/浅蓝
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
  };

  // ... (drawItem, drawClaw, cStateColor, tick, useEffect 保持原样，为了节省篇幅省略)
  // 建议 drawClaw 中的爪子配色可以改为冷色调，例如金属银色和瑞幸蓝

  const drawItem = (ctx: CanvasRenderingContext2D, item: Ingredient) => {
      // (保持原代码不变)
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate((item.rotation * Math.PI) / 180);
      const img = item.name.startsWith('custom-') ? imagesRef.current[item.name] : imagesRef.current[item.name];
      if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, -item.width/2, -item.height/2, item.width, item.height);
      } else {
          ctx.fillStyle = '#ffffff'; ctx.fillRect(-item.width/2, -item.height/2, item.width, item.height);
          ctx.strokeStyle = '#000'; ctx.strokeRect(-item.width/2, -item.height/2, item.width, item.height);
      }
      if (!item.isInPot && !item.isHeld && item.y > 500) {
              ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 5;
      }
      ctx.restore();
  };

  const drawClaw = (ctx: CanvasRenderingContext2D) => {
      // (建议修改配色，结构不变)
      ctx.save();
      ctx.translate(clawPos.current.x, clawPos.current.y);
      ctx.strokeStyle = '#52525b'; // 更深更冷的绳子颜色
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -clawPos.current.y); ctx.stroke();
      // Claw Body - 瑞幸蓝
      ctx.fillStyle = cStateColor(clawState.current); 
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(-5, -5, 5, 0, Math.PI * 2); ctx.fill();
      // Prongs - 金属银
      ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.strokeStyle = '#d1d5db'; 
      const openAmount = (clawState.current === ClawState.GRABBING || clawState.current === ClawState.HOLDING) ? 12 : 35;
      ctx.beginPath(); ctx.moveTo(-12, 5); ctx.bezierCurveTo(-30, 20, -openAmount - 10, 40, -openAmount, 50); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12, 5); ctx.bezierCurveTo(30, 20, openAmount + 10, 40, openAmount, 50); ctx.stroke();
      ctx.restore();
  };
  
  const cStateColor = (state: ClawState) => {
       // 使用瑞幸品牌色调
       switch(state) {
           case ClawState.GRABBING: return '#003087'; // 抓取时深蓝
           case ClawState.HOLDING: return '#00a0e9';  // 抓住时亮蓝
           default: return '#60a5fa'; // 空闲时浅蓝
       }
   };

   const tick = (time: number) => {
     if (gameState !== GameState.PLAYING) return;
     const canvas = canvasRef.current;
     if (!canvas) return;
     const ctx = canvas.getContext('2d');
     if (!ctx) return;
     if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
         canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight;
     }
     updatePhysics(canvas.width, canvas.height, time);
     draw(ctx, canvas.width, canvas.height);
     requestRef.current = requestAnimationFrame(tick);
   };

   useEffect(() => {
     requestRef.current = requestAnimationFrame(tick);
     return () => { if (requestRef.current) cancelAnimationFrame(requestRef.current); };
   }, [gameState, gesture]);

  return ( <canvas ref={canvasRef} className="w-full h-full block touch-none" /> );
};

export default LuckinGameEngine;