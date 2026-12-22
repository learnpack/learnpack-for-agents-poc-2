# This function checks if a user can access a website
# But it has too many nested if-else statements! 😱

def check_user_access(user):
    if user is not None:
        if user.get('age') is not None:
            if user['age'] >= 18:
                if user.get('subscription') is not None:
                    if user['subscription'] == 'premium':
                        return "Full access granted!"
                    else:
                        return "Basic access granted."
                else:
                    return "No subscription found."
            else:
                return "Age restricted."
        else:
            return "Age not provided."
    else:
        return "No user found."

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
