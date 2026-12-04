// Interactive macOS smoke test. Shows transitions but never locks the Mac.
// swiftc -parse-as-library macos/UnlockTransition.swift tests/UnlockTransitionSmoke.swift -o /tmp/TestUnlock
// /tmp/TestUnlock "$HOME/Library/Application Support/SaveScreen/SaveScreen.app/Contents/Resources/Transition"
import AppKit
import QuartzCore
import WebKit

@main
struct UnlockTransitionSmoke {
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

    @MainActor private static func check() async throws {
        let lockOnly = CommandLine.arguments.count == 3 && CommandLine.arguments.last == "--lock-only"
        guard CommandLine.arguments.count == 2 || lockOnly else {
            print("Supply the transition assets directory and optionally --lock-only.")
            exit(2)
        }
        UserDefaults.standard.register(defaults: ["playWithReducedMotion": true])
        let transition = UnlockTransition(
            assets: URL(fileURLWithPath: CommandLine.arguments[1]),
            project: URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
        )
        transition.start()
        defer { transition.stop() }
        transition.zoom = UnlockZoom(initialPercent: 92, durationMS: 220, offsetMS: 0)
        for (sample, scale) in zip(UnlockZoom.samples, transition.zoom.scales) {
            precondition(abs(sample.width * scale - 1) < 0.00001)
        }
        let panels = NSApp.windows.compactMap { $0 as? TransitionPanel }
        precondition(!panels.isEmpty)
        for _ in 0..<100 {
            if panels.allSatisfy(\.ready) { break }
            try await Task.sleep(for: .milliseconds(50))
        }
        precondition(panels.allSatisfy(\.ready))

        // No lock, or an unlock that beats preparation, must never show a late overlay.
        transition.screenDidUnlock()
        transition.screenDidLock()
        transition.screenDidUnlock()
        transition.saverDidStart()
        transition.saverWillStop()
        transition.saverDidStart()
        transition.screenDidLock()
        transition.saverWillStop()
        try await Task.sleep(for: .milliseconds(600))
        precondition(panels.allSatisfy { !$0.isVisible })
        transition.screenDidUnlock()
        print("No late overlay after early unlock")

        let scenarios = ["saver only", "saver then lock", "unlock before saver stop", "lock only", "opt out"]
        for scenario in lockOnly ? ["lock only"] : scenarios {
            print("Testing \(scenario)")
            switch scenario {
            case "opt out": transition.style = .direct
            case "unlock before saver stop": transition.style = .zoom
            default: transition.style = .cinema
            }
            transition.zoom.offsetMS = scenario == "saver then lock" ? -30 : (scenario == "lock only" ? 30 : 0)
            if scenario == "unlock before saver stop" { transition.holdNextUnlock = true }
            if scenario == "lock only" { precondition(!transition.holdNextUnlock) }
            if scenario == "lock only" || scenario == "opt out" { transition.screenDidLock() }
            else { transition.saverDidStart() }
            try await checkPlayback(transition, panels, scenario)
        }
    }

    @MainActor private static func cover(_ panel: TransitionPanel) -> NSImageView? {
        panel.contentView?.subviews.compactMap { $0 as? NSImageView }.first
    }

