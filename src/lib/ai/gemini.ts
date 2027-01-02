import { GoogleGenAI, ThinkingLevel, type Part, type Schema } from "@google/genai";

const model = "gemini-3.8-flash";
// Quickest model for what a person waits on (chat, food photos, workout picks).
const liteModel = "gemini-3.5-flash-lite";
const FAST_TIMEOUT_MS = 25_000;
const DEEP_TIMEOUT_MS = 60_000;

type Attempt = { model: string; low?: boolean };

export async function generateStructured<T>(prompt: string, schema: Schema, image?: { mimeType: string; data: string }, options: { fast?: boolean; deep?: boolean; think?: boolean } = {}): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini is not configured. Add GEMINI_API_KEY on the server.");
  const ai = new GoogleGenAI({ apiKey });
  // Fast calls start on the lite model and fall back to the main one if it fails or stalls.
  // `think` lets the lite model reason briefly. `deep` is the person asking for a careful answer: main model first.
  const quick: Attempt[] = [{ model: liteModel, low: options.think }, { model, low: true }];
  const attempts: Attempt[] = options.deep ? [{ model }, { model: liteModel, low: true }] : options.fast ? quick : [{ model }, { model }, { model }];
  const timeout = options.deep ? DEEP_TIMEOUT_MS : options.fast ? FAST_TIMEOUT_MS : 0;
  let lastError: unknown;
  for (const [index, attempt] of attempts.entries()) {
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: image ? [{ text: prompt }, { inlineData: { mimeType: image.mimeType, data: image.data } }] satisfies Part[] : prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: schema,
          ...(attempt.low ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          ...(timeout ? { abortSignal: AbortSignal.timeout(timeout) } : {}),
        },
      });
      if (!response.text) throw new Error("Gemini returned an empty response.");
      return JSON.parse(response.text) as T;
    } catch (error) {
      lastError = error;
      console.error(`Gemini ${attempt.model} failed:`, error instanceof Error ? error.message.slice(0, 300) : error);
      const last = index + 1 === attempts.length;
      if (last || (!timeout && !isRetryable(error))) break;
      if (!timeout) await new Promise((resolve) => setTimeout(resolve, 800 * 2 ** index + Math.floor(Math.random() * 250)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Gemini request failed.");
}

function isRetryable(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /429|500|502|503|504|timeout|temporar/i.test(message);
}
