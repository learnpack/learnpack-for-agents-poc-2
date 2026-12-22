# Game Score Validator 🎮
# A more focused example showing when custom exceptions are truly needed

class NegativeScoreError(ValueError):
    """Raised when a game score is negative, which is impossible in our game design"""
    def __init__(self, score, message="Game scores cannot be negative"):
        self.score = score
        self.message = f"{message}: {score}"
        super().__init__(self.message)

def validate_game_score(score):
    """
    Validates a game score. In our game design, negative scores are impossible
    and represent a fundamental error in the scoring system.

    A custom exception is perfect here because:
    1. This is a specific domain error (game scores)
    2. We need to include the invalid score value
    3. It's a special case not covered by built-in exceptions
    """
    if score < 0:
        raise NegativeScoreError(score)
    return f"Valid score: {score}"

# Test the validation
def run_score_tests():
    test_scores = [100, -10, 50, -5]

    print("Testing score validation:")
    for score in test_scores:
        try:
            result = validate_game_score(score)
            print(f"✅ {result}")
        except NegativeScoreError as e:
            print(f"❌ Error: {e}")

if __name__ == "__main__":
    run_score_tests()