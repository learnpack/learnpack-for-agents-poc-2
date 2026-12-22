# One Function, One Job 🎯

Hey! Let's talk about giving each function one clear job to do.

## What is Single Responsibility? 🤔

Think of a function like a tool:
- A hammer is for hammering
- A screwdriver is for screwing
- A saw is for sawing

Each tool does ONE thing well. Functions should be the same way!

## Good vs Bad Examples 📊

Bad (Too Many Jobs):
```python
def process_user(name, age, email):
    # Validates data
    if not name or not email:
        return False

    # Formats data
    user_info = f"Name: {name}, Age: {age}"

    # Saves to database
    save_to_db(user_info)

    # Sends email
    send_welcome_email(email)
```

Good (Single Responsibility):
```python
def validate_user_data(name, email):
    return bool(name and email)

def format_user_info(name, age):
    return f"Name: {name}, Age: {age}"

def process_user(name, age, email):
    if not validate_user_data(name, email):
        return False
    user_info = format_user_info(name, age)
    save_to_db(user_info)
    send_welcome_email(email)
```

## Your Task 🎯

1. Open `app.py` - you'll find a function that processes orders
2. The `process_order` function is doing too many things! It:
   - Calculates totals
   - Applies discounts
   - Formats order details
   - Saves to database
   - Sends emails

3. Your job is to:
   - Break down the big function into smaller ones
   - Each small function should do ONE thing
   - Give each function a clear, descriptive name
   - Don't change what the program does, just organize it better!

## Expected Result 🎯

When you're done:
- Each function should have one clear purpose
- Function names should describe what they do
- The program should still work the same way
- The code should be easier to understand and maintain

## Hints 💡

- Look for different operations in the main function
- Each operation should become its own function
- Think about what each piece of code is responsible for
- Test that the program still works after your changes

## Validate your knowledge 🤓

1. Why should a function have only one responsibility?

    - [x] It makes the code easier to test, understand, and maintain
    - [ ] It makes the code run faster
    - [ ] Python requires functions to do only one thing
    - [ ] To use less memory

2. Which of these functions violates the Single Responsibility Principle?

    - [ ] `calculate_total_price(items)`
    - [ ] `send_email(address, message)`
    - [x] `process_order(items, email, save_to_db=True, send_confirmation=True)`
    - [ ] `format_user_name(first_name, last_name)`

Ready to make your functions more focused? Let's do it! 💪