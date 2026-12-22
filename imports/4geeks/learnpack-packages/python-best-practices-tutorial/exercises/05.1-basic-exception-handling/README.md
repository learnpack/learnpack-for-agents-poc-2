# Basic Exception Handling 🛡️

Hey there! Let's learn about proper exception handling in Python.

## Why Proper Exception Handling? 🤔

Think about crossing a street:
- Look both ways (check for potential problems)
- Use crosswalks (handle problems safely)
- Don't just run across (avoid bare try-except)

## What Makes Good Exception Handling? 📝

1. Catch specific exceptions (not just bare `except:`)
2. Handle errors gracefully
3. Provide meaningful error messages
4. Clean up resources properly

## Bad vs Good Examples 📊

Bad (Catching all exceptions):
```python
try:
    do_something()
except:  # Never do this!
    pass
```

Good (Specific exception handling):
```python
try:
    value = int(user_input)
except ValueError as e:
    print(f"Please enter a valid number: {e}")
except TypeError as e:
    print(f"Invalid input type: {e}")
```

## Your Task 🎯

1. Open `app.py` - you'll find code with poor exception handling
2. The code has several issues:
   - Uses bare `except` clauses
   - Silently swallows errors
   - Doesn't provide useful error messages
   - Mixes multiple operations in one try block

3. Your job is to:
   - Catch specific exceptions
   - Add meaningful error messages
   - Split operations into separate try blocks
   - Handle each error case appropriately

## Expected Result 🎯

When you're done:
- Each error should be caught specifically
- Users should see helpful error messages
- Resources should be properly managed
- The code should be more reliable

## Hints 💡

- Think about what can go wrong
- Use appropriate exception types
- Add context to error messages
- Keep try blocks focused
- Test error scenarios

## Validate your knowledge 🤓

1. Why should you avoid using bare except clauses?

    - [x] They can hide serious errors and make debugging difficult
    - [ ] They make the code run slower
    - [ ] They use more memory
    - [ ] Python recommends against them in PEP 8

2. What's the best practice for handling multiple possible exceptions?

    - [ ] Catch all exceptions with one except clause
    - [x] Use multiple except clauses for different exception types
    - [ ] Ignore the exceptions completely
    - [ ] Add a finally clause

Ready to handle those exceptions properly? Let's go! 💪
