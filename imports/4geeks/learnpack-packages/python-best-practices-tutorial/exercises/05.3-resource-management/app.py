# This code manages database connections and files
# But it doesn't handle resources properly! 😱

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

def save_user_data(user_data):
    # Bad: Resources might not be properly closed
    db = DatabaseConnection("users.db")
    db.connect()
    
    file = open("user_log.txt", "a")
    
    try:
        print(f"Saving user: {user_data}")
        file.write(f"Saved user: {user_data}\n")
    except Exception as e:
        print(f"Error: {e}")
    
    # Bad: These might not execute if there's an error
    file.close()
    db.disconnect()

def process_users(user_list):
    # Bad: No proper resource management
    db = DatabaseConnection("users.db")
    db.connect()
    
    try:
        for user in user_list:
            print(f"Processing user: {user}")
            if user['age'] < 0:
                raise ValueError("Invalid age")
    finally:
        # This is better, but still not the best way
        db.disconnect()

# Test the functions
users = [
    {"name": "Alice", "age": 30},
    {"name": "Bob", "age": -5},
    {"name": "Charlie", "age": 25}
]

save_user_data(users[0])
process_users(users)
