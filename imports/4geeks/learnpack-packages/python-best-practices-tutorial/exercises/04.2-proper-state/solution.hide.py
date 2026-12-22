# Now with proper state management using a class! 😊

class GameSettings:
    def __init__(self):
        # Initialize with default settings
        self.difficulty = "medium"
        self.sound_enabled = True
        self.music_volume = 0.7
        self.effects_volume = 1.0
        self.screen_size = (800, 600)
        self.fullscreen = False
        
        # Difficulty presets
        self.difficulty_presets = {
            "easy": {"enemy_speed": 0.5, "enemy_count": 5},
            "medium": {"enemy_speed": 1.0, "enemy_count": 10},
            "hard": {"enemy_speed": 2.0, "enemy_count": 15}
        }
    
    def set_difficulty(self, level):
        """Set game difficulty and apply appropriate settings"""
        if level in self.difficulty_presets:
            self.difficulty = level
            self.apply_difficulty_settings()
        else:
            raise ValueError(f"Invalid difficulty level: {level}")
    
    def apply_difficulty_settings(self):
        """Apply settings based on current difficulty"""
        settings = self.difficulty_presets[self.difficulty]
        print(f"Applied {self.difficulty} settings:")
        print(f"Enemy Speed: {settings['enemy_speed']}")
        print(f"Enemy Count: {settings['enemy_count']}")
    
    def toggle_sound(self):
        """Toggle sound on/off"""
        self.sound_enabled = not self.sound_enabled
        print(f"Sound {'enabled' if self.sound_enabled else 'disabled'}")
    
    def set_volumes(self, music, effects):
        """Set volume levels for music and effects"""
        self.music_volume = max(0.0, min(1.0, music))  # Clamp between 0 and 1
        self.effects_volume = max(0.0, min(1.0, effects))
        print(f"Music Volume: {self.music_volume}")
        print(f"Effects Volume: {self.effects_volume}")
    
    def toggle_fullscreen(self):
        """Toggle fullscreen mode"""
        self.fullscreen = not self.fullscreen
        print(f"Fullscreen: {self.fullscreen}")
    
    def print_settings(self):
        """Print all current settings"""
        print("Current Settings:")
        print(f"Difficulty: {self.difficulty}")
        print(f"Sound: {self.sound_enabled}")
        print(f"Volumes - Music: {self.music_volume}, Effects: {self.effects_volume}")
        print(f"Screen: {self.screen_size}, Fullscreen: {self.fullscreen}")

# Test the settings manager
settings = GameSettings()

print("Initial Settings:")
settings.print_settings()
settings.apply_difficulty_settings()

print("\nChanging settings...")
settings.set_difficulty("hard")
settings.toggle_sound()
settings.set_volumes(0.5, 0.8)
settings.toggle_fullscreen()
settings.print_settings()
