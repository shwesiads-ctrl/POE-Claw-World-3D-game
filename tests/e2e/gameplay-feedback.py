"""Verify real-time claw motion and quiet round completion on a running Vite game."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        channel='chrome', headless=True,
        args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
    )
    page = browser.new_page(viewport={'width': 640, 'height': 480})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.environ.get('GAME_DEV_URL', 'http://localhost:8080/'), wait_until='networkidle')
    page.get_by_role('button', name='Play Arcade', exact=True).click()
    page.wait_for_function('() => Boolean(window.__POE_DEBUG__)', timeout=45000)
    page.get_by_role('button', name='INSERT COIN · 10').click()
    page.wait_for_function("() => window.__POE_DEBUG__.physics.getTelemetry().state === 'POSITIONING'", timeout=15000)
    before = page.evaluate('window.__POE_DEBUG__.physics.getTelemetry().timeRemaining')
    page.wait_for_timeout(1500)
    after = page.evaluate('window.__POE_DEBUG__.physics.getTelemetry().timeRemaining')
    assert 0.7 < before - after < 3.5, (before, after)
    page.keyboard.press('Space')
    page.wait_for_function("() => window.__POE_DEBUG__.physics.getTelemetry().state === 'IDLE'", timeout=20000)
    loops = page.evaluate('Array.from(window.__POE_DEBUG__.engine.audio.loops.keys())')
    assert not loops, loops
    assert not errors, errors
    print({'timerElapsed': round(before - after, 2), 'roundComplete': True, 'activeLoops': loops, 'errors': errors})
    browser.close()
