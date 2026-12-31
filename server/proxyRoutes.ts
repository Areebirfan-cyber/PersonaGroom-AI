export interface ProxyEnv {
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODELS?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_API_TOKEN?: string;
  PIXABAY_API_KEY?: string;
  [key: string]: string | undefined;
}

export interface ProxyJsonResult {
  status: number;
  body: Record<string, any>;
}

const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_OPENROUTER_MODELS = [
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-3-27b-it:free',
  'deepseek/deepseek-r1:free',
  'qwen/qwen-2.5-72b-instruct:free',
];
const CF_FLUX_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const CF_SDXL_BACKUP_MODEL = '@cf/bytedance/stable-diffusion-xl-lightning';

export async function handleChatFallbackProxy(
  payload: Record<string, any>,
  env: ProxyEnv
): Promise<ProxyJsonResult> {
  const provider = String(payload?.provider || '').trim().toLowerCase();
  const messages = Array.isArray(payload?.messages) ? payload.messages : [];
  const systemPrompt = typeof payload?.systemPrompt === 'string' ? payload.systemPrompt.trim() : '';
  const maxTokens = Math.min(4096, Math.max(128, Number(payload?.maxTokens) || 3200));

  const formattedMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
  if (systemPrompt) {
    formattedMessages.push({ role: 'system', content: systemPrompt });
  }
  for (const m of messages) {
    const roleRaw = String(m?.role || 'user').toLowerCase();
    const role: 'system' | 'user' | 'assistant' =
      roleRaw === 'assistant' || roleRaw === 'model' || roleRaw === 'bot'
        ? 'assistant'
        : roleRaw === 'system'
        ? 'system'
        : 'user';
    const content = String(m?.content ?? m?.text ?? '').trim();
    if (content) {
      formattedMessages.push({ role, content });
    }
  }

  if (formattedMessages.length === 0) {
    return { status: 400, body: { error: 'EMPTY_MESSAGES' } };
  }

  if (provider === 'groq') {
    const apiKey = String(env.GROQ_API_KEY || '').trim();
    if (!apiKey) {
      return { status: 503, body: { error: 'MISSING_GROQ_API_KEY' } };
    }
    const model = String(env.GROQ_MODEL || DEFAULT_GROQ_MODEL).trim() || DEFAULT_GROQ_MODEL;
    try {
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: formattedMessages,
          max_tokens: maxTokens,
          temperature: 0.45,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!resp.ok) {
        return { status: resp.status, body: { error: `GROQ_HTTP_${resp.status}` } };
      }
      const data: any = await resp.json().catch(() => null);
      const text = String(data?.choices?.[0]?.message?.content || '').trim();
      if (!text) {
        return { status: 502, body: { error: 'GROQ_EMPTY' } };
      }
      return { status: 200, body: { text, modelUsed: model, provider: 'groq' } };
    } catch {
      return { status: 502, body: { error: 'GROQ_FETCH_ERROR' } };
    }
  }

  if (provider === 'openrouter') {
    const apiKey = String(env.OPENROUTER_API_KEY || '').trim();
    if (!apiKey) {
      return { status: 503, body: { error: 'MISSING_OPENROUTER_API_KEY' } };
    }
    const modelsEnv = String(env.OPENROUTER_MODELS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const models = modelsEnv.length > 0 ? modelsEnv : DEFAULT_OPENROUTER_MODELS;
    let lastStatus = 502;
    for (const model of models) {
      try {
        const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            models,
            messages: formattedMessages,
            max_tokens: maxTokens,
            temperature: 0.45,
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (!resp.ok) {
          lastStatus = resp.status;
          if (resp.status === 401 || resp.status === 403) {
            return { status: resp.status, body: { error: `OPENROUTER_HTTP_${resp.status}` } };
          }
          continue;
        }
        const data: any = await resp.json().catch(() => null);
        const rawText = String(data?.choices?.[0]?.message?.content || '').trim();
        const text = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
        if (text) {
          return {
            status: 200,
            body: { text, modelUsed: data?.model || model, provider: 'openrouter', usedBackupAi: true },
          };
        }
      } catch {
        lastStatus = 502;
      }
    }
    return { status: lastStatus, body: { error: `OPENROUTER_HTTP_${lastStatus}` } };
  }

  return { status: 400, body: { error: 'UNSUPPORTED_PROVIDER' } };
}

