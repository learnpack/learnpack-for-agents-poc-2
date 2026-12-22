# This code handles different user types
# But it uses too many if-else statements! 😱

def get_user_permissions(user_type):
    if user_type == "admin":
        return {
            "can_view": True,
            "can_edit": True,
            "can_delete": True,
            "can_manage_users": True
        }
    elif user_type == "editor":
        return {
            "can_view": True,
            "can_edit": True,
            "can_delete": False,
            "can_manage_users": False
        }
    elif user_type == "viewer":
        return {
            "can_view": True,
            "can_edit": False,
            "can_delete": False,
            "can_manage_users": False
        }
    elif user_type == "moderator":
        return {
            "can_view": True,
            "can_edit": True,
            "can_delete": True,
            "can_manage_users": False
        }
    else:
        return {
            "can_view": False,
            "can_edit": False,
            "can_delete": False,
            "can_manage_users": False
        }

# Test different user types
user_types = ["admin", "editor", "viewer", "moderator", "unknown"]

for user_type in user_types:
    permissions = get_user_permissions(user_type)
    print(f"\nPermissions for {user_type}:")
    for action, allowed in permissions.items():
        print(f"{action}: {allowed}")
