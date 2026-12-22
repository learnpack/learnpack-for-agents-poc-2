---
readingTime:
  minutes: 0.55
  words: 138
fkglResult: 9.41
---

# 03.1 Adding Guardrails to a Tool

The `get_balance` tool returns sensitive account data, so it must refuse any request that isn't both authorized and valid before revealing a balance. In this challenge you'll add those guardrails.

**Your task:** add guardrails to the `get_balance` tool in `app.py` so it only returns a balance for an authorized caller asking about a real account.

- Validate the caller's role against the allowed set (`ALLOWED_ROLES`) and reject anything else with a safe error.
- Validate that the requested `account_id` exists in `ACCOUNTS` and reject unknown accounts with a safe error.
- Only when both checks pass, return that account's balance.

**Expected result:** an unauthorized role and an unknown account each return a safe error dictionary, while an authorized caller asking about a real account receives that account's balance.