function normalizeBase64ImageDataUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const stripped = trimmed.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
  if (stripped.length < 100) return null;
  const mime = stripped.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${stripped}`;
}

export async function handleCloudflareImageProxy(
  payload: Record<string, any>,
  env: ProxyEnv
): Promise<ProxyJsonResult> {
  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = String(env.CLOUDFLARE_API_TOKEN || '').trim();
  if (!accountId || !apiToken) {
    return { status: 503, body: { error: 'MISSING_CLOUDFLARE_SECRETS' } };
  }

  const prompt = String(payload?.prompt || '').trim();
  if (!prompt) {
    return { status: 400, body: { error: 'MISSING_PROMPT' } };
  }

  const requestedModel = String(payload?.model || '').trim();
  const attempts: Array<{ model: string; body: Record<string, any> }> =
    requestedModel === CF_SDXL_BACKUP_MODEL
      ? [{ model: CF_SDXL_BACKUP_MODEL, body: { prompt } }]
      : [
          { model: CF_FLUX_MODEL, body: { prompt, num_steps: 4 } },
          { model: CF_SDXL_BACKUP_MODEL, body: { prompt } },
        ];

  let lastStatus = 502;
  for (const attempt of attempts) {
    try {
      const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
        accountId
      )}/ai/run/${attempt.model}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(attempt.body),
        signal: AbortSignal.timeout(22000),
      });

      if (!resp.ok) {
        lastStatus = resp.status;
        if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
          return { status: resp.status, body: { error: `CF_HTTP_${resp.status}` } };
        }
        continue;
      }

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json')) {
        const json: any = await resp.json().catch(() => null);
        const rawImage = json?.result?.image;
        if (typeof rawImage === 'string') {
          const dataUrl = normalizeBase64ImageDataUrl(rawImage);
          if (dataUrl) {
            return { status: 200, body: { imageDataUrl: dataUrl, modelUsed: attempt.model } };
          }
        }
        lastStatus = 502;
        continue;
      }

      if (contentType.startsWith('image/')) {
        const arrayBuf = await resp.arrayBuffer();
        if (arrayBuf.byteLength > 200) {
          const base64 = Buffer.from(arrayBuf).toString('base64');
          const mime = base64.startsWith('iVBOR') ? 'image/png' : contentType.split(';')[0] || 'image/jpeg';
          return {
            status: 200,
            body: { imageDataUrl: `data:${mime};base64,${base64}`, modelUsed: attempt.model },
          };
        }
      }
      lastStatus = 502;
    } catch {
      lastStatus = 502;
    }
  }

  return { status: lastStatus, body: { error: `CF_HTTP_${lastStatus}` } };
}

export async function handlePixabayProxy(
  payload: Record<string, any>,
  env: ProxyEnv
): Promise<ProxyJsonResult> {
  const apiKey = String(env.PIXABAY_API_KEY || '').trim();
  if (!apiKey) {
    return { status: 503, body: { error: 'MISSING_PIXABAY_KEY' } };
  }

  const rawQuery = String(payload?.query || payload?.prompt || '')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  if (!rawQuery) {
    return { status: 400, body: { error: 'EMPTY' } };
  }

  try {
    const url = `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(
      rawQuery
    )}&image_type=photo&orientation=vertical&safesearch=true&per_page=5`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!resp.ok) {
      return { status: resp.status, body: { error: `PIXABAY_HTTP_${resp.status}` } };
    }
    const data: any = await resp.json().catch(() => null);
    const hits = Array.isArray(data?.hits) ? data.hits : [];
    for (const hit of hits) {
      const candidate = String(hit?.largeImageURL || hit?.webformatURL || '').trim();
      if (candidate.startsWith('https://')) {
        return { status: 200, body: { imageUrl: candidate } };
      }
    }
    return { status: 404, body: { error: 'EMPTY' } };
  } catch {
    return { status: 502, body: { error: 'EMPTY' } };
  }
}
