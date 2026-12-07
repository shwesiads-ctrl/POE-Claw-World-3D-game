"""
Synthesize original CC0 realistic arcade audio assets (WAV 44.1kHz 16-bit PCM)
for POE Claw World 3D v0.6.0.
"""

import os
import wave
import math
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(ROOT, "assets", "audio")
SR = 44100


def save_wav(name: str, samples: np.ndarray):
    os.makedirs(AUDIO_DIR, exist_ok=True)
    peak = np.max(np.abs(samples)) + 1e-9
    if peak > 0.95:
        samples = samples * (0.92 / peak)
    pcm = np.clip(samples * 32767.0, -32767, 32767).astype(np.int16)
    out = os.path.join(AUDIO_DIR, name)
    with wave.open(out, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def t_arr(dur: float) -> np.ndarray:
    return np.linspace(0.0, dur, int(SR * dur), endpoint=False)


def main():
    rng = np.random.default_rng(2026)

    # 1. Coin insertion: metallic clink + dual-tone arcade coin chime
    t = t_arr(0.55)
    clink = np.exp(-t * 45) * (np.sin(2 * np.pi * 3200 * t) + 0.6 * np.sin(2 * np.pi * 4900 * t)) * 0.45
    chime = np.where(t > 0.08, np.exp(-(t - 0.08) * 10) * np.sin(2 * np.pi * np.where(t < 0.20, 987.77, 1318.51) * t) * 0.5, 0.0)
    save_wav("coin_insert.wav", clink + chime)

    # 2. Machine startup
    t = t_arr(0.75)
    notes = [523.25, 659.25, 783.99, 1046.5]
    sig = np.zeros_like(t)
    for idx, f in enumerate(notes):
        s = idx * 0.11
        mask = (t >= s)
        sig += np.where(mask, np.exp(-(t - s) * 7.5) * np.sin(2 * np.pi * f * t) * 0.35, 0.0)
    save_wav("machine_startup.wav", sig)

    # 3. Joystick microswitch click
    t = t_arr(0.05)
    click = np.exp(-t * 140) * (rng.normal(0, 0.4, len(t)) + np.sin(2 * np.pi * 1850 * t) * 0.6)
    save_wav("joystick_move.wav", click)

    # 4. Motor movement (loopable gentle gantry stepper hum)
    t = t_arr(1.0)
    hum = 0.22 * np.sin(2 * np.pi * 135 * t) + 0.14 * np.sin(2 * np.pi * 270 * t) + 0.06 * np.sin(2 * np.pi * 405 * t)
    save_wav("motor_move.wav", hum)

    # 5. Cable movement (loopable spool winch whir)
    t = t_arr(1.0)
    whir = 0.18 * np.sin(2 * np.pi * 220 * t) + 0.10 * np.sin(2 * np.pi * 440 * t) + 0.03 * rng.normal(0, 1, len(t))
    save_wav("cable_move.wav", whir)

    # 6. Claw open & close solenoid clacks
    t = t_arr(0.18)
    claw_open = np.exp(-t * 36) * (np.sin(2 * np.pi * 640 * t) * 0.5 + rng.normal(0, 0.25, len(t)))
    save_wav("claw_open.wav", claw_open)
    claw_close = np.exp(-t * 32) * (np.sin(2 * np.pi * 420 * t) * 0.6 + np.sin(2 * np.pi * 880 * t) * 0.25 + rng.normal(0, 0.2, len(t)))
    save_wav("claw_close.wav", claw_close)

    # 7. Soft plush toy collision thud
    t = t_arr(0.14)
    thud = np.exp(-t * 38) * np.sin(2 * np.pi * 115 * np.exp(-t * 5) * t) * 0.55
    save_wav("toy_collision.wav", thud)

    # 8. Prize drop (chute slide + flap clack)
    t = t_arr(0.42)
    drop = np.exp(-t * 14) * (np.sin(2 * np.pi * 240 * t) * 0.35 + rng.normal(0, 0.18, len(t)))
    flap = np.where(t > 0.18, np.exp(-(t - 0.18) * 35) * np.sin(2 * np.pi * 510 * t) * 0.5, 0.0)
    save_wav("prize_drop.wav", drop + flap)

    # 9. Victory fanfare
    t = t_arr(1.25)
    v_notes = [(0.0, 523.25), (0.12, 659.25), (0.24, 783.99), (0.36, 1046.5), (0.54, 783.99), (0.68, 1046.5)]
    vic = np.zeros_like(t)
    for s, f in v_notes:
        vic += np.where(t >= s, np.exp(-(t - s) * 5.0) * (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)) * 0.35, 0.0)
    save_wav("victory.wav", vic)

    # 10. Failed attempt
    t = t_arr(0.70)
    f_notes = [(0.0, 392.0), (0.18, 329.63), (0.36, 261.63)]
    fail = np.zeros_like(t)
    for s, f in f_notes:
        fail += np.where(t >= s, np.exp(-(t - s) * 6.5) * np.sin(2 * np.pi * f * t) * 0.4, 0.0)
    save_wav("fail.wav", fail)

    # 11. Countdown tick
    t = t_arr(0.14)
    tick = np.exp(-t * 28) * np.sin(2 * np.pi * 880 * t) * 0.55
    save_wav("countdown.wav", tick)

    # 12. Warm arcade background ambience (4-second seamless loop)
    t = t_arr(4.0)
    amb = (
        0.04 * np.sin(2 * np.pi * 110 * t)
        + 0.03 * np.sin(2 * np.pi * 164.81 * t)
        + 0.025 * np.sin(2 * np.pi * 220 * t)
        + 0.015 * np.sin(2 * np.pi * 329.63 * t)
        + 0.008 * rng.normal(0, 1, len(t))
    )
    # Crossfade edges smoothly
    fade = int(0.1 * SR)
    ramp = np.linspace(0, 1, fade)
    amb[:fade] *= ramp
    amb[-fade:] *= ramp[::-1]
    save_wav("arcade_ambience.wav", amb)

    # 13. Menu UI transition chime
    t = t_arr(0.18)
    ui_chime = np.exp(-t * 22) * (np.sin(2 * np.pi * 660 * t) + 0.4 * np.sin(2 * np.pi * 990 * t)) * 0.45
    save_wav("menu_transition.wav", ui_chime)
    print("Generated 13 synthesized arcade WAV audio files in", AUDIO_DIR)


if __name__ == "__main__":
    main()
