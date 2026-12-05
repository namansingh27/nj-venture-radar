import Anthropic from '@anthropic-ai/sdk';

export const MODELS = {
  smart: process.env.CLAUDE_SMART_MODEL || 'claude-sonnet-5',
  fast: process.env.CLAUDE_FAST_MODEL || 'claude-haiku-4-5-20251001',
};

let _client;
export function claude() {
  if (!_client) {
    const workspace = process.env.ANTHROPIC_WORKSPACE_ID;
    _client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
      ...(workspace && { defaultHeaders: { 'anthropic-workspace-id': workspace } }),
    });
  }
  return _client;
}

// Anthropic server-side web search tool (org admin must enable web search in the Console)
export const webSearch = (maxUses = 5) => ({ type: 'web_search_20250305', name: 'web_search', max_uses: maxUses });

// Running spend tracker ($ per 1M tokens; web search $10 per 1k searches)
const PRICES = { 'claude-sonnet-5': [2, 10], 'claude-haiku-4-5': [1, 5], 'claude-haiku-5-5': [0.1, 0.5], 'claude-opus-5-5': [4, 20] };
export const spend = { input: 0, output: 0, searches: 0, usd: 0 };
function track(model, u) {
  if (!u) return;
  const key = Object.keys(PRICES).find((k) => model.startsWith(k));
  const [pin, pout] = PRICES[key] || [2, 10];
  const inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1;
  const searches = u.server_tool_use?.web_search_requests || 0;
  spend.input += inTok;
  spend.output += u.output_tokens || 0;
  spend.searches += searches;
  spend.usd += (inTok * pin + (u.output_tokens || 0) * pout) / 1e6 + searches * 0.01;
}
export const spendSummary = () =>
  `~$${spend.usd.toFixed(2)} (${Math.round(spend.input / 1000)}k in, ${Math.round(spend.output / 1000)}k out, ${spend.searches} searches)`;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function withRetry(fn, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      const status = e?.status;
      if (status && ![429, 500, 502, 503, 529].includes(status)) throw e;
      await sleep(3000 * (i + 1));
    }
  }
  throw last;
}

// Strip markdown and dash artifacts from generated prose (StartupHub lesson)
export function cleanText(s) {
  if (typeof s !== 'string') return s;
  return s
    .replace(/\s*[\u2014\u2013]\s*/g, ', ')
    .replace(/\*\*|__|`/g, '')
    .replace(/^#+\s*/gm, '')
    .trim();
}

export function extractJson(text) {
  if (!text) return null;
  const candidates = [];
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) candidates.push(fence[1]);
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first !== -1 && last > first) candidates.push(text.slice(first, last + 1));
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {}
  }
  return null;
}

// Text written after the last tool block (where the final JSON answer lives)
function finalText(content) {
  let lastTool = -1;
  content.forEach((b, i) => {
    if (b.type !== 'text') lastTool = i;
  });
  const tail = content.slice(lastTool + 1).filter((b) => b.type === 'text');
  const src = tail.length ? tail : content.filter((b) => b.type === 'text');
  return src.map((b) => b.text).join('');
}

function describeTool(b) {
  if (b.name === 'query_sbir') return `Searching NJ SBIR awards for "${b.input?.keyword ?? ''}"`;
  if (b.name === 'check_patents') return `Checking patents for ${b.input?.company_name ?? ''}`;
  return `Using ${b.name}`;
}

// Single call, JSON out
export async function askJson({ model = MODELS.fast, system, prompt, maxTokens = 16000 }) {
  const res = await withRetry(() =>
    claude().messages.create({
      model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: prompt }],
    })
  );
  track(model, res.usage);
  const text = finalText(res.content);
  return extractJson(text);
}

/**
 * Agent loop supporting custom tools (handlers) and server tools (web search).
 * onEvent receives { kind: 'step', text } for every search or tool call so the UI can stream them.
 */
export async function runAgent({
  model = MODELS.smart,
  system,
  prompt,
  tools = [],
  handlers = {},
  maxTurns = 10,
  maxTokens = 16000,
  onEvent = () => {},
}) {
  const messages = [{ role: 'user', content: prompt }];
  const base = { model, max_tokens: maxTokens, system, messages };
  if (tools.length) base.tools = tools;

  for (let turn = 0; turn < maxTurns; turn++) {
    const res = await withRetry(() => claude().messages.create({ ...base, messages }));
    track(model, res.usage);

    for (const b of res.content) {
      if (b.type === 'server_tool_use' && b.name === 'web_search') {
        onEvent({ kind: 'step', text: `Searching the web: ${b.input?.query ?? ''}` });
      }
      if (b.type === 'tool_use') onEvent({ kind: 'step', text: describeTool(b) });
    }
    messages.push({ role: 'assistant', content: res.content });

    if (res.stop_reason === 'tool_use') {
      const results = [];
      for (const b of res.content.filter((x) => x.type === 'tool_use')) {
        let out;
        try {
          const h = handlers[b.name];
          out = h ? await h(b.input || {}) : { error: `Unknown tool ${b.name}` };
        } catch (e) {
          out = { error: String(e?.message || e) };
        }
        results.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(out).slice(0, 20000) });
      }
      messages.push({ role: 'user', content: results });
      continue;
    }
    if (res.stop_reason === 'pause_turn') continue; // server tool paused a long turn; resend to continue

    const text = finalText(res.content);
    return { text, json: extractJson(text) };
  }

  // Out of turns: force a final answer without tools
  const closing = { type: 'text', text: 'Stop using tools now. Return your final JSON answer only.' };
  const last = messages[messages.length - 1];
  if (last.role === 'user' && Array.isArray(last.content)) last.content.push(closing);
  else messages.push({ role: 'user', content: [closing] });
  const res = await withRetry(() =>
    claude().messages.create({ ...base, messages, ...(tools.length ? { tool_choice: { type: 'none' } } : {}) })
  );
  track(model, res.usage);
  const text = finalText(res.content);
  return { text, json: extractJson(text) };
}
