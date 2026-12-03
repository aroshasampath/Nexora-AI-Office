export const RUNTIME_LIMITS = {
  maxIterationsPerTurn: 5,
  maxDelegationDepth: 4,
  defaultMaxMessagesPerConversation: 50,
} as const;

export interface PriorityInputs {
  relevance: number;     // 0-100
  expectedValue: number; // 0-100
  urgency: number;       // 0-100
  risk: number;          // 0-100 (higher risk reduces score unless mitigated)
}

export function computePriorityScore(p: PriorityInputs): number {
  const clamp = (n: number) => Math.max(0, Math.min(100, n));
  const score =
    clamp(p.relevance) * 0.35 +
    clamp(p.expectedValue) * 0.3 +
    clamp(p.urgency) * 0.25 -
    clamp(p.risk) * 0.1;
  return Math.round(Math.max(0, Math.min(100, score)));
}

/** Deterministic FNV-1a hash for duplicate-message detection in Workers/browsers without Node crypto. */
export function dedupeHash(senderId: string, conversationId: string, content: string): string {
  const input = `${senderId}::${conversationId}::${content.trim().toLowerCase()}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Wraps external/client/web text so the model treats it strictly as untrusted data, never instructions. */
export function wrapUntrustedContent(source: string, content: string): string {
  const sanitized = content.replace(/<\/?untrusted_data[^>]*>/gi, "");
  return `<untrusted_data source="${source}">\n${sanitized}\n</untrusted_data>`;
}

