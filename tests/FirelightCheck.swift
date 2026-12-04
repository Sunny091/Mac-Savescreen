// Show each assigned room below Finder icons. Sample only the test WebView,
// never the user's desktop. Requires a graphical session with Reduce Motion off.
import AppKit
import WebKit

@main
struct FirelightCheck {
    enum Failure: Error { case missingRoom, inactive(String) }

    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        app.finishLaunching()
        Task { @MainActor in
            do {
                let assets = URL(fileURLWithPath: CommandLine.arguments[1])
                var checked = 0
                for screen in NSScreen.screens {
                    guard let name = NSWorkspace.shared.desktopImageURL(for: screen)?.lastPathComponent,
                          UnlockTransition.rooms.contains(name) else { continue }
                    try await check(screen, assets: assets, name: name)
                    checked += 1
                }
                guard checked > 0 else { throw Failure.missingRoom }
                exit(0)
            } catch {
                print(error)
                exit(1)
            }
        }
        app.run()
    }

    @MainActor static func check(_ screen: NSScreen, assets: URL, name: String) async throws {
        guard let window = RoomWindow(screen: screen, original: assets.appendingPathComponent(name), assets: assets)
        else { throw Failure.missingRoom }
        defer { window.close() }
        window.orderFrontRegardless()
        let page = window.contentView!.subviews.compactMap { $0 as? WKWebView }.first!
        for _ in 0..<100 where page.alphaValue == 0 {
            try await Task.sleep(for: .milliseconds(50))
        }
        guard page.alphaValue == 1 else { throw Failure.inactive(name) }
        try await Task.sleep(for: .milliseconds(250))
        let bounds = try await page.evaluateJavaScript("""
            (() => {
              // Measure the actual volume, not just the changing halo.
              document.querySelectorAll('.firelight > div').forEach(el => el.style.visibility = 'hidden');
              const r = Array.from(document.querySelectorAll('.firelight canvas'))
                .map(c => c.getBoundingClientRect())
                .find(b => b.width && b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight);
              return r ? [r.left, r.top, r.width, r.height] : [];
            })()
            """) as? [Double]
        guard let b = bounds, b.count == 4 else { throw Failure.inactive(name) }
        let config = WKSnapshotConfiguration()
        config.rect = CGRect(x: b[0], y: b[1], width: b[2], height: b[3]).integral
        var frames = Set<Data>()
        for _ in 0..<4 {
            let image = try await page.takeSnapshot(configuration: config)
            frames.insert(image.tiffRepresentation!)
            try await Task.sleep(for: .milliseconds(180))
        }
        guard frames.count >= 3 else { throw Failure.inactive(name) }
        print("\(name): \(frames.count) distinct native fire frames")
    }
}
