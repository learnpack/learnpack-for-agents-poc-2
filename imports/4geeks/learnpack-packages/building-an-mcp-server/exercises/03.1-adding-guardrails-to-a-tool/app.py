ACCOUNTS = {'123': 1000, '456': 2000, '789': 3000}
ALLOWED_ROLES = {'admin', 'user'}

def get_balance(role, account_id):
    # TODO: reject callers whose role is not in ALLOWED_ROLES with a safe error dict
    # TODO: reject account_id values not present in ACCOUNTS with a safe error dict
    # TODO: only when both checks pass, return that account's balance
    return ACCOUNTS[account_id]
