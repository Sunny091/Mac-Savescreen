"""Run with python3 tests/unlock-transition.py (Playwright Chromium)."""
from base64 import b64encode
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
rooms = [
    ("01-left-hearth.png", 1440, 2560),
    ("02-center-taproom.png", 2560, 1440),
    ("03-right-gallery.png", 2560, 1440),
    ("04-ipad-guestroom.png", 1194, 834),
]


def check_loop(page):
    page.evaluate("prepare('terminal', 'e\\u0301\\nReady'); renderLockFrame(.10, 16)")
    assert page.locator("#output").text_content() == "e\u0301"
    page.evaluate("renderLockFrame(12, 16)")
    assert page.locator("#output").text_content() == "e\u0301\nReady"
    assert page.locator(".line i").evaluate("el => el.style.opacity") == "1"
    page.evaluate("renderLockFrame(12.8, 16)")
    assert page.locator(".line i").evaluate("el => el.style.opacity") == "0"
    page.evaluate("prepare('dragon', 'Welcome', false, true); renderLockFrame(0, 16)")
    start = page.screenshot()
    page.evaluate("renderLockFrame(4, 16)")
    assert page.screenshot() != start, "Exported fire must move"
    page.evaluate("renderLockFrame(16, 16)")
    end = page.screenshot()
    # Chromium can round a composited halo channel by one level after its
    # first repaint. Compare decoded pixels, not compressed PNG bytes.
    assert page.evaluate("""async frames => {
        async function pixels(encoded) {
            const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
            const image = await createImageBitmap(new Blob([bytes], {type: 'image/png'}));
            const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
            ctx.drawImage(image, 0, 0);
            return ctx.getImageData(0, 0, image.width, image.height).data;
        }
        const [a, b] = await Promise.all(frames.map(pixels));
        return a.length === b.length && a.every((value, i) => Math.abs(value - b[i]) <= 1);
    }""", [b64encode(frame).decode("ascii") for frame in (start, end)]), "Loop endpoint changed"


def check_fire(page, selector):
    # Freeze the shared light clock, not requestAnimationFrame. Check the
    # silhouette separately from the glow so a brightness pulse alone fails.
    page.emulate_media(reduced_motion="no-preference")
    layer = page.locator(selector + " .firelight")
    flame = layer.locator("canvas").first
    flame.wait_for()
    halo = layer.locator("div").first
    page.evaluate("Date.now = () => 1000")
    page.wait_for_timeout(150)
    halo.evaluate("el => el.style.visibility = 'hidden'")
    before = halo.get_attribute("style")
    bounds = flame.bounding_box()
    first = page.screenshot(clip=bounds)
    page.evaluate("Date.now = () => 1700")
    page.wait_for_timeout(150)
    assert page.screenshot(clip=bounds) != first, "Painted fire did not move"
    assert halo.get_attribute("style") != before, "Glow did not follow the flame"
    halo.evaluate("el => el.style.visibility = ''")
    page.emulate_media(reduced_motion="reduce")
    page.wait_for_function("s => document.querySelector(s + ' .firelight').style.opacity === '0'", arg=selector)
    layer.wait_for(state="hidden")


