// One adapter per AI company for API-key mode. An adapter only translates: our messages and tools into
// that company's request, and its reply into a `StepResult`. The loop, limits and errors are in directApiProvider.ts.
import type { AgentEffort } from '../../../src/domain/types';
import type { McpToolDef } from '../../mcp/tools';
import type { TurnImage } from './image';

export interface SessionTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ToolCall {
  id: string;
  name: string;
  /** Undefined when the model wrote arguments that aren't valid JSON. */
  args: Record<string, unknown> | undefined;
}

export interface ToolOutcome {
  call: ToolCall;
  ok: boolean;
  result: unknown;
}

export interface StepResult {
  text: string;
  calls: ToolCall[];
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  /** The reply isn't complete, so its tool calls must not run. */
  stopped?: 'cut-off' | 'declined';
}

export type PostJson = (url: string, headers: Record<string, string>, body: unknown) => Promise<unknown>;

export interface AdapterInput {
  apiKey: string;
  model: string;
  system: string;
  turns: SessionTurn[];
  tools: McpToolDef[];
  effort?: AgentEffort;
  image?: TurnImage;
  post: PostJson;
}

export interface DirectAdapter {
  /** One request. With `wrapUp`, the model gets that note and may not call tools. */
  step(wrapUp?: string): Promise<StepResult>;
  addResults(results: ToolOutcome[]): void;
}

/** Room for a long script plus the model's thinking, which counts towards the same limit. */
const CLAUDE_MAX_TOKENS = 16_000;

/** Claude models from before the effort setting. They answer it with an error. */
const claudeHasEffort = (model: string) => !/claude-3|haiku-4|sonnet-4-[0-25]|opus-4-[0-2]/i.test(model);

export function claudeAdapter({ apiKey, model, system, turns, tools, effort, image, post }: AdapterInput): DirectAdapter {
  type Block =
    | { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }
    | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
    | { type: 'tool_use'; id: string; name: string; input?: Record<string, unknown> }
    | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };

  const lastHistoryIdx = turns.length >= 3 ? turns.length - 2 : -1;
  const messages: { role: 'user' | 'assistant'; content: string | Block[] }[] = turns.map((t, idx) =>
    idx === lastHistoryIdx
      ? { role: t.role, content: [{ type: 'text', text: t.content, cache_control: { type: 'ephemeral' } }] }
      : { role: t.role, content: t.content },
  );
  const last = messages.at(-1);
  if (image && last && typeof last.content === 'string') {
    last.content = [
      { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.base64 } },
      { type: 'text', text: last.content },
    ];
  }

  return {
    async step(wrapUp) {
      const tail = messages.at(-1);
      if (wrapUp && Array.isArray(tail?.content)) tail.content.push({ type: 'text', text: wrapUp });
      const data = (await post(
        'https://api.anthropic.com/v1/messages',
        { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        {
          model,
          max_tokens: CLAUDE_MAX_TOKENS,
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          tools: tools.map((t, idx) => ({
            name: t.name,
            description: t.description,
            input_schema: t.inputSchema,
            ...(idx === tools.length - 1 ? { cache_control: { type: 'ephemeral' } } : {}),
          })),
          messages,
          ...(effort && claudeHasEffort(model) ? { output_config: { effort } } : {}),
          ...(wrapUp ? { tool_choice: { type: 'none' } } : {}),
        },
      )) as {
        content?: Block[];
        stop_reason?: string;
        usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
      };
      const blocks = data.content ?? [];
      // Sent back exactly as received: thinking blocks are only valid unchanged.
      messages.push({ role: 'assistant', content: blocks });
      const cached = data.usage?.cache_read_input_tokens ?? 0;
      return {
        text: blocks.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim(),
        calls: blocks.flatMap((b) => (b.type === 'tool_use' ? [{ id: b.id, name: b.name, args: b.input ?? {} }] : [])),
        inputTokens: (data.usage?.input_tokens ?? 0) + cached + (data.usage?.cache_creation_input_tokens ?? 0),
        cachedInputTokens: cached,
        outputTokens: data.usage?.output_tokens ?? 0,
        ...(data.stop_reason === 'max_tokens' || data.stop_reason === 'model_context_window_exceeded' ? { stopped: 'cut-off' as const } : {}),
        ...(data.stop_reason === 'refusal' ? { stopped: 'declined' as const } : {}),
      };
    },
    addResults(results) {
      messages.push({
        role: 'user',
        content: results.map((r) => ({
          type: 'tool_result',
          tool_use_id: r.call.id,
          content: JSON.stringify(r.result),
          ...(r.ok ? {} : { is_error: true }),
        })),
      });
    },
  };
}

