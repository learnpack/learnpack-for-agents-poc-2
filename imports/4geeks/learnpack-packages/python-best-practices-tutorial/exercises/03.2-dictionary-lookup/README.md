# Using Dictionaries Instead of If-Else 📚

Hey there! Let's learn about using dictionaries to replace long chains of if-else statements. 

## Why Use Dictionaries? 🤔

Think about a vending machine:
- Bad way: Check each button one by one with if-else
- Good way: Have a lookup table matching buttons to items

## Bad vs Good Example 📊

Bad (If-Else Chain):
```python
def get_day_message(day):
    if day == "monday":
        return "Start of work week"
    elif day == "tuesday":
        return "Taco Tuesday!"
    elif day == "wednesday":
        return "Halfway there"
    elif day == "thursday":
        return "Almost Friday"
    elif day == "friday":
        return "TGIF!"
    else:
        return "Weekend!"
```

Good (Dictionary Lookup):
```python
DAY_MESSAGES = {
    "monday": "Start of work week",
    "tuesday": "Taco Tuesday!",
    "wednesday": "Halfway there",
    "thursday": "Almost Friday",
    "friday": "TGIF!",
}

def get_day_message(day):
    return DAY_MESSAGES.get(day, "Weekend!")
```

Much cleaner, right? 😊

## Your Task 🎯

1. Open `app.py` - you'll find a function that handles user permissions
2. The code uses a long chain of if-else statements to set permissions for different user types
3. Your job is to:
   - Replace the if-else chain with a dictionary
   - Create a permissions lookup table
   - Use dictionary's `.get()` method for default permissions
   - Keep all the same permission logic

## Expected Result 🎯

When you're done:
- The code should use a dictionary for permissions
- All user types should have the same permissions as before
- The code should be shorter and cleaner
- Unknown users should still get default permissions

## Hints 💡

- Create a dictionary at the top level for all permission sets
- Use another dictionary for default permissions
- Think about organizing permissions by user type
- Test all user types to make sure they work
- Make sure unknown users still get restricted access

## Validate your knowledge 🤓

1. Why is using a dictionary lookup better than a long if-else chain?

    - [x] It's more efficient and easier to maintain
    - [ ] Dictionaries use less memory
    - [ ] If-else statements are deprecated
    - [ ] Python requires using dictionaries

2. When should you use a dictionary instead of if-else statements?

    - [ ] Always, if-else should never be used
    - [x] When you have many conditions checking for exact matches
    - [ ] Only when working with strings
    - [ ] When you need to compare numbers

Ready to replace those if-else statements? Let's do it! 💪