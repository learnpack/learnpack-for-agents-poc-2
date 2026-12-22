ACCOUNTS = {'123': 1000, '456': 2000, '789': 3000}
ALLOWED_ROLES = {'admin', 'user'}

def get_balance(role, account_id):
    if role not in ALLOWED_ROLES:
        return {'error': 'permission denied'}
    if account_id not in ACCOUNTS:
        return {'error': 'unknown account'}
    return ACCOUNTS[account_id]
