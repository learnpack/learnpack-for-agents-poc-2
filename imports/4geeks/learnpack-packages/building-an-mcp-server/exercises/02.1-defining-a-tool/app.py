from fastmcp import MCPServer

server = FastMCP()

products = [
    {"id": 1, "name": "Smartphone", "price": 699},
    {"id": 2, "name": "Laptop", "price": 999},
    {"id": 3, "name": "Headphones", "price": 199},
    {"id": 4, "name": "Smartwatch", "price": 299},
]

@server.tool
async def search_products(query: str):
    # TODO: Implement search to return products whose name contains the query (case-insensitive)
    pass
