import { GoogleGenAI } from "@google/genai";

let ai: GoogleGenAI | null = null;

export const initGemini = () => {
  if (process.env.API_KEY) {
    ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  } else {
    console.warn("Gemini API Key not found.");
  }
};

export const getChefCommentary = async (ingredientName: string): Promise<string> => {
  if (!ai) return "Yum! That looks delicious!";

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `You are a very enthusiastic and slightly funny hot pot chef. 
      A customer just threw a "${ingredientName}" into the boiling hot pot.
      Give a very short, punchy, 1-sentence reaction. 
      Examples: 
      "Oh yeah! That beef is gonna melt in your mouth!",
      "Vegetables? Healthy choice, but I prefer meat!",
      "Lotus root! The crunchy texture is the best."
      Keep it under 15 words.`,
    });
    return response.text?.trim() || "Delicious choice!";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Great throw! That's going to be tasty.";
  }
};