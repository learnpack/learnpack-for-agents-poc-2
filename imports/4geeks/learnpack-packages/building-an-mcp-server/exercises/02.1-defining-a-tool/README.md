---
readingTime:
  minutes: 0.46
  words: 114
fkglResult: 9.4
---

# 02.1 Defining a Tool

Your catalog server needs a way for an agent to find products by name, so in this challenge you'll implement the `search_products` tool that powers that lookup.

**Your task:** complete the `search_products` tool in `app.py` so it searches the product catalog by name.

- Match the `query` against each product's `name` using a **case-insensitive substring** match.
- Return every product whose name contains the query, as full product dictionaries (each has an `id`, a `name`, and a `price`).
- Return an **empty list** when nothing matches.

**Expected result:** searching for "phone" returns every product whose name includes "phone" regardless of capitalization, while a query that matches nothing returns `[]`.   

