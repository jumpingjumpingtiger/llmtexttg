import type { LLMProvider } from "@/lib/types";
import { mockMeta, mockSlice } from "./mock";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ProviderConfig {
  provider: LLMProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
}

/**
 * Resolve the active LLM config. The provider comes from LLM_PROVIDER; if the
 * selected provider has no API key, fall back to mock (so it works out of the box).
 */
export function resolveProvider(): ProviderConfig {
  const provider = (process.env.LLM_PROVIDER || "mock") as LLMProvider;

  const presets: Record<
    Exclude<LLMProvider, "mock">,
    { baseUrl: string; model: string; keyEnv: string }
  > = {
    openai: {
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4o-mini",
      keyEnv: "OPENAI_API_KEY",
    },
    doubao: {
      baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
      model: "doubao-seed-2-0-pro-260215",
      keyEnv: "DOUBAO_API_KEY",
    },
    alibaba: {
      baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      model: "qwen-plus",
      keyEnv: "ALIBABA_API_KEY",
    },
    anthropic: {
      baseUrl: "https://api.anthropic.com/v1",
      model: "claude-3-5-sonnet-latest",
      keyEnv: "ANTHROPIC_API_KEY",
    },
    gemini: {
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
      model: "gemini-1.5-flash",
      keyEnv: "GEMINI_API_KEY",
    },
    deepseek: {
      baseUrl: "https://api.deepseek.com/",
      model: "deepseek-v4-flash",
      keyEnv: "DEEPSEEK_API_KEY",
    }
  };

  if (provider === "mock") {
    return { provider: "mock", apiKey: "", baseUrl: "", model: "mock" };
  }

  const preset = presets[provider];
  const apiKey = process.env[preset.keyEnv] || "";
  if (!apiKey) {
    // No key -> fall back to mock for keyless local debugging
    return { provider: "mock", apiKey: "", baseUrl: "", model: "mock" };
  }

  return {
    provider,
    apiKey,
    baseUrl: process.env.LLM_BASE_URL || preset.baseUrl,
    model: process.env.LLM_MODEL || preset.model,
  };
}

export function isMock(): boolean {
  return resolveProvider().provider === "mock";
}

/** Unified chat interface: send messages, get back the raw text response. */
export async function chat(messages: ChatMessage[]): Promise<string> {
  const cfg = resolveProvider();

  if (cfg.provider === "anthropic") return chatAnthropic(cfg, messages);
  if (cfg.provider === "gemini") return chatGemini(cfg, messages);
  // openai / doubao / alibaba / deepseek all speak the OpenAI-compatible protocol
  return chatOpenAICompatible(cfg, messages);
}

async function chatOpenAICompatible(
  cfg: ProviderConfig,
  messages: ChatMessage[]
): Promise<string> {
  // LLM_JSON_MODE: auto (default) | on | off
  // Some models (e.g. certain Doubao models) don't support response_format.json_object.
  // In auto mode we first try with the parameter, then retry without it on a related 400.
  const jsonMode = (process.env.LLM_JSON_MODE || "auto").toLowerCase();

  const call = async (withJson: boolean): Promise<Response> => {
    const body: Record<string, unknown> = {
      model: cfg.model,
      messages,
      temperature: 0.2,
    };
    if (withJson) body.response_format = { type: "json_object" };
    return fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(body),
    });
  };

  let res = await call(jsonMode !== "off");

  if (!res.ok) {
    const errText = await res.text();
    const isJsonFormatError =
      res.status === 400 &&
      jsonMode === "auto" &&
      /response_format|json_object/i.test(errText);
    if (isJsonFormatError) {
      // Model doesn't support json_object; retry without it (the prompt already demands pure JSON)
      res = await call(false);
      if (!res.ok) {
        throw new Error(
          `LLM(${cfg.provider}) error ${res.status}: ${await res.text()}`
        );
      }
    } else {
      throw new Error(`LLM(${cfg.provider}) error ${res.status}: ${errText}`);
    }
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

async function chatAnthropic(
  cfg: ProviderConfig,
  messages: ChatMessage[]
): Promise<string> {
  const system = messages.find((m) => m.role === "system")?.content ?? "";
  const rest = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role, content: m.content }));

  const res = await fetch(`${cfg.baseUrl}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": cfg.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: 4096,
      temperature: 0.2,
      system,
      messages: rest,
    }),
  });
  if (!res.ok) {
    throw new Error(`LLM(anthropic) error ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  return data.content?.[0]?.text ?? "";
}

async function chatGemini(
  cfg: ProviderConfig,
  messages: ChatMessage[]
): Promise<string> {
  const system = messages.find((m) => m.role === "system")?.content ?? "";
  const userParts = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ text: m.content }));

  const url = `${cfg.baseUrl}/models/${cfg.model}:generateContent?key=${cfg.apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents: [{ role: "user", parts: userParts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`LLM(gemini) error ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

/** The model returned content that cannot be parsed as JSON (e.g. a refusal like "Sorry, no relevant results found."). */
export class LLMParseError extends Error {
  raw: string;
  constructor(raw: string) {
    super(`LLM returned non-JSON content: ${raw.slice(0, 120)}`);
    this.name = "LLMParseError";
    this.raw = raw;
  }
}

/** Robustly parse JSON from a model response (tolerates code fences / surrounding noise; throws LLMParseError if not JSON). */
export function parseJSON<T>(raw: string): T {
  let s = (raw || "").trim();
  // Strip ```json ... ``` fences
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  // Keep from the first { to the last }
  const first = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (first < 0 || last <= first) {
    // No JSON structure (e.g. a refusal or plain text)
    throw new LLMParseError(raw);
  }
  s = s.slice(first, last + 1);
  try {
    return JSON.parse(s) as T;
  } catch {
    throw new LLMParseError(raw);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Chat + JSON parse with retries.
 * Retries on network errors, HTTP errors, and non-JSON responses (refusals).
 * Retry count is controlled by LLM_MAX_RETRIES (default 3, i.e. up to 4 attempts).
 */
export async function chatJSON<T>(
  messages: ChatMessage[],
  opts?: { retries?: number }
): Promise<T> {
  const maxRetries =
    opts?.retries ?? Math.max(0, Number(process.env.LLM_MAX_RETRIES || 3));
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const raw = await chat(messages);
      return parseJSON<T>(raw);
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        // Exponential backoff + jitter to ease rate limits / transient errors under load
        const backoff = Math.min(8000, 500 * 2 ** attempt) + Math.random() * 300;
        await sleep(backoff);
      }
    }
  }
  throw lastErr;
}

// Reuse deterministic synthetic data in mock mode
export { mockMeta, mockSlice };