def check_desktop(page, message, closed, width, height):
    # Change the surface behind the door while the two leaves are stationary.
    # This must affect the opening but not the wall, on every aspect ratio.
    page.evaluate("text => prepare('dragon', text, true)", message)
    assert page.screenshot() == closed
    center = dict(x=width // 2, y=height // 2, width=16, height=16)
    wall = dict(x=0, y=height // 2, width=16, height=16)
    for cinema in (False, True):
        page.evaluate("beginCinema(true); renderTransition(.52)" if cinema else "renderTransition(.38)")
        samples = []
        for color in ("#126ba4", "#ed715c"):
            page.evaluate("color => document.documentElement.style.background = color", color)
            samples.append((page.screenshot(clip=center), page.screenshot(clip=wall)))
        assert samples[0][0] != samples[1][0], "Opening did not reveal the live background"
        assert samples[0][1] == samples[1][1], "Wall became transparent too early"
        page.evaluate("renderTransition(.98)")
        final = page.screenshot()
        page.evaluate("document.querySelector('.tavern').style.visibility = 'hidden'")
        assert page.screenshot() == final, "Door overlay still affects desktop pixels"
        page.evaluate("document.querySelector('.tavern').style.visibility = ''")
    page.evaluate("document.documentElement.style.background = ''")


def check_playback(page):
    # One start message must drive the whole swing, including after a pause
    # on the native cover. Do not call renderTransition during playback.
    page.evaluate("""() => {
        prepare('dragon', 'Welcome', true);
        beginCinema(false);
        armTransition(1000);
    }""")
    page.wait_for_timeout(80)
    page.evaluate("playTransition(Date.now() + 50, 1000)")
    assert page.evaluate("""() => new Promise(resolve => {
        const deadline = performance.now() + 2500;
        let moved = false;
        function inspect() {
            const m = new DOMMatrix(getComputedStyle(document.querySelector('.left')).transform);
            moved ||= m.m11 < .99 && m.m11 > 0;
            if (getComputedStyle(document.querySelector('#facade')).opacity === '0') return resolve(moved);
            if (performance.now() > deadline) return resolve(false);
            requestAnimationFrame(inspect);
        }
        inspect();
    })""")
    page.evaluate("stopScene()")
    assert page.evaluate("document.getAnimations().length") == 0
    page.evaluate("prepare('terminal', 'Ready'); playTransition(Date.now(), 1000)")
    assert page.evaluate("""async () => {
        const line = document.querySelector('.line');
        await Promise.race([line.getAnimations()[0].finished, new Promise(r => setTimeout(r, 2000))]);
        return getComputedStyle(line).opacity === '0';
    }""")
    page.evaluate("stopScene()")


with TemporaryDirectory() as folder, sync_playwright() as pw:
    run(["bash", "macos/build-transition.sh", folder], cwd=root, check=True)
    web = Path(folder) / "web"
    run(["npm", "run", "build", "--", "--outDir", str(web)], cwd=root, check=True)
    message = "A quiet evening\n<Welcome> & good night"
    active_mode = "dragon"

    def serve(route):
        path = urlparse(route.request.url).path.lstrip("/")
        if path in ("message.txt", "version"):
            route.fulfill(body=message if path == "message.txt" else active_mode)
        else:
            route.fulfill(path=web / (path or "index.html"))

    browser = pw.chromium.launch()
    for room, width, height in rooms:
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce",
                                device_scale_factor=2 if room.startswith("04-") else 1)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("requestfailed", lambda request: errors.append(request.url))
        page.route("http://saver.test/**", serve)
        page.goto("http://saver.test/")
        page.wait_for_function("document.querySelector('.mount p')?.textContent.length > 0")
        if room == rooms[0][0]:
            page.evaluate("window.sameDocument = true")
            active_mode = "terminal"
            page.locator(".terminal-output span").first.wait_for()
            page.wait_for_function("text => document.querySelector('.terminal-output span')?.textContent === text", arg=message)
            original = message
            message = "Back at sundown."
            page.wait_for_function("text => document.querySelector('.terminal-output span')?.textContent === text", arg=message)
            active_mode, message = "dragon", original
            page.wait_for_function("text => document.querySelector('.mount p')?.textContent === text", arg=message)
            assert page.evaluate("window.sameDocument")
        page.add_style_tag(content=".ember { display: none }")
        closed = page.screenshot()
        check_fire(page, ".door")
        page.goto((Path(folder) / "index.html").as_uri())
        page.evaluate("file => warm(file)", room)
        check_desktop(page, message, closed, width, height)
        for mode in ["dragon", "terminal"]:
            page.evaluate("args => prepare(...args)", [mode, message])
            label = page.locator(".left .inscription p" if mode == "dragon" else "#output")
            assert label.is_visible() and label.text_content() == message
            if mode == "dragon":
                assert page.screenshot() == closed, "The handoff changed the closed door"
                assert page.locator(".right .inscription p").text_content() == message
                # The edge of the painting must stay pixel-still as the leaves
                # start moving. A second cover crop here looks like a camera jolt.
                edge = dict(x=0, y=0, width=width // 8, height=height)
                wall = page.screenshot(clip=edge)
                for progress in [0.001, 0.08, 0.2, 0.34]:
                    page.evaluate("t => renderTransition(t)", progress)
                    assert page.locator("#facade").bounding_box() == dict(x=0, y=0, width=width, height=height)
                    assert page.screenshot(clip=edge) == wall, f"Wall moved at {progress}"
                page.evaluate("renderTransition(.35)")
                assert page.locator(".mount").evaluate_all("""mounts => {
                    const [a, b] = mounts.map(m => m.getBoundingClientRect());
                    return a.x < b.x && Math.abs(a.y - b.y) < 1 &&
                        mounts.every(m => getComputedStyle(m.querySelector('.sign')).clipPath !== 'none');
                }""")
                page.evaluate("args => prepare(...args)", [mode, message])
            frames = []
            for time in [0, 400, 600, 900]:
                page.evaluate("t => renderTransition(t / 1000)", time)
                frames.append(page.screenshot(type="jpeg", quality=82))
            assert len(set(frames)) == 4
            if mode == "dragon":
                assert page.locator("#facade").evaluate("el => el.style.opacity") == "0"
                assert page.locator("#room").bounding_box() == dict(x=0, y=0, width=width, height=height)
                page.evaluate("args => prepare(...args)", [mode, message])
                page.evaluate("beginCinema(true)")
                assert page.screenshot() == closed, "Preview must start with the original door"
                page.evaluate("renderTransition(.13)")
                dark = page.screenshot()
                page.evaluate("beginCinema(false)")
                assert page.screenshot() == dark and dark != closed
                page.evaluate("renderTransition(.12)")
                assert page.locator(".lower").evaluate("el => +el.style.opacity") > .9
                board = page.locator(".mount").first.bounding_box()
                upper = page.locator(".upper").bounding_box()
                lower = page.locator(".lower").bounding_box()
                assert abs(upper["y"] + upper["height"] - board["y"]) < 1
                assert abs(lower["y"] - board["y"] - board["height"]) < 1
                page.evaluate("renderTransition(.9)")
                assert page.locator("#facade").evaluate("el => el.style.opacity") == "0"
            page.evaluate("stopScene()")
            assert label.text_content() == ""
        page.evaluate("prepare('dragon', 'Long message '.repeat(100))")
        assert page.locator(".inscription").evaluate_all("els => els.every(el => el.scrollWidth <= el.clientWidth)")
        page.emulate_media(reduced_motion="no-preference")
        page.evaluate("prepare('dragon', 'Welcome', true); renderTransition(.22)")
        assert page.locator("#sconces .firelight").evaluate("el => +el.style.opacity === 1")
        check_loop(page)
        check_playback(page)
        page.goto((Path(folder) / "index.html").as_uri())
        page.evaluate("file => showWallpaper(file)", room)
        check_fire(page, "#room")
        assert not errors, errors
        print(room, "passed")
        page.close()
    browser.close()
