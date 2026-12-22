# Dependency Injection - A Better Way! 💉

Hey there! Let's learn about dependency injection - a fancy term for a simple idea that helps us avoid global variables.

## What is Dependency Injection? 🤔

Think of it like making a sandwich:
- Bad way: Grab ingredients from all over the kitchen (global variables)
- Good way: Have all ingredients ready on your counter before you start (dependency injection)

## Why Use Dependency Injection? 📦

1. Makes testing easier
2. Makes code more flexible
3. Makes dependencies clear
4. Avoids global state

## Example 🎯

Bad (Using Globals):
```python
DATABASE_URL = "sqlite:///app.db"

def save_user(user):
    # Uses global DATABASE_URL
    db = connect_to_database(DATABASE_URL)
    db.save(user)
```

Good (Using Dependency Injection):
```python
class Database:
    def __init__(self, url):
        self.url = url

    def save(self, data):
        # Save implementation here
        pass

def save_user(user, database):
    # Database is passed in as a parameter
    database.save(user)

# Usage
db = Database("sqlite:///app.db")
save_user(user_data, db)
```

## Your Task 🎯

1. Open `app.py` - you'll find a logging system that uses global variables
2. The code uses global variables for:
   - Log level settings
   - File paths
   - Configuration options
   - Size limits

3. Your job is to:
   - Create a LogConfig class for settings
   - Create a Logger class that uses the config
   - Remove all global variables
   - Pass dependencies explicitly
   - Keep all the same logging functionality

## Expected Result 🎯

When you're done:
- No more global variables
- Configuration should be passed to Logger
- All settings should be in LogConfig
- The logging system should still work the same way
- Code should be more testable and flexible

## Hints 💡

- Think about what settings belong together
- Consider what each class should be responsible for
- Use meaningful parameter names
- Test different logging scenarios
- Make sure error handling still works

## Validate your knowledge 🤓

1. What is the main benefit of dependency injection?

    - [x] It makes code more testable by allowing dependencies to be easily replaced
    - [ ] It makes the code run faster
    - [ ] It reduces memory usage
    - [ ] It's required by Python's style guide

2. When using dependency injection, where should configuration values be stored?

    - [ ] In global variables
    - [ ] Directly in the functions that use them
    - [x] In configuration objects passed to classes that need them
    - [ ] In environment variables only

Ready to inject some dependencies? Let's clean up that code! 🚀