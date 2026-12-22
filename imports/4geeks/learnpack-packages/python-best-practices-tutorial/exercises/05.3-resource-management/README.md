# Resource Management with Context Managers 🔄

Hello! Let's learn about properly managing resources using context managers.

## Why Use Context Managers? 🤔

Think of resources like borrowing books from a library:
- You need to check them out properly
- Use them carefully
- Always return them when done
- Handle any problems that occur

## What Makes Good Resource Management? 📝

1. Always clean up resources
2. Handle errors properly
3. Use context managers (with statements)
4. Follow the RAII principle (Resource Acquisition Is Initialization)

## Bad vs Good Examples 📊

Bad (Manual resource management):
```python
file = open("data.txt")
# What if an error occurs here?
file.write("data")
file.close()  # Might never get here!
```

Good (Using context manager):
```python
with open("data.txt") as file:
    file.write("data")
# File is automatically closed, even if an error occurs
```

## Your Task 🎯

1. Open `app.py` - you'll find code managing database connections and files
2. The code has several resource management issues:
   - Resources might not be properly closed
   - Error handling is incomplete
   - Cleanup code might be skipped
   - No use of context managers

3. Your job is to:
   - Implement context managers
   - Ensure proper resource cleanup
   - Handle errors correctly
   - Use 'with' statements

## Expected Result 🎯

When you're done:
- All resources should be properly managed
- Cleanup should happen automatically
- Errors should be handled gracefully
- Code should be more reliable

## Hints 💡

- Use context managers whenever possible
- Implement `__enter__` and `__exit__`
- Clean up resources in the right order
- Test error scenarios
- Consider nested context managers

## Validate your knowledge 🤓

1. Why should you use context managers?

    - [x] They ensure resources are properly cleaned up, even if errors occur
    - [ ] They make the code run faster
    - [ ] They use less memory
    - [ ] Python requires them for all resources

2. Which statement is true about the 'with' statement?

    - [ ] It only works with files
    - [ ] It makes code slower
    - [x] It automatically handles setup and cleanup of resources
    - [ ] It prevents all possible errors

Ready to manage resources properly? Let's clean up that code! 🚀
