# This code tracks a user's game progress
# But it doesn't follow Python conventions! 😱

maxScore = 1000
minLevel = 1

class gamePlayer:
    def __init__(self, PlayerName):
        self.playerName = PlayerName
        self.currentScore = 0
        self.currentLevel = minLevel
    
    def UpdateScore(self, newScore):
        self.currentScore = min(newScore, maxScore)
    
    def levelUp(self):
        self.currentLevel += 1

# Test the game
myPlayer = gamePlayer("Alex")
myPlayer.UpdateScore(500)
myPlayer.levelUp()
print(f"Player: {myPlayer.playerName}")
print(f"Score: {myPlayer.currentScore}")