function parseArgs(raw: string | undefined): Record<string, unknown> | undefined {
  try {
    const parsed = JSON.parse(raw || '{}') as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** The Responses API: OpenAI's newer models don't support tools on Chat Completions. */
export function openAiAdapter({ apiKey, model, system, turns, tools, effort, image, post }: AdapterInput): DirectAdapter {
  type OutputItem = {
    type?: string;
    call_id?: string;
    name?: string;
    arguments?: string;
    content?: { type?: string; text?: string; refusal?: string }[];
  };
  const reasons = /^(gpt-[5-9]|o\d)/i.test(model);
  const input: unknown[] = turns.map((t, idx) =>
    image && idx === turns.length - 1
      ? {
          role: t.role,
          content: [
            { type: 'input_text', text: t.content },
            { type: 'input_image', image_url: `data:${image.mediaType};base64,${image.base64}` },
          ],
        }
      : { role: t.role, content: t.content },
  );

  return {
    async step(wrapUp) {
      if (wrapUp) input.push({ role: 'user', content: wrapUp });
      const data = (await post(
        'https://api.openai.com/v1/responses',
        { authorization: `Bearer ${apiKey}` },
        {
          model,
          instructions: system,
          input,
          // `strict` would need every optional field listed as required.
          tools: tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.inputSchema, strict: false })),
          // OpenAI keeps nothing between steps, so its reasoning comes back encrypted and we send it on.
          store: false,
          ...(reasons ? { include: ['reasoning.encrypted_content'] } : {}),
          ...(reasons && effort ? { reasoning: { effort } } : {}),
          ...(wrapUp ? { tool_choice: 'none' } : {}),
        },
      )) as {
        status?: string;
        incomplete_details?: { reason?: string } | null;
        output?: OutputItem[];
        usage?: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number } };
      };
      const output = data.output ?? [];
      input.push(...output);
      const parts = output.flatMap((o) => (o.type === 'message' ? (o.content ?? []) : []));
      const declined = parts.some((p) => p.type === 'refusal') || data.incomplete_details?.reason === 'content_filter';
      return {
        text: parts.map((p) => p.text ?? p.refusal ?? '').join('\n').trim(),
        calls: output.flatMap((o) =>
          o.type === 'function_call' && o.call_id && o.name ? [{ id: o.call_id, name: o.name, args: parseArgs(o.arguments) }] : [],
        ),
        inputTokens: data.usage?.input_tokens ?? 0,
        cachedInputTokens: data.usage?.input_tokens_details?.cached_tokens ?? 0,
        outputTokens: data.usage?.output_tokens ?? 0,
        ...(declined ? { stopped: 'declined' as const } : data.status === 'incomplete' ? { stopped: 'cut-off' as const } : {}),
      };
    },
    addResults(results) {
      input.push(...results.map((r) => ({ type: 'function_call_output', call_id: r.call.id, output: JSON.stringify(r.ok ? r.result : { error: r.result }) })));
    },
  };
}

const GEMINI_DECLINED = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION']);

export function geminiAdapter({ apiKey, model, system, turns, tools, effort, image, post }: AdapterInput): DirectAdapter {
  type Part = {
    text?: string;
    inlineData?: { mimeType: string; data: string };
    functionCall?: { id?: string; name?: string; args?: Record<string, unknown> };
    functionResponse?: { id?: string; name: string; response: { result: unknown } };
  };
  const contents: { role: 'user' | 'model'; parts: Part[] }[] = turns.map((t) => ({
    role: t.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: t.content }],
  }));
  if (image) contents.at(-1)?.parts.unshift({ inlineData: { mimeType: image.mediaType, data: image.base64 } });

  const thinkingConfig = !effort
    ? undefined
    : /gemini-2\.5/i.test(model)
      ? { thinkingBudget: effort === 'low' ? 0 : effort === 'high' ? 8192 : 2048 }
      : /gemini-[3-9]/i.test(model)
        ? { thinkingLevel: effort }
        : undefined;

  return {
    async step(wrapUp) {
      if (wrapUp) contents.at(-1)?.parts.push({ text: wrapUp });
      const data = (await post(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {},
        {
          systemInstruction: { parts: [{ text: system }] },
          contents,
          tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: t.inputSchema })) }],
          ...(thinkingConfig ? { generationConfig: { thinkingConfig } } : {}),
          ...(wrapUp ? { toolConfig: { functionCallingConfig: { mode: 'NONE' } } } : {}),
        },
      )) as {
        candidates?: { finishReason?: string; content?: { parts?: Part[] } }[];
        promptFeedback?: { blockReason?: string };
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number };
      };
      const candidate = data.candidates?.[0];
      // Sent back exactly as received: parts can carry a signature Gemini checks.
      const parts = candidate?.content?.parts ?? [];
      contents.push({ role: 'model', parts });
      const declined = Boolean(data.promptFeedback?.blockReason) || GEMINI_DECLINED.has(candidate?.finishReason ?? '');
      return {
        text: parts.flatMap((p) => (p.text ? [p.text] : [])).join('\n').trim(),
        calls: parts.flatMap((p) =>
          p.functionCall?.name ? [{ id: p.functionCall.id ?? '', name: p.functionCall.name, args: p.functionCall.args ?? {} }] : [],
        ),
        inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
        cachedInputTokens: data.usageMetadata?.cachedContentTokenCount ?? 0,
        outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
        ...(declined ? { stopped: 'declined' as const } : candidate?.finishReason === 'MAX_TOKENS' ? { stopped: 'cut-off' as const } : {}),
      };
    },
    addResults(results) {
      contents.push({
        role: 'user',
        parts: results.map((r) => ({
          functionResponse: { ...(r.call.id ? { id: r.call.id } : {}), name: r.call.name, response: { result: r.result } },
        })),
      });
    },
  };
}
