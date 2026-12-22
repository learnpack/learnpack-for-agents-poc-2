# Now using dependency injection! 😊

from datetime import datetime
import os

class LogConfig:
    def __init__(self, level="INFO", file="app.log", 
                 include_timestamp=True, max_size=1024*1024):
        self.level = level
        self.file = file
        self.include_timestamp = include_timestamp
        self.max_size = max_size
        
        # Level priorities as a class attribute
        self.level_priorities = {
            "DEBUG": 0,
            "INFO": 1,
            "WARNING": 2,
            "ERROR": 3
        }
    
    def get_level_priority(self, level):
        return self.level_priorities.get(level, 0)

class Logger:
    def __init__(self, config: LogConfig):
        self.config = config
    
    def log(self, message, level="INFO"):
        # Check if we should log based on level
        if self.config.get_level_priority(level) < self.config.get_level_priority(self.config.level):
            return
        
        # Format the message
        formatted_message = self._format_message(message, level)
        
        # Write to file
        self._write_to_file(formatted_message)
        
        # Check file size and rotate if needed
        self._check_and_rotate()
    
    def _format_message(self, message, level):
        if self.config.include_timestamp:
            return f"[{datetime.now()}] {level}: {message}"
        return f"{level}: {message}"
    
    def _write_to_file(self, message):
        with open(self.config.file, 'a') as f:
            f.write(message + '\n')
    
    def _check_and_rotate(self):
        if os.path.getsize(self.config.file) > self.config.max_size:
            self._rotate_log_file()
    
    def _rotate_log_file(self):
        backup = self.config.file + '.backup'
        if os.path.exists(backup):
            os.remove(backup)
        os.rename(self.config.file, backup)

# Test the logger with dependency injection
config = LogConfig(level="INFO", file="app.log")
logger = Logger(config)

logger.log("Starting application...")
logger.log("Debug message", "DEBUG")  # Won't be logged (INFO level)
logger.log("Warning: Low memory", "WARNING")
logger.log("Error: Connection failed", "ERROR")

# Example of creating a different logger with different config
debug_config = LogConfig(level="DEBUG", file="debug.log", 
                        include_timestamp=False)
debug_logger = Logger(debug_config)
debug_logger.log("This debug message will be logged", "DEBUG")
