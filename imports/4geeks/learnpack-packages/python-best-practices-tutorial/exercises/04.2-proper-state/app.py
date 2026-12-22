# This game configuration system uses global variables
# Can you make it better? 😱

# Global game settings
DIFFICULTY = "medium"
SOUND_ENABLED = True
MUSIC_VOLUME = 0.7
EFFECTS_VOLUME = 1.0
SCREEN_SIZE = (800, 600)
FULLSCREEN = False

def set_difficulty(level):
    global DIFFICULTY
    DIFFICULTY = level
    apply_difficulty_settings()

def apply_difficulty_settings():
    global DIFFICULTY
    if DIFFICULTY == "easy":
        enemy_speed = 0.5
        enemy_count = 5
    elif DIFFICULTY == "medium":
        enemy_speed = 1.0
        enemy_count = 10
    else:  # hard
        enemy_speed = 2.0
        enemy_count = 15
    
    print(f"Applied {DIFFICULTY} settings:")
    print(f"Enemy Speed: {enemy_speed}")
    print(f"Enemy Count: {enemy_count}")

def toggle_sound():
    global SOUND_ENABLED
    SOUND_ENABLED = not SOUND_ENABLED
    print(f"Sound {'enabled' if SOUND_ENABLED else 'disabled'}")

def set_volumes(music, effects):
    global MUSIC_VOLUME, EFFECTS_VOLUME
    MUSIC_VOLUME = music
    EFFECTS_VOLUME = effects
    print(f"Music Volume: {MUSIC_VOLUME}")
    print(f"Effects Volume: {EFFECTS_VOLUME}")

def toggle_fullscreen():
    global FULLSCREEN
    FULLSCREEN = not FULLSCREEN
    print(f"Fullscreen: {FULLSCREEN}")

# Test the configuration
print("Initial Settings:")
apply_difficulty_settings()
print(f"Sound: {SOUND_ENABLED}")
print(f"Volumes - Music: {MUSIC_VOLUME}, Effects: {EFFECTS_VOLUME}")
print(f"Screen: {SCREEN_SIZE}, Fullscreen: {FULLSCREEN}")

print("\nChanging settings...")
set_difficulty("hard")
toggle_sound()
set_volumes(0.5, 0.8)
toggle_fullscreen()
