"""Action vector layout. Keep in step with src/ai/actionVector.js."""
LAYOUT = ("forward", "strafe", "jump", "sprint", "interact", "yaw_delta", "pitch_delta", "driving", "throttle", "steer", "handbrake", "reserved")
ACTION_DIM = len(LAYOUT)
