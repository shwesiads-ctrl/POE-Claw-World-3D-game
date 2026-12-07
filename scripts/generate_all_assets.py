"""Regenerate the complete local asset set in dependency order."""
import runpy
from pathlib import Path

if __name__ == '__main__':
    scripts = Path(__file__).resolve().parent
    for name in ('pbr_textures.py', 'generate_machine_assets.py', 'generate_toy_assets.py', 'generate_audio.py'):
        runpy.run_path(str(scripts / name), run_name='__main__')
