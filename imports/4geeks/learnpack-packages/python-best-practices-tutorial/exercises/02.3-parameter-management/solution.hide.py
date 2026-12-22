# Now with well-organized parameters! 😊

def create_user_account(user_info, contact_info, address_info, preferences):
    """
    Create a new user account with grouped parameters
    
    Parameters:
    - user_info: dict with basic user data (name, birth_date)
    - contact_info: dict with contact methods
    - address_info: dict with address details
    - preferences: dict with user preferences
    """
    # Create user profile
    profile = {
        'name': f"{user_info['first_name']} {user_info['last_name']}",
        'contact': contact_info,
        'address': address_info,
        'preferences': preferences,
        'birth_date': user_info['birth_date']
    }
    
    # Print the created profile
    print("Created new user profile:")
    for key, value in profile.items():
        print(f"{key}: {value}")
    
    return profile

# Test the function with grouped parameters
user = create_user_account(
    user_info={
        'first_name': "John",
        'last_name': "Doe",
        'birth_date': "1990-01-01"
    },
    contact_info={
        'email': "john.doe@email.com",
        'phone': "123-456-7890"
    },
    address_info={
        'street': "123 Main St",
        'city': "Anytown",
        'state': "State",
        'postal_code': "12345"
    },
    preferences={
        'language': "English",
        'notifications': ["email", "sms"],
        'timezone': "UTC-5"
    }
)
