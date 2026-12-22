# Managing Function Parameters 📦

Hey there! Let's learn about keeping our function parameters clean and organized. 

## Why Care About Parameters? 🤔

Think about ordering food:
- Too few details: "I want a pizza" (What size? What toppings?)
- Too many details: "I want a large, thin-crust, half-pepperoni, quarter-mushroom, quarter-olive pizza, extra cheese on the pepperoni side, light cheese on the olive side, cooked well-done but not burnt..."

Just like ordering food, functions work best when they have just the right amount of information!

## What Makes Good Parameters? 📝

1. Keep the number of parameters small (ideally 3 or fewer)
2. Use descriptive parameter names
3. Group related parameters into objects
4. Use default values when it makes sense

## Bad vs Good Examples 📊

Bad (Too many parameters):
```python
def create_user(first_name, last_name, age, email, phone, 
                street, city, state, country, postal_code,
                birth_date, username, password):
    # Too many individual parameters!
    pass
```

Good (Grouped parameters):
```python
def create_user(personal_info, contact_info, address):
    # Parameters are grouped logically
    personal_info = {
        'first_name': first_name,
        'last_name': last_name,
        'birth_date': birth_date,
        'username': username
    }
    # Much cleaner!
    pass
```

## Your Task 🎯

1. Open `app.py` - you'll find a function that creates user accounts
2. The `create_user_account` function has too many parameters! It has:
   - Basic info (first name, last name)
   - Contact info (email, phone)
   - Address info (street, city, state, postal)
   - Preferences (language, notifications, timezone)

3. Your job is to:
   - Group related parameters into dictionaries/objects
   - Reduce the number of parameters
   - Make the function signature cleaner
   - Keep all the same functionality

## Expected Result 🎯

When you're done:
- The function should have fewer parameters (aim for 3-4)
- Parameters should be grouped logically
- All the same data should still be processed
- The code should be easier to call and maintain

## Hints 💡

- Look for parameters that naturally go together
- Create meaningful parameter groups
- Use dictionaries to hold related data
- Think about what makes sense to group
- Test that the function still works with all the data

## Validate your knowledge 🤓

1. What's the main problem with having too many function parameters?

    - [x] It makes the function harder to use and more prone to errors
    - [ ] Python has a limit on the number of parameters
    - [ ] It makes the function run slower
    - [ ] Parameters use too much memory

2. Which of these is the best way to handle multiple related parameters?

    - [ ] Use default values for all of them
    - [x] Group them into a dictionary or object
    - [ ] Make them all optional parameters
    - [ ] Create a separate function for each parameter

Ready to clean up those parameters? Go for it! 🎯