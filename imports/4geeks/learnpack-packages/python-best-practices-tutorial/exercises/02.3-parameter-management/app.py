# This function creates a new user account
# But it has way too many parameters! 😱

def create_user_account(first_name, last_name, email, phone,
                       street_address, city, state, postal_code,
                       birth_date, preferred_language, 
                       notification_preferences, timezone):
    # Create user profile
    profile = {
        'name': f"{first_name} {last_name}",
        'contact': {
            'email': email,
            'phone': phone
        },
        'address': {
            'street': street_address,
            'city': city,
            'state': state,
            'postal_code': postal_code
        },
        'preferences': {
            'language': preferred_language,
            'notifications': notification_preferences,
            'timezone': timezone
        },
        'birth_date': birth_date
    }
    
    # Print the created profile
    print("Created new user profile:")
    for key, value in profile.items():
        print(f"{key}: {value}")
    
    return profile

# Test the function with many individual parameters
user = create_user_account(
    "John", "Doe", 
    "john.doe@email.com", "123-456-7890",
    "123 Main St", "Anytown", "State", "12345",
    "1990-01-01", "English",
    ["email", "sms"], "UTC-5"
)
