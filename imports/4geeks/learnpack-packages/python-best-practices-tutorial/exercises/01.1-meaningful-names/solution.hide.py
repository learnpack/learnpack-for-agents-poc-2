# This program calculates student grades
# Now with clear, meaningful names! 😊

def calculate_average(num_students, scores):
    total_score = 0
    for score in scores:
        total_score += score
    return total_score / num_students

# Some test data
number_of_students = 5
student_scores = [85, 90, 88, 92, 87]

# Calculate and print result
average_score = calculate_average(number_of_students, student_scores)
print(f"The average score is: {average_score}")
