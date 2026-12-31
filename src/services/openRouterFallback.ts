export const OPENROUTER_FREE_MODELS = [
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-3-27b-it:free',
  'deepseek/deepseek-r1:free',
  'qwen/qwen-2.5-72b-instruct:free',
] as const;

export interface OpenRouterFallbackResult {
  text: string;
  modelUsed: string;
  usedBackupAi: boolean;
}

function stripReasoningTags(raw: string): string {
  return String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

/**
 * Calls OpenRouter free models in strict fallback order.
 * Uses `VITE_OPENROUTER_API_KEY` if configured in the client environment,
 * otherwise routes seamlessly through the server-side `/api/chat/fallback` proxy
 * (which reads `OPENROUTER_API_KEY` safely on the backend).
 */
export async function callOpenRouterAutoFallback(params: {
  systemPrompt?: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<OpenRouterFallbackResult | null> {
  const clientKey = String(
    (import.meta as any)?.env?.VITE_OPENROUTER_API_KEY || ''
  ).trim();

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
  if (params.systemPrompt?.trim()) {
    messages.push({ role: 'system', content: params.systemPrompt.trim() });
  }
  messages.push({ role: 'user', content: params.userPrompt.trim() });

  if (clientKey) {
    for (const model of OPENROUTER_FREE_MODELS) {
      try {
        const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${clientKey}`,
            'Content-Type': 'application/json',
            'X-Title': 'PersonaGroom AI',
          },
          body: JSON.stringify({
            model,
            messages,
            temperature: params.temperature ?? 0.45,
            max_tokens: params.maxTokens ?? 1200,
          }),
          signal: AbortSignal.timeout(params.timeoutMs ?? 18000),
        });
        if (resp.status === 401 || resp.status === 403) {
          break;
        }
        if (!resp.ok) {
          continue;
        }
        const data: any = await resp.json().catch(() => null);
        const cleaned = stripReasoningTags(data?.choices?.[0]?.message?.content || '');
        if (cleaned) {
          return { text: cleaned, modelUsed: data?.model || model, usedBackupAi: true };
        }
      } catch {
        continue;
      }
    }
  }

  // Fallback to server-side OpenRouter proxy (uses server OPENROUTER_API_KEY)
  try {
    const resp = await fetch('/api/chat/fallback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'openrouter',
        systemPrompt: params.systemPrompt || '',
        messages: [{ role: 'user', content: params.userPrompt }],
        maxTokens: params.maxTokens ?? 1200,
      }),
      signal: AbortSignal.timeout(params.timeoutMs ?? 20000),
    });
    if (!resp.ok) return null;
    const data: any = await resp.json().catch(() => null);
    const cleaned = stripReasoningTags(data?.text || '');
    if (cleaned) {
      return {
        text: cleaned,
        modelUsed: String(data?.modelUsed || OPENROUTER_FREE_MODELS[0]),
        usedBackupAi: true,
      };
    }
  } catch {
    return null;
  }

  return null;
}
