from fastmcp import MCPServer

server = FastMCP(name="CatalogServer")

products = [
    {"id": 1, "name": "Smartphone", "price": 699},
    {"id": 2, "name": "Laptop", "price": 999},
    {"id": 3, "name": "Headphones", "price": 199},
    {"id": 4, "name": "Smartwatch", "price": 299},
]

@server.tool
async def search_products(query: str):
    query_lower = query.lower()
    result = [product for product in products if query_lower in product["name"].lower()]
    return result
