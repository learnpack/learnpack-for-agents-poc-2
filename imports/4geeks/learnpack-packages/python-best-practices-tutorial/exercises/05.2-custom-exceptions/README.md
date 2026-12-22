# Creating Custom Exceptions 🎨

Hi! Let's learn about creating our own exception classes for better error handling.

## Why Custom Exceptions? 🤔

Think of exceptions like error messages:
- Built-in exceptions are like generic error messages
- Custom exceptions are like specific, detailed messages
- They help you handle specific error cases better

## What Makes Good Custom Exceptions? 📝

1. Clear, descriptive names
2. Specific to your application's needs
3. Properly organized hierarchy
4. Meaningful error messages

## Bad vs Good Examples 📊

Bad (Using generic exceptions):
```python
if not is_valid:
    raise Exception("Something went wrong")  # Too generic!
```

Good (Using custom exceptions):
```python
class UserValidationError(ValueError):
    """Raised when user data is invalid"""
    pass

if not is_valid:
    raise UserValidationError("Username must be at least 3 characters")
```

## Your Task 🎯

1. Open `app.py` - you'll find code that validates user input
2. The code uses generic exceptions for specific error cases:
   - Username validation
   - Age validation
   - Input format validation

3. Your job is to:
   - Create custom exception classes
   - Use meaningful exception names
   - Add proper documentation
   - Improve error messages

## Expected Result 🎯

When you're done:
- Each error should have its own exception class
- Error messages should be specific and helpful
- Exception hierarchy should make sense
- Code should be easier to maintain

## Hints 💡

- Group related exceptions
- Use descriptive names
- Inherit from appropriate base classes
- Add docstrings to exception classes
- Test different error scenarios

## Validate your knowledge 🤓

1. When should you create a custom exception class?

    - [ ] Never, built-in exceptions are enough
    - [x] When you need to handle specific application errors
    - [ ] Only for debugging
    - [ ] When you want faster code

2. Which is the best base class for most custom exceptions?

    - [ ] BaseException
    - [x] Exception or its subclasses (ValueError, TypeError, etc.)
    - [ ] object
    - [ ] Any class will work

Ready to create some custom exceptions? Let's make it happen! 💪
