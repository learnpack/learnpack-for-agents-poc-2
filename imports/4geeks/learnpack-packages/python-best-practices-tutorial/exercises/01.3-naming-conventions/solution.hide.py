# This code tracks a user's game progress
# Now following Python conventions! 😊

MAX_SCORE = 1000
MIN_LEVEL = 1

class GamePlayer:
    def __init__(self, player_name):
        self.player_name = player_name
        self.current_score = 0
        self.current_level = MIN_LEVEL
    
    def update_score(self, new_score):
        self.current_score = min(new_score, MAX_SCORE)
    
    def level_up(self):
        self.current_level += 1

# Test the game
my_player = GamePlayer("Alex")
my_player.update_score(500)
my_player.level_up()
print(f"Player: {my_player.player_name}")
print(f"Score: {my_player.current_score}")
