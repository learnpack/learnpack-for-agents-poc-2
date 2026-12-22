# This game uses global variables
# Can you spot the problems this might cause? 😱

player_name = "Player 1"
current_score = 0
game_level = 1
is_game_over = False

def start_game():
    global player_name
    print(f"Welcome, {player_name}!")
    print(f"Starting at level {game_level}")

def update_score(points):
    global current_score
    current_score += points
    print(f"Score: {current_score}")
    check_level_up()

def check_level_up():
    global game_level, current_score
    if current_score >= game_level * 100:
        game_level += 1
        print(f"Level Up! Now at level {game_level}")

def end_game():
    global is_game_over, current_score, game_level
    is_game_over = True
    print(f"Game Over!")
    print(f"Final Score: {current_score}")
    print(f"Final Level: {game_level}")

# Test the game
start_game()
update_score(50)
update_score(60)  # Should level up
update_score(120)  # Should level up again
end_game()
