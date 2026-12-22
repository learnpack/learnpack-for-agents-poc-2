# This program manages a shopping cart
# Now with consistent naming! 😊

class ShoppingCart:
    def __init__(self):
        self.items = []
        self.total_price = 0
        self.item_count = 0
    
    def add_item(self, item_name, item_price):
        self.items.append({"name": item_name, "price": item_price})
        self.total_price += item_price
        self.item_count += 1
    
    def get_total(self):
        return self.total_price

# Test the cart
cart = ShoppingCart()
cart.add_item("book", 29.99)
cart.add_item("pencil", 0.99)
print(f"Total: ${cart.get_total()}")
