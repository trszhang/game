import React, { useRef, useEffect } from 'react';
import { GameState, ClawState, Ingredient, HandGesture, Point, Particle, CustomIngredientData } from '../types';
import { GAME_CONFIG, INGREDIENTS_DATA, POT_IMAGE_URL } from '../constants';

// --- 霸王茶姬版特别配置 ---
// 注意：你需要确保 POT_IMAGE_URL 指向的是霸王茶姬杯子的图片
// 茶汤颜色 (清亮的黄绿色)
const TEA_COLOR = '#d9e6a8';
// 茶汤遮罩层
const TEA_OVERLAY_COLOR = 'rgba(217, 230, 168, 0.4)';

// 扩展 Particle 类型以支持旋转 (模拟花瓣/茶叶)
interface AromaParticle extends Particle {
    rot: number;
    vRot: number;
}

interface GameEngineProps {
  gameState: GameState;
  gesture: HandGesture;
  onScore: (item: Ingredient) => void;
  customImages: CustomIngredientData[];
}

const ChageeGameEngine: React.FC<GameEngineProps> = ({ gameState, gesture, onScore, customImages }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number | null>(null);
  
  // Game State Refs
  const clawPos = useRef<Point>({ x: 300, y: 50 });
  const clawState = useRef<ClawState>(ClawState.IDLE);
  const items = useRef<Ingredient[]>([]);
  const grabbedItem = useRef<Ingredient | null>(null);
  const lastGesture = useRef<HandGesture>(gesture);
  // 修改：霸王茶姬的杯子也是高瘦型
  const potRect = useRef({ x: 0, y: 0, width: 170, height: 230 });
  
  // Particles for Aroma (茶香花瓣效果)
  const particles = useRef<AromaParticle[]>([]);
  const particleIdCounter = useRef(0);

  const imagesRef = useRef<Record<string, HTMLImageElement>>({});
  const processedCustomIds = useRef<Set<string>>(new Set());

  // Initialize Items (加载图片逻辑保持不变，省略...)
  useEffect(() => {
      const loadImages = async () => {
        // ... (同原版，加载 POT_IMAGE_URL 和 INGREDIENTS_DATA)
        // 确保 POT_IMAGE_URL 是茶杯，INGREDIENTS_DATA 是茶叶/花朵
        const load = (src: string) => new Promise<HTMLImageElement>((resolve) => {
            const img = new Image(); img.src = src; 
            img.onload = () => { resolve(img); }; img.onerror = () => { resolve(img); }
        });
        imagesRef.current['pot'] = await load(POT_IMAGE_URL);
        for (const data of INGREDIENTS_DATA) { imagesRef.current[data.name] = await load(data.url); }
      };
      loadImages().then(() => { spawnIngredients(); });
  }, []);

  // (Handle uploaded images, spawnIngredients, spawnCustomIngredient 保持不变，省略...)
  // 建议 spawnIngredients 中生成的物品尺寸稍微小一点，更精致

  // --- 修改：霸王茶姬版茶香效果 (Aroma) ---
  // 缓慢上升，带有旋转，模拟热气和花瓣
  const createAroma = (x: number, y: number) => {
      particles.current.push({
          id: particleIdCounter.current++,
          x: x + (Math.random() - 0.5) * 30,
          y: y,
          vx: (Math.random() - 0.5) * 0.3, // 水平漂移很慢
          vy: -0.5 - Math.random() * 0.5,  // 上升也很慢
          life: 1.0,
          size: 4 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2, // 初始角度
          vRot: (Math.random() - 0.5) * 0.1 // 旋转速度
      });
  };

  const updatePhysics = (width: number, height: number, time: number) => {
    // ... (爪子逻辑保持不变)
    const cState = clawState.current;
    const p = potRect.current;
    potRect.current = { x: width - p.width - 30, y: height - p.height - 20, width: p.width, height: p.height };

    // (爪子移动和状态机逻辑同 Luckin 版，省略...)
    if ((cState === ClawState.IDLE || cState === ClawState.HOLDING) && gesture.isDetected) {
        const targetX = (1 - gesture.x) * width; 
        clawPos.current.x += (targetX - clawPos.current.x) * 0.15; 
        clawPos.current.x = Math.max(50, Math.min(width - 50, clawPos.current.x));
    }
    if (cState === ClawState.IDLE) {
        if (gesture.isFist && !lastGesture.current.isFist) clawState.current = ClawState.DESCENDING;
    } else if (cState === ClawState.DESCENDING) {
        clawPos.current.y += GAME_CONFIG.CLAW_DROP_SPEED;
        let hitItem = false; let bestItem: Ingredient | null = null; let minDist = 1000;
        for (const item of items.current) {
            if (!item.isInPot && !item.isHeld) {
                const dx = clawPos.current.x - item.x; const dy = clawPos.current.y - item.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                if (dist < (item.width+item.height)/4 + 25 && dist < minDist) { minDist = dist; bestItem = item; }
            }
        }
        if (bestItem) { clawState.current = ClawState.GRABBING; grabbedItem.current = bestItem; bestItem.isHeld = true; hitItem = true; }
        if (!hitItem && clawPos.current.y > height - 60) clawState.current = ClawState.ASCENDING;
    } else if (cState === ClawState.GRABBING) { clawState.current = ClawState.ASCENDING;
    } else if (cState === ClawState.ASCENDING) {
        clawPos.current.y -= GAME_CONFIG.CLAW_LIFT_SPEED;
        if (clawPos.current.y <= 60) { clawPos.current.y = 60; clawState.current = grabbedItem.current ? ClawState.HOLDING : ClawState.IDLE; }
    } else if (cState === ClawState.HOLDING) {
        if (gesture.isOpenPalm && !lastGesture.current.isOpenPalm && grabbedItem.current) {
            const item = grabbedItem.current; item.isHeld = false; grabbedItem.current = null; clawState.current = ClawState.IDLE;
            // 目标点在杯口上方
            const potTarget = { x: p.x + p.width/2, y: p.y + p.height * 0.1 }; 
            const dx = potTarget.x - item.x; const dy = potTarget.y - item.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            const speedMultiplier = Math.min(dist * 0.06, 14);
            item.velocity = { x: (dx / dist) * speedMultiplier, y: -4 }; // 抛出力度轻柔一点
        }
    }

    // 3. Item Physics
    items.current.forEach(item => {
        if (item.isHeld) {
            item.x = clawPos.current.x; item.y = clawPos.current.y + 30;
            item.rotation = (Math.sin(time / 200) * 10); item.velocity = { x: 0, y: 0 };
        } else if (item.isInPot) {
             // 杯中浮动，轻柔缓慢
             const centerY = p.y + p.height * 0.6; 
             item.x += Math.sin(time / 1500 + (item.floatOffset || 0)) * 0.05;
             const bob = Math.sin(time / 800 + (item.floatOffset || 0)) * 1.5;
             item.y = centerY + bob;
             if (item.x < p.x + 35) item.x = p.x + 35; if (item.x > p.x + p.width - 35) item.x = p.x + p.width - 35;
             item.rotation += 0.2;
        } else if (item.velocity) {
            item.x += item.velocity.x; item.y += item.velocity.y;
            item.velocity.y += GAME_CONFIG.GRAVITY; item.rotation += item.velocity.x * 2;

            // 判定入杯区域 (杯口窄高)
            const mouthTop = p.y; const mouthBottom = p.y + p.height * 0.35;
            const mouthLeft = p.x + 30; const mouthRight = p.x + p.width - 30;
            
            if (item.y > mouthTop && item.y < mouthBottom && item.x > mouthLeft && item.x < mouthRight) {
                 if (item.velocity.y > 0) {
                     item.isInPot = true; item.velocity = undefined; onScore(item);
                     // 触发茶香飘逸
                     for(let k=0; k<6; k++) createAroma(item.x, item.y);
                 }
            }
            // (边界碰撞逻辑同上，省略...)
            if (item.y > height - 60 && !item.isInPot) { item.y = height - 60; item.velocity = undefined; item.rotation = 0; }
            if (item.x < 30 || item.x > width - 30) { if (item.velocity) item.velocity.x *= -0.5; item.x = Math.max(30, Math.min(width-30, item.x)); }
        }
    });

    // 4. Aroma Particles Physics (缓慢上升旋转)
    particles.current.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.life -= 0.008; p.size += 0.05;
        p.rot += p.vRot; // 更新旋转
    });
    particles.current = particles.current.filter(p => p.life > 0);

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
        ctx.fillStyle = '#6d8c7c'; // 古风青绿色 placeholder
        ctx.fillRect(p.x, p.y + 20, p.width, p.height - 20);
    }

    // --- Layer 2: Tea & Ingredients inside ---
    ctx.save();
    ctx.beginPath();
    // 修改：适应霸王茶姬杯口的窄椭圆遮罩
    ctx.ellipse(p.x + p.width/2, p.y + p.height * 0.32, p.width * 0.4, p.height * 0.1, 0, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = TEA_COLOR; ctx.fillRect(p.x, p.y, p.width, p.height);
    items.current.forEach(item => { if (item.isInPot) drawItem(ctx, item); });
    ctx.fillStyle = TEA_OVERLAY_COLOR; ctx.fillRect(p.x, p.y, p.width, p.height);
    ctx.restore();

    // --- Layer 3: Items outside ---
    items.current.filter(i => !i.isInPot).forEach(item => drawItem(ctx, item));

    // --- Layer 4: Claw (霸王茶姬版可以用木纹色或古铜色) ---
    drawClaw(ctx);

    // --- Layer 5: Aroma Particles (绘制旋转的花瓣/香气) ---
    particles.current.forEach(p => {
        ctx.save();
        ctx.globalAlpha = p.life * 0.5;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        // 茶香/花瓣颜色：淡雅的粉色或米黄色
        ctx.fillStyle = Math.random() > 0.5 ? '#fce7f3' : '#fefce8'; 
        // 绘制一个小小的菱形或圆形代表花瓣
        ctx.beginPath();
        // ctx.arc(0, 0, p.size, 0, Math.PI * 2); // 圆形香气
        ctx.moveTo(0, -p.size); ctx.lineTo(p.size*0.8, 0); ctx.lineTo(0, p.size); ctx.lineTo(-p.size*0.8, 0); // 菱形花瓣
        ctx.fill();
        ctx.restore();
    });
  };

  // ... (drawItem, tick, useEffect 同上，省略)
  
  const drawClaw = (ctx: CanvasRenderingContext2D) => {
      // (建议修改配色为古风)
      ctx.save();
      ctx.translate(clawPos.current.x, clawPos.current.y);
      ctx.strokeStyle = '#78350f'; // 深棕色绳子
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -clawPos.current.y); ctx.stroke();
      // Claw Body - 古铜色
      ctx.fillStyle = cStateColor(clawState.current); 
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
      // Prongs - 木纹色
      ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.strokeStyle = '#92400e'; 
      const openAmount = (clawState.current === ClawState.GRABBING || clawState.current === ClawState.HOLDING) ? 12 : 35;
      ctx.beginPath(); ctx.moveTo(-12, 5); ctx.bezierCurveTo(-30, 20, -openAmount - 10, 40, -openAmount, 50); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12, 5); ctx.bezierCurveTo(30, 20, openAmount + 10, 40, openAmount, 50); ctx.stroke();
      ctx.restore();
  };
  
  const cStateColor = (state: ClawState) => {
       // 使用古风色调
       switch(state) {
           case ClawState.GRABBING: return '#b45309'; // 抓取
           case ClawState.HOLDING: return '#d97706';  // 抓住
           default: return '#a16207'; // 空闲
       }
   };

  // ... (tick, useEffect 同上)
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

export default ChageeGameEngine;