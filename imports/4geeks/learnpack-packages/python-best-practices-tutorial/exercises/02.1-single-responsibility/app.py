# This function does too many things! 😱

def process_order(product_name, price, quantity, customer_email):
    # Calculate total
    total = price * quantity
    
    # Apply discount
    if total > 100:
        total = total * 0.9
    
    # Format order details
    order_details = f"""
    Order Summary:
    Product: {product_name}
    Quantity: {quantity}
    Price: ${price}
    Total: ${total}
    """
    
    # Save to database (simulated)
    print(f"Saving order to database...")
    
    # Send email (simulated)
    print(f"Sending email to {customer_email}")
    print(order_details)
    
    return total

# Test the function
process_order("Python Book", 59.99, 2, "student@example.com")
