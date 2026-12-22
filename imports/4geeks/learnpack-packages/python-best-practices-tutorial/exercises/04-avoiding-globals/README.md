# Avoiding Global Variables 🌍

Welcome to the global variables section! Let's learn why global variables can be tricky and how to avoid them. 🎯

## Why Avoid Global Variables? 🤔

Think of global variables like public announcements in a school:
- Everyone can hear them (access them)
- Anyone can change them
- It's hard to know who changed them
- They can cause confusion!

## What You'll Learn 📚

In this section, you'll learn:
1. Why global variables can cause problems
2. How to use function parameters instead
3. How to manage shared state properly
4. Better alternatives to global variables

## Key Rules 📜

1. Keep variables close to where they're used
2. Pass data as parameters to functions
3. Use classes to manage shared state
4. Make data flow clear and traceable

## Examples of Problems with Globals 🚫

```python
score = 0  # Global variable

def update_score():
    global score  # This makes code harder to test and understand
    score += 10

def print_score():
    print(f"Score: {score}")  # This function depends on a global state
```

## Better Approach ✅

```python
class GameState:
    def __init__(self):
        self.score = 0

    def update_score(self):
        self.score += 10

    def print_score(self):
        print(f"Score: {self.score}")
```

## Quick Quiz 🤓

1. What's the biggest problem with using global variables?

    - [x] They make code hard to test and maintain because any part of the program can change them
    - [ ] They use more memory than local variables
    - [ ] They make the program run slower
    - [ ] Python discourages their use in the style guide

2. Which is a better way to share data between functions?

    - [ ] Using more global variables
    - [x] Passing data as parameters or using class attributes
    - [ ] Using environment variables
    - [ ] Storing everything in files

Ready to learn more? Let's start with the first exercise! 💪