import React, { useEffect, useRef, useState } from 'react';
import { GameState, HandGesture, Ingredient, ChatMessage, CustomIngredientData } from './types';
import GameEngine from './components/GameEngine';
import { createHandLandmarker, detectHand, isFist, isOpenPalm } from './services/visionService';
import { initGemini, getChefCommentary } from './services/geminiService';
import { INGREDIENTS_DATA } from './constants';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(GameState.MENU);
  const [gesture, setGesture] = useState<HandGesture>({ x: 0.5, y: 0.5, isFist: false, isOpenPalm: false, isDetected: false });
  const [score, setScore] = useState(0);
  const [chatLog, setChatLog] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [customImages, setCustomImages] = useState<CustomIngredientData[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize Services
  useEffect(() => {
    initGemini();

    const startVision = async () => {
      try {
        await createHandLandmarker();
        setIsLoading(false);
        startCamera();
      } catch (e) {
        console.error("Failed to load vision tasks", e);
        setIsLoading(false); // Let user play anyway maybe? No, controls needed.
      }
    };
    startVision();
  }, []);

  const startCamera = async () => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        requestAnimationFrame(visionLoop);
      }
    }
  };

  const visionLoop = (timestamp: number) => {
    if (videoRef.current && videoRef.current.readyState >= 2) {
      const result = detectHand(videoRef.current, timestamp);
      
      if (result && result.landmarks && result.landmarks.length > 0) {
        const landmarks = result.landmarks[0];
        // Index Finger Tip (8)
        const indexTip = landmarks[8];
        const _isFist = isFist(landmarks);
        const _isOpenPalm = isOpenPalm(landmarks);
        
        setGesture({
          x: indexTip.x,
          y: indexTip.y,
          isFist: _isFist,
          isOpenPalm: _isOpenPalm,
          isDetected: true
        });
      } else {
         setGesture(prev => ({ ...prev, isDetected: false }));
      }
    }
    requestAnimationFrame(visionLoop);
  };

  const handleScore = async (item: Ingredient) => {
    setScore(prev => prev + 100);
    // Add system message
    setChatLog(prev => [...prev, { role: 'system', text: `Added ${item.name} to the pot!` }]);
    
    // Get Chef AI commentary
    const commentary = await getChefCommentary(item.name);
    setChatLog(prev => [...prev, { role: 'chef', text: commentary }]);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileReaders: Promise<CustomIngredientData>[] = [];

    Array.from(files).forEach((file) => {
        fileReaders.push(new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                if (event.target?.result) {
                    resolve({
                        id: `custom-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                        url: event.target.result as string
                    });
                }
            };
            reader.readAsDataURL(file as Blob);
        }));
    });

    Promise.all(fileReaders).then(newImages => {
        setCustomImages(prev => [...prev, ...newImages]);
        setChatLog(prev => [...prev, { role: 'system', text: `Added ${newImages.length} new custom ingredients!` }]);
    });
    
    // Reset input so same files can be selected again if needed
    if (fileInputRef.current) {
        fileInputRef.current.value = '';
    }
  };

  return (
    <div className="relative w-full h-screen bg-neutral-900 text-white overflow-hidden flex flex-col items-center justify-center">
      
      {/* Background/Game Layer */}
      <div className="absolute inset-0 z-0 bg-[url('https://img.freepik.com/free-vector/pixel-art-arcade-game-background_52683-96328.jpg')] bg-cover bg-center opacity-30"></div>
      
      <div className="absolute inset-0 z-10">
        <GameEngine 
            gameState={gameState} 
            gesture={gesture} 
            onScore={handleScore}
            customImages={customImages}
        />
      </div>

      {/* UI Overlay */}
      <div className="absolute top-4 left-4 z-20 flex flex-col gap-4">
        <div className="pixel-font text-2xl text-yellow-400 drop-shadow-md">
            SCORE: {score}
        </div>
        <div className="w-48 h-36 bg-black border-4 border-gray-600 rounded-lg overflow-hidden relative shadow-lg">
            <video ref={videoRef} className="w-full h-full object-cover transform -scale-x-100" muted playsInline></video>
            {!gesture.isDetected && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-xs text-red-500 font-bold text-center">
                    HAND NOT DETECTED
                </div>
            )}
            <div className="absolute bottom-1 left-1 text-[10px] text-green-400 font-mono bg-black/70 px-1">
                {gesture.isFist ? 'GRAB (FIST)' : gesture.isOpenPalm ? 'THROW (OPEN)' : 'MOVE'}
            </div>
        </div>
        
        {/* Controls Info */}
        <div className="bg-black/80 p-3 rounded border border-gray-700 max-w-xs text-xs">
            <h3 className="text-yellow-400 font-bold mb-1">CONTROLS:</h3>
            <ul className="list-disc pl-4 space-y-1 text-gray-300">
                <li>Show hand to move claw.</li>
                <li><span className="text-red-400 font-bold">Close Fist</span> to drop claw & grab.</li>
                <li><span className="text-green-400 font-bold">Open Palm</span> to throw item into pot!</li>
            </ul>
        </div>

        {/* Upload Button */}
        <div className="mt-2">
            <button 
                onClick={() => fileInputRef.current?.click()}
                className="pixel-font text-xs bg-blue-600 hover:bg-blue-500 text-white py-2 px-4 rounded shadow border-b-4 border-blue-800 active:border-b-0 active:translate-y-1"
            >
                ADD FOOD (MULTIPLE)
            </button>
            <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept="image/*"
                multiple
                onChange={handleFileUpload}
            />
        </div>
      </div>

      {/* Chef Chat / Log */}
      <div className="absolute bottom-4 left-4 z-20 w-80 max-h-60 flex flex-col gap-2">
        <div className="bg-black/90 border-2 border-red-600 rounded-lg p-3 shadow-xl backdrop-blur-sm h-full flex flex-col">
            <div className="flex items-center gap-2 mb-2 border-b border-gray-700 pb-2">
                <div className="w-8 h-8 rounded-full bg-red-500 flex items-center justify-center text-lg">👨‍🍳</div>
                <span className="font-bold text-red-400 pixel-font text-xs">HOT POT CHEF</span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {chatLog.length === 0 && <span className="text-gray-500 text-xs italic">Waiting for ingredients...</span>}
                {chatLog.map((msg, idx) => (
                    <div key={idx} className={`text-xs p-2 rounded ${msg.role === 'chef' ? 'bg-red-900/40 text-red-100' : 'bg-gray-800 text-gray-300'}`}>
                        {msg.text}
                    </div>
                ))}
            </div>
        </div>
      </div>

      {/* Start Screen Overlay */}
      {gameState === GameState.MENU && (
        <div className="absolute inset-0 z-50 bg-black/90 flex flex-col items-center justify-center text-center p-8">
            <h1 className="pixel-font text-4xl md:text-6xl text-transparent bg-clip-text bg-gradient-to-b from-red-500 to-yellow-500 mb-8 animate-pulse">
                HOT POT<br/>CLAW MACHINE
            </h1>
            
            {isLoading ? (
                <div className="text-xl text-blue-400 animate-bounce">Loading AI Vision...</div>
            ) : (
                <button 
                    onClick={() => setGameState(GameState.PLAYING)}
                    className="pixel-font text-xl bg-green-600 hover:bg-green-500 text-white py-4 px-8 rounded shadow-[0_6px_0_rgb(21,128,61)] active:shadow-none active:translate-y-2 transition-all"
                >
                    INSERT COIN (START)
                </button>
            )}
            
            <p className="mt-8 text-gray-400 text-sm max-w-md">
                Enable camera access. Use gestures to grab hot pot ingredients and throw them into the pot!
            </p>
        </div>
      )}
    </div>
  );
};

export default App;