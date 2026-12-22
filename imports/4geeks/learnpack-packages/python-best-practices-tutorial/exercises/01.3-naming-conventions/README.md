# Python Naming Conventions 🐍

Hi! Let's learn about Python's special naming rules that all Python developers follow.

## Python's Naming Styles 📝

1. snake_case for variables and functions:
   ```python
   user_name = "Alice"
   def calculate_total():
   ```

2. UPPERCASE for constants:
   ```python
   MAX_SCORE = 1000
   DEFAULT_LEVEL = 1
   ```

3. PascalCase for classes:
   ```python
   class GamePlayer:
   class ScoreBoard:
   ```

## Your Task 📝

1. Open `app.py` - you'll find a game progress tracking program
2. The code ignores Python's naming conventions! Look for:
   - Variables using camelCase instead of snake_case
   - Constants that aren't in UPPERCASE
   - Class names that don't use PascalCase
   - Function names with mixed styles

3. Your job is to:
   - Fix all variable names to use snake_case
   - Make constants UPPERCASE
   - Use PascalCase for the class name
   - Make function names consistent with snake_case
   - Don't change how the program works!

## Expected Result 🎯

When you're done:
- All variables should use snake_case
- Constants should be in UPPERCASE
- Class name should use PascalCase
- All functions should use snake_case
- The game should still work the same way

## Common Issues to Fix 🔍

In the code, look for:
- `maxScore` → `MAX_SCORE`
- `gamePlayer` → `GamePlayer`
- `UpdateScore` → `update_score`
- `currentScore` → `current_score`

## Hints 💡

- Constants are values that don't change
- Class names should start with a capital letter
- Everything else should use snake_case
- Test the game to make sure it still works

## Validate your knowledge 🤓

1. Which of these follows correct Python naming conventions?

    - [ ] class userAccount:
    - [ ] MAX_USERS = 100
    - [ ] def calculateTotal():
    - [x] def calculate_total():

2. Why do we use UPPERCASE for constants in Python?

    - [x] To make it clear that these values should not change
    - [ ] Because it makes the code run faster
    - [ ] It's required by the Python interpreter
    - [ ] To make the code look more important

Ready to follow Python's naming rules? Let's make it look professional! 🚀