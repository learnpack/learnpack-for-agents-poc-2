# This program manages a shopping cart
# But the naming is inconsistent! 😱

class ShoppingCart:
    def __init__(self):
        self.itemList = []
        self.total_price = 0
        self.NUMBER_OF_ITEMS = 0
    
    def AddItem(self, productName, product_price):
        self.itemList.append({"name": productName, "price": product_price})
        self.total_price += product_price
        self.NUMBER_OF_ITEMS += 1
    
    def get_CartTotal(self):
        return self.total_price

# Test the cart
cart = ShoppingCart()
cart.AddItem("book", 29.99)
cart.AddItem("pencil", 0.99)
print(f"Total: ${cart.get_CartTotal()}")
