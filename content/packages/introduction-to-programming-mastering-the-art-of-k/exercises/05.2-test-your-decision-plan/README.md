---
readingTime:
  minutes: 1.86
  words: 465
fkglResult: 8.59
---

# 05.2 Test Your Decision Plan

In programming, it's important not only to plan for the usual cases but also to prepare for surprises and unexpected situations. This lesson will help you learn how to adjust your decision plans to handle these **edge cases** effectively.

## Handling Unexpected Situations in Pseudocode

Imagine you planned to take an umbrella only if it's rainy. But what if the weather changes suddenly during the day? Or what if the weather forecast is unavailable? Your plan needs to be flexible enough to handle these surprises.

### Basic Decision Plan

```pseudocode
IF weather is rainy THEN
    take umbrella
ELSE
    leave umbrella at home
END IF
```

This plan works for normal situations but doesn't consider sudden changes or missing information.

### Adjusting for Sudden Weather Changes

```pseudocode
IF weather is rainy THEN
    take umbrella
ELSE IF weather is clear in the morning AND forecast predicts rain later THEN
    take umbrella just in case
ELSE
    leave umbrella at home
END IF
```

Here, we added an **ELSE IF** branch to handle the case where the weather is clear now but rain is expected later.

### Handling Missing Forecast Data

```pseudocode
IF weather is rainy THEN
    take umbrella
ELSE IF forecast is unavailable THEN
    take umbrella to be safe
ELSE
    leave umbrella at home
END IF
```

This plan covers the possibility that the forecast might not be available, so you decide to take the umbrella just in case.

## Why Use ELSE IF Branches?

Using **ELSE IF** allows your program to check multiple conditions in order, making your instructions more complete and robust. It helps you cover normal, unexpected, and unknown cases clearly.

## Your Turn: Write Pseudocode for Sudden Temperature Drops

Imagine you need to decide what to wear based on the temperature. Write pseudocode that handles these situations:

- What to do if the temperature is cold.
- What to do if the temperature drops unexpectedly.
- A default action if the temperature information is missing.

Use **IF**, **ELSE IF**, and **ELSE** branches to cover these cases. Write your pseudocode below:

```question eval="The user should write pseudocode that includes IF, ELSE IF, and ELSE statements. The pseudocode should handle: temperature is cold, temperature drops unexpectedly, and temperature information is missing. Answers should use proper pseudocode syntax with IF/ELSE IF/ELSE structure."
CORRECT: IF temperature is cold THEN\n    wear jacket\nELSE IF temperature drops unexpectedly THEN\n    wear jacket\nELSE IF temperature is missing THEN\n    wear jacket to be safe\nELSE\n    wear regular clothes\nEND IF
CORRECT: IF temperature is less than 15 THEN\n    wear warm jacket\nELSE IF temperature suddenly drops THEN\n    wear jacket\nELSE IF temperature information is unavailable THEN\n    wear jacket just in case\nELSE\n    wear normal clothes\nEND IF
CORRECT: IF temperature is cold THEN\n    put on jacket\nELSE IF temperature drops unexpectedly THEN\n    put on jacket\nELSE IF temperature is missing THEN\n    put on jacket to be safe\nELSE\n    wear regular clothes\nEND IF
INCORRECT: wear jacket
INCORRECT: IF temperature is cold THEN wear jacket
INCORRECT: temperature = cold
```











Keep practicing these patterns to build flexible and real-world-ready decision plans!