import { GoogleGenAI, ThinkingLevel, type Part, type Schema } from "@google/genai";

const model = "gemini-3.8-flash";

export async function generateStructured<T>(prompt: string, schema: Schema, image?: { mimeType: string; data: string }, options: { fast?: boolean } = {}): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini is not configured. Add GEMINI_API_KEY on the server.");
  const ai = new GoogleGenAI({ apiKey });
  let lastError: unknown;
  const maxAttempts = 3;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: image ? [{ text: prompt }, { inlineData: { mimeType: image.mimeType, data: image.data } }] satisfies Part[] : prompt,
        config: { responseMimeType: "application/json", responseSchema: schema, ...(options.fast ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}) },
      });
      if (!response.text) throw new Error("Gemini returned an empty response.");
      return JSON.parse(response.text) as T;
    } catch (error) {
      lastError = error;
      if (attempt + 1 < maxAttempts && isRetryable(error)) {
        const backoffMs = 800 * 2 ** attempt + Math.floor(Math.random() * 250);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      } else break;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Gemini request failed.");
}

function isRetryable(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /429|500|502|503|504|timeout|temporar/i.test(message);
}
