import { describe, expect, it } from "vitest";
import { rigobotTurn, tokenCount, TurnLog, turnSummary, usd } from "../web/rigobot-turn.js";

const who = { learner: "ana", tutor: "Rigo" };
const AT = "2026-10-12T10:00:00Z";

describe("a Rigobot turn in Behind the scenes", () => {
  it("reads Rigobot's done event and keeps the conversation's total", () => {
    const first = rigobotTurn({ usage: { inputTokens: 11_000, outputTokens: 900, totalTokens: 11_900 }, costUsd: 0.013, model: "openai/gpt-4.1-mini", toolCalls: 3 }, null, who, AT);
    expect(first).toEqual({ learner: "ana", tutor: "Rigo", toolCalls: 3, tokens: 11_900, costUsd: 0.013, conversationUsd: 0.013, model: "openai/gpt-4.1-mini", at: AT });
    const second = rigobotTurn({ usage: { inputTokens: 100, outputTokens: 20 }, costUsd: 0.027, model: null, toolCalls: 1 }, first.conversationUsd, who, AT);
    expect(second.tokens).toBe(120);
    expect(second.conversationUsd).toBeCloseTo(0.04, 10);
    expect(turnSummary(first)).toBe("Rigobot · one turn · 3 calls · 12k tokens · US$0.013 · conversation: US$0.013");
    expect(turnSummary(second)).toBe("Rigobot · one turn · 1 call · 120 tokens · US$0.027 · conversation: US$0.04");
  });

  it("says so when the provider reported no cost, and keeps the total it had", () => {
    const turn = rigobotTurn({ usage: null, costUsd: null, model: "m", toolCalls: 0 }, 0.02, who, AT);
    expect(turn).toMatchObject({ costUsd: null, conversationUsd: 0.02, tokens: null });
    expect(turnSummary(turn)).toBe("Rigobot · one turn · no calls · cost not reported · conversation: US$0.02");
    expect(turnSummary(rigobotTurn({}, null, who, AT))).toBe("Rigobot · one turn · no calls · cost not reported");
  });

  it("writes amounts and tokens the English way", () => {
    expect(usd(0.0015)).toBe("US$0.0015");
    expect(usd(0.01)).toBe("US$0.01");
    expect(usd(0.25)).toBe("US$0.25");
    expect(usd(1.5)).toBe("US$1.50");
    expect(usd(0)).toBe("US$0.00");
    expect(usd(0.00001)).toBe("less than US$0.0001");
    expect(tokenCount(850)).toBe("850 tokens");
    expect(tokenCount(1_250_000)).toBe("1.3M tokens");
    expect(tokenCount(999_499)).toBe("999k tokens");
    expect(tokenCount(999_500)).toBe("1.0M tokens");
    expect(usd(0.105)).toBe("US$0.11");
    expect(usd(0.0125)).toBe("US$0.013");
  });

  it("keeps each learner's turns for the feed to show again after a navigation, newest first", () => {
    const log = new TurnLog(2);
    const turn = (learner: string, at: string) => rigobotTurn({ toolCalls: 1 }, null, { learner, tutor: "Rigo" }, at);
    log.add(turn("ana", "2026-10-12T10:00:00Z"));
    log.add(turn("valentina", "2026-10-12T10:01:00Z"));
    log.add(turn("ana", "2026-10-12T10:02:00Z"));
    log.add(turn("ana", "2026-10-12T10:03:00Z"));
    expect(log.of("ana").map((t) => t.at)).toEqual(["2026-10-12T10:03:00Z", "2026-10-12T10:02:00Z"]);
    expect(log.of("valentina")).toHaveLength(1);
    expect(log.of("leo")).toEqual([]);
  });
});
