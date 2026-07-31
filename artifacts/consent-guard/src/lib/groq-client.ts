import type { FlaggedClause } from './types';

const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY as string;
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

const SYSTEM_PROMPT = `You are a privacy policy analyst. Identify risky clauses in the given policy text.
Return ONLY a valid JSON array — no markdown, no code blocks, no explanation — in this exact format:
[{"category":"Data Sharing/Selling","riskLevel":"High","explanation":"plain English explanation for a non-lawyer","snippet":"exact triggering text from the policy"}]
Categories to check: "Data Sharing/Selling", "Auto-Renewal", "Arbitration/No-Lawsuit", "Liability Waivers", "Cancellation Policy".
Risk levels: "High" (user clearly harmed), "Medium" (significant risk), "Low" (minor concern).
Return [] if nothing risky is found. Never return anything except the JSON array.`;

async function callGroq(text: string, strict = false): Promise<FlaggedClause[]> {
  const truncated = text.slice(0, 8000);
  const systemContent = strict
    ? 'Return ONLY a valid JSON array. No text before or after. Respond with [] if unsure.'
    : SYSTEM_PROMPT;

  const response = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: systemContent },
        { role: 'user', content: `Analyze this policy:\n\n${truncated}` },
      ],
      temperature: strict ? 0 : 0.1,
      max_tokens: 2000,
    }),
  });

  if (!response.ok) {
    throw new Error(`Groq API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content?.trim() ?? '';

  try {
    const parsed = JSON.parse(content);
    return Array.isArray(parsed) ? (parsed as FlaggedClause[]) : [];
  } catch {
    // Try to extract a JSON array substring
    const match = content.match(/\[[\s\S]*\]/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        return Array.isArray(parsed) ? (parsed as FlaggedClause[]) : [];
      } catch {
        /* fall through */
      }
    }
    return null as unknown as FlaggedClause[]; // signal retry
  }
}

export async function analyzePolicy(text: string): Promise<FlaggedClause[]> {
  if (!text || text.trim().length < 50) return [];

  try {
    const result = await callGroq(text, false);
    if (result !== null) return result;
    // Retry with stricter prompt
    const retry = await callGroq(text, true);
    return retry ?? [];
  } catch (err) {
    console.error('[ConsentGuard] Groq analysis failed:', err);
    return [];
  }
}
