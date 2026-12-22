# Spotting Global Variables 🔍

Hey there! Let's learn how to spot global variables and understand why they can cause problems.

## What are Global Variables? 🌍

Global variables are like notes on a shared bulletin board:
- Anyone can read them
- Anyone can change them
- It's hard to keep track of who did what

## Why are They Problematic? 🤔

1. They make code hard to test
2. They can change unexpectedly
3. They create hidden dependencies
4. They make code harder to understand

## Example of a Problem 📝

Imagine you have a game with a global score:
```python
score = 0

def player_1_scores():
    global score
    score += 10

def player_2_scores():
    global score
    score += 5

# What happens if both players score at the same time? 😱
# Which score gets counted first?
```

## Your Task 🎯

Look at app.py - it's a simple game that uses global variables.
Can you spot all the problems this might cause?

Remember: Good code should be:
- Easy to test
- Easy to understand
- Predictable
- Self-contained

## Validate your knowledge 🤓

1. Why are global variables considered harmful?

    - [x] They create unpredictable behavior and make code harder to test
    - [ ] They use more memory than local variables
    - [ ] Global variables run slower than local variables
    - [ ] Python doesn't support global variables officially

2. Which of these is a sign that code is using globals poorly?

    - [ ] The code has too many functions
    - [ ] The code uses too many variables
    - [x] Multiple functions modify the same variable without clear ownership
    - [ ] The code uses the 'global' keyword once

Ready to spot those problematic globals? Go for it! 🔍