# This function checks if a user can access a website
# Now with clean early returns! 😊

def check_user_access(user):
    # Check for no user
    if user is None:
        return "No user found."
    
    # Check for missing age
    if user.get('age') is None:
        return "Age not provided."
    
    # Check age restriction
    if user['age'] < 18:
        return "Age restricted."
    
    # Check subscription
    if user.get('subscription') is None:
        return "No subscription found."
    
    # Grant access based on subscription
    if user['subscription'] == 'premium':
        return "Full access granted!"
    
    return "Basic access granted."

# Test cases
users = [
    None,
    {'name': 'Bob'},
    {'name': 'Alice', 'age': 15},
    {'name': 'Charlie', 'age': 20},
    {'name': 'Dave', 'age': 25, 'subscription': 'basic'},
    {'name': 'Eve', 'age': 30, 'subscription': 'premium'}
]

for user in users:
    print(f"User: {user}")
    print(f"Access: {check_user_access(user)}\n")