    @MainActor private static func checkPlayback(_ transition: UnlockTransition,
                                                 _ panels: [TransitionPanel], _ scenario: String) async throws {
        for _ in 0..<300 {
            if panels.allSatisfy(\.isVisible) { break }
            try await Task.sleep(for: .milliseconds(20))
        }
        precondition(panels.allSatisfy { $0.isVisible && $0.ignoresMouseEvents && !$0.isKeyWindow })
        let windows = panels.map(\.windowNumber)
        let stills = panels.map { cover($0)! }
        for still in stills {
            let pixels = NSBitmapImageRep(data: still.image!.tiffRepresentation!)!
            var colors = Set<Int>()
            for y in stride(from: 0, to: pixels.pixelsHigh, by: 10) {
                for x in stride(from: 0, to: pixels.pixelsWide, by: 10) {
                    let color = pixels.colorAt(x: x, y: y)!.usingColorSpace(.deviceRGB)!
                    colors.insert(Int(color.greenComponent * 255))
                }
            }
            precondition(colors.count > 4, "Blank first frame")
        }
        for panel in panels {
            _ = try await panel.page.evaluateJavaScript("""
                window.restarted = false;
                for (const name of ['prepare', 'stopScene']) {
                    const original = window[name];
                    window[name] = (...args) => { window.restarted = true; return original(...args); };
                }
                true;
                """)
        }
        try await Task.sleep(for: .milliseconds(250))
        let dragon = try await panels[0].page.evaluateJavaScript("document.querySelector('#terminal').hidden") as? Bool
        if scenario == "saver then lock" || scenario == "unlock before saver stop" {
            precondition(panels.allSatisfy { $0.zoomLayer == nil })
            transition.screenDidLock()
        }
        let locked = scenario != "saver only"
        let correcting = dragon == true && locked && transition.style == .zoom
        let cinema = dragon == true && transition.style == .cinema
        precondition(panels.allSatisfy { ($0.zoomLayer != nil) == correcting })
        precondition(panels.allSatisfy { ($0.darkLayer != nil) == (cinema && locked) })
        if cinema && locked {
            precondition(panels.allSatisfy {
                $0.darkLayer?.backgroundColor?.alpha == 1 && $0.darkLayer?.frame == $0.page.bounds
            })
        }
        if correcting {
            for panel in panels {
                let layer = panel.zoomLayer!
                precondition(layer.bounds == panel.page.bounds && layer.contents != nil)
                precondition(layer.position == CGPoint(x: layer.bounds.midX, y: layer.bounds.midY))
                precondition(abs(layer.transform.m11 * 0.92 - 1) < 0.00001,
                             "Premature scale \(layer.transform.m11), animation: \(String(describing: layer.animationKeys()))")
            }
        }
        switch scenario {
        case "saver only":
            transition.saverWillStop()
        case "saver then lock":
            transition.saverWillStop()
            try await Task.sleep(for: .milliseconds(300))
            precondition(panels.enumerated().allSatisfy { cover($0.element) === stills[$0.offset] })
            transition.screenDidUnlock()
        case "unlock before saver stop":
            transition.screenDidUnlock()
            transition.saverWillStop()
        default:
            transition.screenDidUnlock()
        }
        transition.saverWillStop()
        transition.screenDidUnlock()
        if correcting {
            let animations = panels.map { $0.zoomLayer!.animation(forKey: "unlockZoom")! }
            precondition(animations.allSatisfy { $0.beginTime == animations[0].beginTime })
            try await Task.sleep(for: .milliseconds(100))
            let scales = panels.map { $0.zoomLayer!.presentation()!.transform.m11 }
            print("Mid-correction scales:", scales)
            precondition(scales.allSatisfy { $0 > 1 && $0 < 1.087 })
        }
        if scenario == "unlock before saver stop" {
            try await Task.sleep(for: .milliseconds(1700))
            precondition(!transition.holdNextUnlock)
            precondition(panels.enumerated().allSatisfy {
                cover($0.element) === stills[$0.offset] && stills[$0.offset].alphaValue == 1
            })
            print("One-shot hold kept all three native frames opaque")
        }
        if dragon == true {
            var blended = false
            for _ in 0..<160 {
                if stills.allSatisfy({ $0.alphaValue > 0 && $0.alphaValue < 1 }) {
                    blended = true
                    break
                }
                try await Task.sleep(for: .milliseconds(8))
            }
            precondition(blended, "Closed door disappeared without blending")
            if correcting {
                precondition(panels.allSatisfy { $0.zoomLayer?.presentation()?.transform.m11 == 1 })
            }
        }
        try await Task.sleep(for: .seconds(transition.seconds * 0.42))
        precondition(panels.map(\.windowNumber) == windows)
        for panel in panels {
            let cinematic = try await panel.page.evaluateJavaScript("!document.querySelector('#cinema').hidden") as? Bool
            precondition(cinematic == cinema && panel.darkLayer == nil)
            let moving = try await panel.page.evaluateJavaScript("""
                !window.restarted && (document.querySelector('#terminal').hidden
                    ? document.querySelector('.left .mount').getBoundingClientRect().x <
                      document.querySelector('.right .mount').getBoundingClientRect().x
                    : parseFloat(getComputedStyle(document.querySelector('.line')).opacity) < 1)
                """) as? Bool
            precondition(panel.isVisible && cover(panel) == nil && moving == true)
        }
        print("Continued on \(panels.count) staged displays without resetting the scene")
        try await Task.sleep(for: .seconds(transition.seconds))
        precondition(panels.allSatisfy { !$0.isVisible })
        print("All panels dismissed")
    }
}
