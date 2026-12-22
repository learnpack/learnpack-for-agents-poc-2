# This program calculates student grades
# But the variable names are terrible! 😱

def p(n, s):
    t = 0
    for x in s:
        t += x
    return t / n

# Some test data
n = 5
s = [85, 90, 88, 92, 87]

# Calculate and print result
r = p(n, s)
print(f"The result is: {r}")
