# Being Consistent with Names 🎯

Hello! Now let's talk about being consistent with our variable names. 

## Why be consistent? 🤔

Imagine reading a book where the main character is called "John" in one chapter, "Johnny" in another, and "J" in another. Confusing, right? The same goes for variable names!

## Rules for Consistency 📏

1. If you name something `user_age`, don't use `userAge` or `age_of_user` elsewhere
2. Stick to one style (snake_case in Python)
3. Use the same pattern for similar things

## Examples 📝

Inconsistent naming (Bad):
```python
userName = "Alice"
user_age = 25
UserEmail = "alice@email.com"
```

Consistent naming (Good):
```python
user_name = "Alice"
user_age = 25
user_email = "alice@email.com"
```

## Your Task 📝

1. Open `app.py` - you'll find a shopping cart program
2. The naming is all over the place! Look for:
   - Mixed cases (`itemList` vs `total_price`)
   - Inconsistent function names (`AddItem` vs `get_CartTotal`)
   - Inconsistent variable naming patterns

3. Your job is to:
   - Fix all variable names to use snake_case
   - Make function names consistent
   - Use the same pattern for similar items
   - Don't change how the program works!

## Expected Result 🎯

When you're done:
- All names should follow Python's snake_case style
- Similar items should use similar naming patterns
- The shopping cart should still work the same way

## Hints 💡

- Look for capitalized words in variable names
- Check function names for consistency
- Make sure related items use similar patterns
- Test the cart to make sure it still works

## Validate your knowledge 🤓

1. What's wrong with mixing naming conventions in the same codebase?

    - [x] It makes the code harder to read and maintain
    - [ ] It causes the program to run slower
    - [ ] Python will raise an error
    - [ ] Nothing, it's just a matter of preference

2. In Python, which naming convention should you use for function names?

    - [ ] camelCase
    - [x] snake_case
    - [ ] PascalCase
    - [ ] SCREAMING_SNAKE_CASE

Ready to make the code more consistent? Go for it! 💪