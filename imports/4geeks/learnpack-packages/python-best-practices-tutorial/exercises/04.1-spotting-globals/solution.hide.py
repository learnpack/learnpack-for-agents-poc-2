# Now using proper class structure instead of globals! 😊

class Game:
    def __init__(self, player_name="Player 1"):
        self.player_name = player_name
        self.current_score = 0
        self.game_level = 1
        self.is_game_over = False
    
    def start_game(self):
        print(f"Welcome, {self.player_name}!")
        print(f"Starting at level {self.game_level}")
    
    def update_score(self, points):
        self.current_score += points
        print(f"Score: {self.current_score}")
        self.check_level_up()
    
    def check_level_up(self):
        if self.current_score >= self.game_level * 100:
            self.game_level += 1
            print(f"Level Up! Now at level {self.game_level}")
    
    def end_game(self):
        self.is_game_over = True
        print(f"Game Over!")
        print(f"Final Score: {self.current_score}")
        print(f"Final Level: {self.game_level}")

# Test the game
game = Game()
game.start_game()
game.update_score(50)
game.update_score(60)  # Should level up
game.update_score(120)  # Should level up again
game.end_game()
