# This function processes student grades
# But it's way too long and does too many things! 😱

def process_student_grades(students):
    # Calculate all grades and generate report
    passing_students = []
    failing_students = []
    class_average = 0
    total_grades = 0
    
    # Process each student
    for student in students:
        # Calculate student's average
        sum_grades = 0
        for grade in student['grades']:
            sum_grades += grade
        average = sum_grades / len(student['grades'])
        
        # Update class statistics
        total_grades += average
        
        # Determine if student passed
        if average >= 60:
            student['status'] = 'PASS'
            passing_students.append(student)
        else:
            student['status'] = 'FAIL'
            failing_students.append(student)
        
        # Generate student report
        report = f"""
        Student Report
        Name: {student['name']}
        Grades: {student['grades']}
        Average: {average:.1f}
        Status: {student['status']}
        """
        print(report)
    
    # Calculate and print class statistics
    class_average = total_grades / len(students)
    pass_rate = (len(passing_students) / len(students)) * 100
    
    print(f"\nClass Statistics:")
    print(f"Class Average: {class_average:.1f}")
    print(f"Pass Rate: {pass_rate:.1f}%")
    print(f"Passing Students: {len(passing_students)}")
    print(f"Failing Students: {len(failing_students)}")
    
    return {
        'class_average': class_average,
        'pass_rate': pass_rate,
        'passing': len(passing_students),
        'failing': len(failing_students)
    }

# Test the function
students = [
    {'name': 'Alice', 'grades': [85, 90, 88, 92]},
    {'name': 'Bob', 'grades': [78, 82, 80, 85]},
    {'name': 'Charlie', 'grades': [45, 50, 55, 60]},
]

process_student_grades(students)
