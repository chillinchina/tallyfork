// Optional AI enhancement through Baseten Model APIs (OpenAI-compatible).
// The app works fully without this key: the local planner already creates the
// meal plan and a plain-language chef's note.

const DEFAULT_BASETEN_URL = 'https://inference.baseten.co/v1/chat/completions';
const DEFAULT_BASETEN_MODEL = 'zai-org/GLM-5.3-Flash';

export function isAiConfigured(): boolean {
  return Boolean(process.env.BASETEN_API_KEY?.trim());
}

export function aiModelName(): string | undefined {
  if (!isAiConfigured()) return undefined;
  return process.env.BASETEN_MODEL_ID?.trim() || DEFAULT_BASETEN_MODEL;
}

export function aiChefName(): string {
  const model = aiModelName();
  if (!model) return 'Tallyfork planner';
  const short = model.split('/').pop() || model;
  return `Baseten · ${short}`;
}

export interface ChefNoteResult {
  note: string | null;
  error?: string;
}

/**
 * Ask the configured model for a two-sentence chef's note. The model only
 * writes friendly text about an already-validated plan. It cannot add or
 * remove recipes, prices, deals, or allergens.
 */
export async function generateChefNote(summary: string): Promise<ChefNoteResult> {
  const apiKey = process.env.BASETEN_API_KEY?.trim();
  const model = aiModelName();
  if (!apiKey || !model) return { note: null, error: 'AI enhancement is not configured.' };

  const url = process.env.BASETEN_API_URL?.trim() || DEFAULT_BASETEN_URL;
  const cleaned = summary.replace(/\s+/g, ' ').trim().slice(0, 2500);
  if (!cleaned) return { note: null, error: 'No plan summary was provided.' };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content:
              'You are the Tallyfork meal-plan chef. Write one short, warm, concrete note (at most 2 sentences, under 45 words) about the supplied plan. Mention at most two specific dishes or deals. Never invent prices, discounts, deals, stores, nutrition claims, or medical advice. Never suggest adding an allergen. Some prices are estimates; never claim a price is guaranteed. Return plain text only.',
          },
          {
            role: 'user',
            content: `Plan summary:\n${cleaned}`,
          },
        ],
        max_tokens: 110,
        temperature: 0.5,
      }),
      signal: AbortSignal.timeout(16_000),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      return { note: null, error: `Baseten returned ${response.status}${body ? `: ${body.slice(0, 160)}` : ''}` };
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    const text =
      typeof content === 'string'
        ? content
        : Array.isArray(content)
          ? content.map((part) => part.text ?? '').join('')
          : '';
    const note = text.replace(/\s+/g, ' ').trim().slice(0, 520);
    return note ? { note } : { note: null, error: 'The model returned an empty note.' };
  } catch (error) {
    return { note: null, error: `AI request failed: ${(error as Error).message}` };
  }
}
