# Early Returns - Exit Early, Exit Clearly! 🚪

Hi! Let's learn about early returns - a simple way to make your code cleaner.

## What are Early Returns? 🤔

Early returns mean we check for special cases first and return immediately, instead of nesting everything in if-else blocks.

Think of it like checking tickets at a movie theater:
- If someone has no ticket -> return immediately
- If the ticket is expired -> return immediately
- If everything is OK -> let them in

## Bad vs Good Example 📊

Bad (nested if-else):
```python
def check_ticket(ticket):
    if ticket is not None:
        if not ticket.is_expired():
            if ticket.is_valid():
                return "Welcome to the movie!"
            else:
                return "Invalid ticket!"
        else:
            return "Ticket expired!"
    else:
        return "No ticket!"
```

Good (early returns):
```python
def check_ticket(ticket):
    if ticket is None:
        return "No ticket!"
    if ticket.is_expired():
        return "Ticket expired!"
    if not ticket.is_valid():
        return "Invalid ticket!"
    return "Welcome to the movie!"
```

Much cleaner, right? 😊

## Your Task 🎯

1. Open `app.py` - you'll find a function that checks user access
2. The code has too many nested if-else statements
3. Your job is to:
   - Use early returns to simplify the code
   - Check for invalid cases first
   - Remove unnecessary nesting
   - Keep the same logic and outputs

## Expected Result 🎯

When you're done:
- The code should be less indented
- All checks should happen in a clear order
- All user scenarios should work the same way
- The code should be easier to read and maintain

## Hints 💡

- Look for the most basic checks to do first
- Return early for invalid cases
- Keep the successful case for last
- Test all scenarios to ensure they work

## Validate your knowledge 🤓

1. What's the main advantage of using early returns?

    - [x] It reduces code nesting and makes the logic easier to follow
    - [ ] It makes the code run faster
    - [ ] It uses less memory
    - [ ] It's required by Python's style guide

2. When should you use early returns?

    - [ ] Only when dealing with errors
    - [ ] Only at the start of a function
    - [x] When you can validate conditions independently and exit early
    - [ ] When you want to return multiple values

Ready to clean up those nested if-else statements? Let's go! 🚀