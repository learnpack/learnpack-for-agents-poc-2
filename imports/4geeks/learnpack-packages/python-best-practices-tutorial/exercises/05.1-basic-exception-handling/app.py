# This code processes user data
# But the error handling is terrible! 😱

def divide_numbers(a, b):
    try:
        return a / b
    except:  # Bad: catching all exceptions!
        return 0  # Bad: silently returning a default value

def read_user_data(filename):
    try:
        # Multiple operations in one try block
        file = open(filename)
        data = file.read()
        user_info = data.split(',')
        age = int(user_info[1])
        return {
            "name": user_info[0],
            "age": age,
            "email": user_info[2]
        }
    except:  # Bad: catching all exceptions the same way
        print("Error occurred")
        return None

# Test the functions
print(divide_numbers(10, 0))  # Should handle division by zero properly
print(divide_numbers(10, "2"))  # Should handle type errors

print(read_user_data("user.txt"))  # Should handle file not found
print(read_user_data("empty.txt"))  # Should handle invalid data format
