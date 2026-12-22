# Now with proper resource management using context managers! 😊

class DatabaseConnection:
    def __init__(self, db_name):
        self.db_name = db_name
        self.connected = False
    
    def connect(self):
        print(f"Connecting to database {self.db_name}")
        self.connected = True
    
    def disconnect(self):
        print(f"Disconnecting from database {self.db_name}")
        self.connected = False
    
    def __enter__(self):
        """Make this class work with context managers"""
        self.connect()
        return self
    
    def __exit__(self, exc_type, exc_val, exc_tb):
        """Ensure proper cleanup with context managers"""
        self.disconnect()
        return False  # Don't suppress exceptions

def save_user_data(user_data):
    # Good: Using context managers for both resources
    with DatabaseConnection("users.db") as db, \
         open("user_log.txt", "a") as file:
        print(f"Saving user: {user_data}")
        file.write(f"Saved user: {user_data}\n")

class UserProcessor:
    def __init__(self, db_name):
        self.db_name = db_name
    
    def __enter__(self):
        self.db = DatabaseConnection(self.db_name)
        self.db.connect()
        return self
    
    def __exit__(self, exc_type, exc_val, exc_tb):
        self.db.disconnect()
        return False  # Don't suppress exceptions
    
    def process_users(self, user_list):
        for user in user_list:
            print(f"Processing user: {user}")
            if user['age'] < 0:
                raise ValueError(f"Invalid age for user: {user['name']}")

def process_users(user_list):
    # Good: Using a context manager for database connection
    with UserProcessor("users.db") as processor:
        processor.process_users(user_list)

# Test the functions with proper resource management
users = [
    {"name": "Alice", "age": 30},
    {"name": "Bob", "age": -5},
    {"name": "Charlie", "age": 25}
]

print("Testing save_user_data:")
try:
    save_user_data(users[0])
except Exception as e:
    print(f"Error saving user data: {e}")

print("\nTesting process_users:")
try:
    process_users(users)
except ValueError as e:
    print(f"Error processing users: {e}")
