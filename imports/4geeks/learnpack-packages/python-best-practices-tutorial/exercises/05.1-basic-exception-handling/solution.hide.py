# Now with proper exception handling! 😊

def divide_numbers(a, b):
    try:
        return a / b
    except ZeroDivisionError:
        print("Error: Division by zero!")
        return None
    except TypeError as e:
        print(f"Error: Invalid number format - {e}")
        return None

def read_user_data(filename):
    try:
        with open(filename) as file:  # Using context manager
            data = file.read()
    except FileNotFoundError:
        print(f"Error: File '{filename}' not found")
        return None
    
    try:
        user_info = data.split(',')
        if len(user_info) != 3:
            raise ValueError("Invalid data format: expected name,age,email")
        
        return {
            "name": user_info[0],
            "age": int(user_info[1]),  # Convert age to integer
            "email": user_info[2].strip()
        }
    except ValueError as e:
        print(f"Error processing user data: {e}")
        return None
    except IndexError:
        print("Error: Invalid data format in file")
        return None

# Test the functions
print("Testing division:")
print(divide_numbers(10, 0))  # Handles division by zero
print(divide_numbers(10, "2"))  # Handles type error

print("\nTesting file reading:")
print(read_user_data("user.txt"))  # Handles file not found
print(read_user_data("empty.txt"))  # Handles invalid data format
