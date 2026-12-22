# Game Score Validator Solution 🎮
# Demonstrating proper use of custom exceptions

class NegativeScoreError(ValueError):
    """
    Custom exception for negative game scores.

    This is a good use case for a custom exception because:
    1. It's a domain-specific error (game scoring)
    2. We want to include the invalid score value
    3. Standard exceptions don't capture this specific case
    """
    def __init__(self, score, message="Game scores cannot be negative"):
        self.score = score
        self.message = f"{message}: {score}"
        super().__init__(self.message)

    def __str__(self):
        return self.message

def validate_game_score(score):
    """
    Validates a game score, ensuring it's not negative.

    Args:
        score (int): The game score to validate

    Returns:
        str: A success message if the score is valid

    Raises:
        NegativeScoreError: If the score is negative
    """
    if score < 0:
        raise NegativeScoreError(score)
    return f"Valid score: {score}"

def run_score_tests():
    """Run a series of tests with both valid and invalid scores"""
    test_scores = [100, -10, 50, -5]

    print("Testing score validation:")
    for score in test_scores:
        try:
            result = validate_game_score(score)
            print(f"✅ {result}")
        except NegativeScoreError as e:
            print(f"❌ Error: {e}")
            # In a real application, we might also:
            # 1. Log the error
            # 2. Notify developers
            # 3. Track error frequency

if __name__ == "__main__":
    run_score_tests()