# Now with shorter, focused functions! 😊

def calculate_average(grades):
    """Calculate the average of a list of grades"""
    return sum(grades) / len(grades)

def determine_status(average):
    """Determine if a student passed or failed"""
    return 'PASS' if average >= 60 else 'FAIL'

def generate_student_report(student, average, status):
    """Generate a formatted report for a student"""
    return f"""
    Student Report
    Name: {student['name']}
    Grades: {student['grades']}
    Average: {average:.1f}
    Status: {status}
    """

def calculate_class_statistics(total_grades, total_students, passing_count):
    """Calculate overall class statistics"""
    return {
        'class_average': total_grades / total_students,
        'pass_rate': (passing_count / total_students) * 100,
        'passing': passing_count,
        'failing': total_students - passing_count
    }

def print_class_statistics(stats):
    """Print formatted class statistics"""
    print(f"\nClass Statistics:")
    print(f"Class Average: {stats['class_average']:.1f}")
    print(f"Pass Rate: {stats['pass_rate']:.1f}%")
    print(f"Passing Students: {stats['passing']}")
    print(f"Failing Students: {stats['failing']}")

def process_student_grades(students):
    """Process grades for all students"""
    passing_students = []
    failing_students = []
    total_grades = 0
    
    # Process each student
    for student in students:
        average = calculate_average(student['grades'])
        status = determine_status(average)
        
        # Update student and class data
        student['status'] = status
        total_grades += average
        
        # Sort students by status
        if status == 'PASS':
            passing_students.append(student)
        else:
            failing_students.append(student)
        
        # Print individual report
        print(generate_student_report(student, average, status))
    
    # Calculate and display class statistics
    stats = calculate_class_statistics(
        total_grades,
        len(students),
        len(passing_students)
    )
    print_class_statistics(stats)
    
    return stats

# Test the function
students = [
    {'name': 'Alice', 'grades': [85, 90, 88, 92]},
    {'name': 'Bob', 'grades': [78, 82, 80, 85]},
    {'name': 'Charlie', 'grades': [45, 50, 55, 60]},
]

process_student_grades(students)
