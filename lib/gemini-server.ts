import { GoogleGenAI } from "@google/genai";

export interface GenerateRequestBody {
  prompt?: unknown;
  systemInstruction?: unknown;
  imageDataUrl?: unknown;
}

export interface GeminiHandlerResult {
  status: number;
  body: {
    text?: string;
    error?: string;
  };
}

function createAiClient(): GoogleGenAI | null {
  const rawKey = process.env.GEMINI_API_KEY?.trim() || "";
  const apiKey = rawKey.replace(/^["']|["']$/g, "").trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export async function handleGeminiGenerate(
  rawBody: unknown
): Promise<GeminiHandlerResult> {
  const ai = createAiClient();
  if (!ai) {
    return {
      status: 500,
      body: {
        error:
          "La variable d'environnement GEMINI_API_KEY n'est pas configurée sur le serveur.",
      },
    };
  }

  const body = (rawBody ?? {}) as GenerateRequestBody;
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const systemInstruction =
    typeof body.systemInstruction === "string"
      ? body.systemInstruction.trim()
      : "";
  const imageDataUrl =
    typeof body.imageDataUrl === "string" ? body.imageDataUrl.trim() : "";

  if (!prompt) {
    return {
      status: 400,
      body: { error: "Le champ 'prompt' est requis." },
    };
  }

  if (prompt.length > 20000 || systemInstruction.length > 10000) {
    return {
      status: 400,
      body: {
        error: "Le texte fourni dépasse la longueur maximale autorisée.",
      },
    };
  }

  let contents:
    | string
    | {
        parts: Array<
          { inlineData: { mimeType: string; data: string } } | { text: string }
        >;
      } = prompt;

  if (imageDataUrl) {
    const match = imageDataUrl.match(
      /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/
    );
    if (!match) {
      return {
        status: 400,
        body: {
          error:
            "Format d'image invalide. Utilisez une image PNG, JPEG ou WebP.",
        },
      };
    }
    const mimeType = match[1] === "image/jpg" ? "image/jpeg" : match[1];
    const data = match[2];
    contents = {
      parts: [{ inlineData: { mimeType, data } }, { text: prompt }],
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents,
      config: systemInstruction ? { systemInstruction } : undefined,
    });

    const text = response.text?.trim();
    if (!text) {
      return {
        status: 502,
        body: { error: "Gemini n'a renvoyé aucun contenu textuel." },
      };
    }

    return {
      status: 200,
      body: { text },
    };
  } catch (err: unknown) {
    const errorObj = err as { status?: number; message?: string };
    const status =
      typeof errorObj?.status === "number" &&
      errorObj.status >= 400 &&
      errorObj.status < 600
        ? errorObj.status
        : 500;
    const message =
      errorObj?.message || "Erreur lors de l'appel à l'API Gemini.";
    console.error("[Gemini API Error]", message);

    const isInvalidKey =
      status === 401 ||
      status === 403 ||
      message.includes("API key not valid") ||
      message.includes("API_KEY_INVALID") ||
      message.includes("ACCESS_TOKEN_TYPE_UNSUPPORTED") ||
      message.includes("PERMISSION_DENIED");

    if (isInvalidKey) {
      return {
        status,
        body: {
          error:
            "Clé API Gemini invalide ou non reconnue. Veuillez vérifier ou sélectionner une clé API valide (commençant par AIza...) dans Settings > Secrets (AI Studio) ou Settings → Environment Variables (Vercel).",
        },
      };
    }

    if (status === 429 || message.includes("RESOURCE_EXHAUSTED")) {
      return {
        status: 429,
        body: {
          error:
            "Quota de l'API Gemini dépassé. Veuillez réessayer plus tard ou vérifier votre forfait dans Google AI Studio.",
        },
      };
    }

    return {
      status,
      body: { error: message },
    };
  }
}
