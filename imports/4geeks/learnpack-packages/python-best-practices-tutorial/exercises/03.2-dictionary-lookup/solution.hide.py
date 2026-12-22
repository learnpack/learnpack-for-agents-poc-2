# This code handles different user types
# Now using a clean dictionary lookup! 😊

# Define permissions for each user type
USER_PERMISSIONS = {
    "admin": {
        "can_view": True,
        "can_edit": True,
        "can_delete": True,
        "can_manage_users": True
    },
    "editor": {
        "can_view": True,
        "can_edit": True,
        "can_delete": False,
        "can_manage_users": False
    },
    "viewer": {
        "can_view": True,
        "can_edit": False,
        "can_delete": False,
        "can_manage_users": False
    },
    "moderator": {
        "can_view": True,
        "can_edit": True,
        "can_delete": True,
        "can_manage_users": False
    }
}

# Default permissions for unknown user types
DEFAULT_PERMISSIONS = {
    "can_view": False,
    "can_edit": False,
    "can_delete": False,
    "can_manage_users": False
}

def get_user_permissions(user_type):
    """Get permissions for a user type using dictionary lookup"""
    return USER_PERMISSIONS.get(user_type, DEFAULT_PERMISSIONS)

# Test different user types
user_types = ["admin", "editor", "viewer", "moderator", "unknown"]

for user_type in user_types:
    permissions = get_user_permissions(user_type)
    print(f"\nPermissions for {user_type}:")
    for action, allowed in permissions.items():
        print(f"{action}: {allowed}")
