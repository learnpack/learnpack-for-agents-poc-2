# Now each function has one clear responsibility! 😊

def calculate_total(price, quantity):
    """Calculate the initial total price"""
    return price * quantity

def apply_discount(total):
    """Apply discount if total is over $100"""
    if total > 100:
        return total * 0.9
    return total

def format_order_details(product_name, price, quantity, total):
    """Format the order details for display"""
    return f"""
    Order Summary:
    Product: {product_name}
    Quantity: {quantity}
    Price: ${price}
    Total: ${total}
    """

def save_to_database(order_details):
    """Save order to database (simulated)"""
    print(f"Saving order to database...")

def send_email(customer_email, order_details):
    """Send confirmation email (simulated)"""
    print(f"Sending email to {customer_email}")
    print(order_details)

def process_order(product_name, price, quantity, customer_email):
    """Orchestrate the order processing steps"""
    # Calculate total
    total = calculate_total(price, quantity)
    
    # Apply discount
    total = apply_discount(total)
    
    # Format details
    order_details = format_order_details(product_name, price, quantity, total)
    
    # Save and notify
    save_to_database(order_details)
    send_email(customer_email, order_details)
    
    return total

# Test the function
process_order("Python Book", 59.99, 2, "student@example.com")
