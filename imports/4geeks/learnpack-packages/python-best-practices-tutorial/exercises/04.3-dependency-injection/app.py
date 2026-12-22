# This logging system uses global variables
# Can you make it better? 😱

# Global configuration
LOG_LEVEL = "INFO"
LOG_FILE = "app.log"
INCLUDE_TIMESTAMP = True
MAX_LOG_SIZE = 1024 * 1024  # 1MB

def log_message(message, level="INFO"):
    global LOG_LEVEL, LOG_FILE, INCLUDE_TIMESTAMP, MAX_LOG_SIZE
    
    # Check if we should log based on level
    if get_level_priority(level) < get_level_priority(LOG_LEVEL):
        return
    
    # Format the message
    if INCLUDE_TIMESTAMP:
        from datetime import datetime
        message = f"[{datetime.now()}] {level}: {message}"
    else:
        message = f"{level}: {message}"
    
    # Write to file
    with open(LOG_FILE, 'a') as f:
        f.write(message + '\n')
    
    # Check file size and rotate if needed
    import os
    if os.path.getsize(LOG_FILE) > MAX_LOG_SIZE:
        rotate_log_file()

def get_level_priority(level):
    priorities = {
        "DEBUG": 0,
        "INFO": 1,
        "WARNING": 2,
        "ERROR": 3
    }
    return priorities.get(level, 0)

def rotate_log_file():
    global LOG_FILE
    import os
    if os.path.exists(LOG_FILE):
        backup = LOG_FILE + '.backup'
        if os.path.exists(backup):
            os.remove(backup)
        os.rename(LOG_FILE, backup)

# Test the logger
log_message("Starting application...")
log_message("Debug message", "DEBUG")  # Won't be logged (INFO level)
log_message("Warning: Low memory", "WARNING")
log_message("Error: Connection failed", "ERROR")
