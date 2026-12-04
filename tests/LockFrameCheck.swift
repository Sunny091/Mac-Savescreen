// Compare the actual SaveScreen wallpaper with the native handoff. No screen
// capture or lock is needed. Pass the installed Transition assets directory.
import AppKit
import WebKit

@main
struct LockFrameCheck {
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        app.finishLaunching()
        Task { @MainActor in
            do {
                try await check()
                exit(0)
            } catch {
                print(error)
                exit(1)
            }
        }
        app.run()
    }

    static func pixels(_ image: NSImage, width: Int, height: Int) -> [UInt32] {
        let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil)!
        precondition(cg.width == width && cg.height == height, "Unexpected resampling")
        var data = [UInt32](repeating: 0, count: width * height)
        data.withUnsafeMutableBytes { bytes in
            let ctx = CGContext(data: bytes.baseAddress, width: width, height: height,
                                bitsPerComponent: 8, bytesPerRow: width * 4,
                                space: CGColorSpace(name: CGColorSpace.sRGB)!,
                                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            ctx.draw(cg, in: CGRect(x: 0, y: 0, width: width, height: height))
        }
        return data
    }

    @MainActor static func check() async throws {
        let assets = URL(fileURLWithPath: CommandLine.arguments[1])
        let message = try String(contentsOfFile: "public/message.txt", encoding: .utf8)
        var count = 0
        for screen in NSScreen.screens {
            guard let file = NSWorkspace.shared.desktopImageURL(for: screen),
                  file.path.contains("/SaveScreen/LockArt/") else { continue }
            let panel = TransitionPanel(screen: screen, room: file.lastPathComponent, assets: assets)
            defer { panel.close() }
            for _ in 0..<100 where !panel.ready {
                try await Task.sleep(for: .milliseconds(50))
            }
            precondition(panel.ready)
            try await panel.prepare(mode: "dragon", message: message, pinFirstFrame: true)
            let cover = panel.contentView!.subviews.compactMap { $0 as? NSImageView }.first!
            precondition(panel.frame == screen.frame && cover.frame == panel.page.frame)
            let width = Int(screen.frame.width * screen.backingScaleFactor)
            let height = Int(screen.frame.height * screen.backingScaleFactor)
            let saved = pixels(NSImage(contentsOf: file)!, width: width, height: height)
            let still = pixels(cover.image!, width: width, height: height)
            let live = pixels(try await panel.page.takeSnapshot(configuration: nil), width: width, height: height)
            let changed = saved.indices.reduce(0) { $0 + (saved[$1] == still[$1] ? 0 : 1) }
            let moved = live.indices.reduce(0) { $0 + (live[$1] == still[$1] ? 0 : 1) }
            print("\(screen.localizedName) \(width)x\(height): wallpaper -> still: \(changed), still -> WebKit: \(moved) different pixels")
            count += 1
        }
        precondition(count > 0, "Enable Tavern Lock Background first")
    }
}
