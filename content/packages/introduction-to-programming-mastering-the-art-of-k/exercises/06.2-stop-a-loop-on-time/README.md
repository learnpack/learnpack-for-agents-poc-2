---
readingTime:
  minutes: 1.764
  words: 441
fkglResult: 5.33
---

# 06.2 Stop a Loop on Time

Loops are great for repeating actions, but sometimes you need a way to stop the loop when a certain condition changes. This is where a **sentinel variable** comes in handy.

## What is a Sentinel Variable?

A **sentinel variable** acts like a guard or a flag that controls whether a loop should keep running or stop. It usually holds a boolean value (`true` or `false`) that the loop checks each time it runs.

Think of it like a traffic light for your loop:

- When the sentinel is `false`, the loop keeps going.
- When the sentinel changes to `true`, the loop stops.

## Example: Clapping Until You Are Tired

Let's see how this works with an example where you clap your hands repeatedly until you feel tired.

```pseudocode
// Step 1: Initialize the sentinel variable
isTired = false  // Not tired yet

// Step 2: Start the loop controlled by the sentinel
WHILE isTired is false DO
    clap hands
    // Step 3: Check if you feel tired
    IF you feel tired THEN
        isTired = true  // Change sentinel to stop the loop
    END IF
END WHILE
```

- The loop starts because `isTired` is `false`.
- After each clap, it checks if you are tired.
- Once tired, `isTired` becomes `true`, and the loop stops.

## Why Use a Sentinel?

Using a sentinel helps prevent **infinite loops** — loops that never stop because their condition never changes. It gives you control over when the loop should end based on real conditions.

## Quick Quiz: Test Your Understanding

Choose the correct answer for each question below.

1. What does a sentinel variable do in a loop?

   - [ ] It counts how many times the loop runs.
   - [x] It controls when the loop should stop.
   - [ ] It stores the result of the loop.

2. In the clapping example, what value does the sentinel variable `isTired` have when the loop is running?

   - [x] false
   - [ ] true
   - [ ] null

3. What happens if the sentinel variable never changes inside the loop?

   - [ ] The loop stops immediately.
   - [ ] The loop runs only once.
   - [x] The loop runs forever (infinite loop).

4. Which of the following is a good name for a sentinel variable controlling a loop that runs while a user is logged in?

   - [ ] userName
   - [x] isLoggedIn
   - [ ] userAge


Keep practicing by thinking of other situations where you might want a loop to stop based on a condition changing. Understanding sentinels will help you write safer and smarter loops!