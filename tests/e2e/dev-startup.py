"""Check React StrictMode/WASM startup against a running Vite dev server."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        channel='chrome', headless=True,
        args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
    )
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    for attempt in range(2):
        page.goto(os.environ.get('GAME_DEV_URL', 'http://localhost:8080/'), wait_until='networkidle')
        page.get_by_role('button', name='Play Arcade', exact=True).click()
        page.wait_for_function('() => Boolean(window.__POE_DEBUG__)', timeout=45000)
        page.get_by_role('button', name='INSERT COIN · 10').click()
        page.wait_for_function(
            "() => window.__POE_DEBUG__.physics.getTelemetry().state === 'POSITIONING'",
            timeout=15000,
        )
        assert not page.get_by_text('WebGL / Asset Error:', exact=False).count()
    browser.close()
    assert not errors, errors
    print('PASS: dev StrictMode startup, reload and coin insertion; zero page errors')
