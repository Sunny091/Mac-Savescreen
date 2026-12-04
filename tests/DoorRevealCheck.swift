// Render only SaveScreen's own offscreen WebKit content. No desktop capture.
// Pass the output directory of macos/build-transition.sh as the first argument.
import AppKit
import WebKit

@main
struct DoorRevealCheck {
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        app.finishLaunching()
        Task { @MainActor in
            do {
                let assets = URL(fileURLWithPath: CommandLine.arguments[1])
                precondition(TransitionPanel.supportsDesktop && !NSScreen.screens.isEmpty)
                for screen in NSScreen.screens {
                    try await check(screen, assets: assets)
                }
                exit(0)
            } catch {
                print(error)
                exit(1)
            }
        }
        app.run()
    }

    @MainActor static func check(_ screen: NSScreen, assets: URL) async throws {
        let panel = TransitionPanel(screen: screen, room: UnlockTransition.rooms[1], assets: assets)
        defer { panel.close() }
        for _ in 0..<160 where !panel.ready {
            try await Task.sleep(for: .milliseconds(50))
        }
        precondition(panel.ready)

        func frame(_ script: String) async throws -> NSBitmapImageRep {
            _ = try await panel.page.evaluateJavaScript(script)
            let image = try await panel.page.takeSnapshot(configuration: nil)
            return NSBitmapImageRep(data: image.tiffRepresentation!)!
        }
        func alpha(_ frame: NSBitmapImageRep, _ x: Double, _ y: Double = 0.5) -> CGFloat {
            frame.colorAt(x: Int(Double(frame.pixelsWide) * x),
                          y: Int(Double(frame.pixelsHigh) * y))!.alphaComponent
        }

        try await panel.prepare(mode: "dragon", message: "Welcome", pinFirstFrame: false)
        let original = try await frame("renderTransition(0)")
        for cinema in [false, true] {
            try await panel.prepare(mode: "dragon", message: "Welcome", pinFirstFrame: true, reveal: .desktop)
            precondition(!panel.isOpaque && panel.backgroundColor.alphaComponent == 0)
            let closed = try await frame("renderTransition(0)")
            precondition(closed.tiffRepresentation == original.tiffRepresentation, "The closed door changed")
            panel.releaseFirstFrame()
            let middle = try await frame(cinema ? "beginCinema(true);renderTransition(.52)" : "renderTransition(.38)")
            precondition(alpha(middle, 0.5) < 0.8, "Desktop is covered inside the doorway")
            precondition(alpha(middle, 0.02) == 1 && alpha(middle, 0.98) == 1, "Wall disappeared early")
            let end = try await frame("renderTransition(.98)")
            for x in [0.01, 0.5, 0.99] {
                for y in [0.01, 0.5, 0.99] {
                    precondition(alpha(end, x, y) == 0, "Overlay still visible")
                }
            }
            // Offscreen WebKit may suspend its clock. Seek the actual compositor
            // tracks to verify the same aperture and final alpha as static poses.
            try await panel.prepare(mode: "dragon", message: "Welcome", pinFirstFrame: false, reveal: .desktop)
            let setup = cinema ? "beginCinema(true);" : ""
            let armed = try await frame(setup + "armTransition(1000)")
            precondition(alpha(armed, 0.5) == 1)
            let seek = "document.getAnimations().forEach(a => a.currentTime = "
            let moving = try await frame(seek + (cinema ? "520)" : "380)"))
            precondition(alpha(moving, 0.5) < 0.8 && alpha(moving, 0.02) == 1, "Animated doorway mismatch")
            let finished = try await frame(seek + "980)")
            precondition(alpha(finished, 0.5) == 0 && alpha(finished, 0.02) == 0)
        }
        try await panel.prepare(mode: "dragon", message: "Welcome", pinFirstFrame: false, reveal: .room)
        let room = try await frame("renderTransition(1)")
        precondition(panel.isOpaque && alpha(room, 0.5) == 1)
        try await panel.prepare(mode: "terminal", message: "Welcome", pinFirstFrame: false, reveal: .desktop)
        let terminal = try await frame("renderTransition(.9)")
        precondition(panel.isOpaque && alpha(terminal, 0.5) == 1)
        print("\(screen.localizedName): identical closed door, transparent opening and exit, room and terminal opaque")
    }
}
