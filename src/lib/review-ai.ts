// Suggests 3 different replies to a Google review using Claude (Anthropic API).
// Needs ANTHROPIC_API_KEY in Vercel. ANTHROPIC_MODEL is optional.
import "server-only";

export type Suggestion = { style: string; text: string };

const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";

const RULES = `Rules for every reply (Google review policy and good practice):
- Sound like a real person from the company, warm and specific to what the customer wrote.
- Do NOT include phone numbers, links, email addresses, prices, discounts, or offers.
- Do NOT include the customer's last name, address, or any personal or job details beyond what they wrote themselves. A first name is fine.
- Do NOT stuff keywords (no "best appliance repair in [city]" style lines).
- Do NOT promise anything the company didn't offer, and never argue with the customer.
- Keep each reply under 90 words. Plain text, no hashtags, no emojis unless the review uses them.
- For 1–3 star reviews: thank them, apologize for the experience without admitting legal fault, and invite them to contact the office to make it right (without giving contact details).
- The three replies must be clearly different from each other in wording, not small variations.`;

export function aiConfigured() {
  return !!process.env.ANTHROPIC_API_KEY || process.env.AI_MOCK === "1";
}

export async function suggestReplies(input: {
  company: string; reviewerName: string; rating: number; comment: string; technicianFirstName?: string | null;
}): Promise<Suggestion[]> {
  const positive = input.rating >= 4;
  const styles = positive ? ["Warm & personal", "Short & sweet", "Professional"] : ["Apologetic", "Short & caring", "Professional"];

  if (process.env.AI_MOCK === "1") {
    const n = input.reviewerName.split(" ")[0];
    return positive
      ? [
          { style: styles[0], text: `Thank you so much, ${n}! We're thrilled everything is working again. It was a pleasure helping you, and we appreciate you taking the time to share your experience.` },
          { style: styles[1], text: `Thanks for the great review, ${n}! Glad we could help.` },
          { style: styles[2], text: `Hi ${n}, thank you for choosing ${input.company}. We appreciate your feedback and are glad our technician could resolve the issue promptly.` },
        ]
      : [
          { style: styles[0], text: `${n}, we're truly sorry your visit didn't meet expectations. This isn't the experience we want for anyone. Please reach out to our office so we can look into this and make it right.` },
          { style: styles[1], text: `We're sorry to hear this, ${n}. We'd like to make it right — please contact our office.` },
          { style: styles[2], text: `Hello ${n}, thank you for your feedback. We take every concern seriously and would appreciate the chance to review what happened. Please contact our office at your convenience.` },
        ];
  }

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("AI is not set up yet. Add ANTHROPIC_API_KEY in Vercel.");

  const prompt = `You write replies to Google reviews for ${input.company}, an appliance repair company.
${RULES}

Review (${input.rating} star${input.rating === 1 ? "" : "s"}) from ${input.reviewerName}:
"""${input.comment || "(no text, star rating only)"}"""
${input.technicianFirstName ? `The technician on this job was ${input.technicianFirstName}; you may thank them by first name if the review is positive.` : ""}

Write exactly 3 replies in these styles: ${styles.join(", ")}.
Answer with JSON only, no other text: [{"style":"...","text":"..."},{"style":"...","text":"..."},{"style":"...","text":"..."}]`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 900, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(res.status === 401 ? "The AI key is not valid. Check ANTHROPIC_API_KEY in Vercel." : `AI service error (${res.status}). ${detail.slice(0, 120)}`);
  }
  const json = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = json.content?.filter((c) => c.type === "text").map((c) => c.text).join("") ?? "";
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) throw new Error("The AI answer could not be read. Try again.");
  const parsed = JSON.parse(match[0]) as Suggestion[];
  return parsed
    .filter((s) => s && typeof s.text === "string" && s.text.trim())
    .slice(0, 3)
    .map((s, i) => ({ style: String(s.style || styles[i] || "Reply"), text: s.text.trim() }));
}

/** Simple checks before a reply goes out, so nothing risky slips through */
export function replyWarnings(reply: string, reviewerName: string): string[] {
  const w: string[] = [];
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(reply)) w.push("Contains a phone number. Google may reject replies with contact details.");
  if (/https?:\/\/|www\.|\.com\b/i.test(reply)) w.push("Contains a link or website. Remove it.");
  if (/\S+@\S+\.\S+/.test(reply)) w.push("Contains an email address. Remove it.");
  if (/\$\s?\d/.test(reply)) w.push("Mentions a price. It's safer to leave prices out of public replies.");
  const last = reviewerName.trim().split(/\s+/).slice(1).join(" ");
  if (last.length > 1 && reply.toLowerCase().includes(last.toLowerCase())) w.push("Uses the customer's last name. Use the first name only.");
  if (reply.trim().length < 10) w.push("Reply is very short.");
  return w;
}
