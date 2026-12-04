import AppKit
import QuartzCore
import WebKit

enum LockTransitionStyle: String, CaseIterable {
    case cinema = "Cinematic Fade"
    case zoom = "Zoom Compensation"
    case direct = "Direct"
}

enum DoorReveal: String, CaseIterable {
    case room = "Tavern Interior"
    case desktop = "Live Desktop"
}

struct UnlockZoom {
    static let calibrated = UnlockZoom(initialPercent: 92, durationMS: 220, offsetMS: 0)
    var initialPercent: Int
    var durationMS: Int
    var offsetMS: Int

    // Normalized samples of the incoming sign width in the slow-motion clip.
    // Invert the measured scale, not the amount of zoom (1 / .92, not 1.08).
    static let samples: [(time: Double, width: Double)] = [
        (0, 0.920), (0.10, 0.924), (0.20, 0.946), (0.32, 0.962),
        (0.46, 0.976), (0.60, 0.989), (0.74, 0.994), (0.88, 0.998), (1, 1)
    ]

    var scales: [Double] {
        let shrink = (1 - Double(initialPercent) / 100) / (1 - Self.samples[0].width)
        return Self.samples.map { 1 / (1 - (1 - $0.width) * shrink) }
    }
}

@MainActor
final class TransitionPanel: NSPanel, WKNavigationDelegate {
    // underPageBackgroundColor alone leaves WebKit's white page backing in place.
    // The macOS drawsBackground key is not public API. Keep the painted room
    // available if WebKit no longer supports the setter.
    static let supportsDesktop = WKWebView.instancesRespond(to: NSSelectorFromString("_setDrawsBackground:"))

    let page = WKWebView()
    private let room: String
    private let assets: URL
    private(set) var ready = false
    private var still: NSImageView?
    private(set) var liveFrameReady = false
    private(set) var zoomLayer: CALayer?
    private(set) var darkLayer: CALayer?

    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }

    init(screen: NSScreen, room: String, assets: URL) {
        self.room = room
        self.assets = assets
        super.init(contentRect: screen.frame, styleMask: [.borderless, .nonactivatingPanel],
                   backing: .buffered, defer: false)
        isReleasedWhenClosed = false
        hidesOnDeactivate = false
        ignoresMouseEvents = true
        hasShadow = false
        animationBehavior = .none
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle, .stationary]
        level = .statusBar
        backgroundColor = .black
        if Self.supportsDesktop {
            page.underPageBackgroundColor = .clear
            page.setValue(false, forKey: "drawsBackground")
        }
        setFrame(screen.frame, display: false)
        page.navigationDelegate = self
        let container = NSView(frame: NSRect(origin: .zero, size: screen.frame.size))
        page.frame = container.bounds
        page.autoresizingMask = [.width, .height]
        container.addSubview(page)
        contentView = container
        loadScene()
    }

    private func loadScene() {
        ready = false
        page.loadFileURL(assets.appendingPathComponent("index.html"), allowingReadAccessTo: assets)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task {
            do {
                _ = try await page.callAsyncJavaScript("return await warm(file)", arguments: ["file": room],
                                                     in: nil, contentWorld: .page)
                ready = true
            } catch {
                NSLog("SaveScreen artwork: %@", error.localizedDescription)
            }
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        orderOut(nil)
        loadScene()
    }

    private func setScene(mode: String, message: String, reveal: DoorReveal = .room, still: Bool = false) async throws {
        let desktop = mode == "dragon" && reveal == .desktop && Self.supportsDesktop
        isOpaque = !desktop
        backgroundColor = desktop ? .clear : .black
        _ = try await page.callAsyncJavaScript("return prepare(mode, message, desktop, still)",
            arguments: ["mode": mode, "message": message, "desktop": desktop, "still": still],
            in: nil, contentWorld: .page)
    }

    private func firstFrame() async throws -> NSImage {
        let config = WKSnapshotConfiguration()
        config.afterScreenUpdates = true
        return try await page.takeSnapshot(configuration: config)
    }

    // Use a separate, never-ordered panel so editing the message cannot reset
    // an in-progress animation or alter the frame staged behind the lock screen.
    static func doorPNG(screen: NSScreen, room: String, assets: URL, message: String) async throws -> Data {
        let renderer = TransitionPanel(screen: screen, room: room, assets: assets)
        defer { renderer.close() }
        let deadline = ContinuousClock.now + .seconds(8)
        while !renderer.ready {
            guard ContinuousClock.now < deadline else { throw URLError(.timedOut) }
            try await Task.sleep(for: .milliseconds(30))
        }
        try await renderer.setScene(mode: "dragon", message: message, still: true)
        let frame = try await renderer.firstFrame()
        guard let bitmap = frame.cgImage(forProposedRect: nil, context: nil, hints: nil),
              let png = NSBitmapImageRep(cgImage: bitmap).representation(using: .png, properties: [:])
        else { throw CocoaError(.fileWriteUnknown) }
        return png
    }

    func prepare(mode: String, message: String, pinFirstFrame: Bool, cinemaPreview: Bool = false,
                 reveal: DoorReveal = .room) async throws {
        try await setScene(mode: mode, message: message, reveal: reveal)
        if cinemaPreview { _ = try await page.evaluateJavaScript("beginCinema(true)") }
        guard pinFirstFrame else { return }
        // WebKit can suspend compositing behind a saver. Keep the actual first
        // frame in AppKit until the live page has painted again on every display.
        let image = try await firstFrame()
        try Task.checkCancellation()
        let cover = NSImageView(frame: page.frame)
        cover.image = image
        cover.wantsLayer = true
        cover.imageScaling = image.size == page.bounds.size ? .scaleNone : .scaleAxesIndependently
        cover.autoresizingMask = [.width, .height]
        contentView?.addSubview(cover)
        still = cover
    }

    func stageDarkFrame() {
        guard darkLayer == nil, let host = still?.layer else { return }
        // Let macOS fade the sharp lock wallpaper into a featureless frame.
        // Its temporary desktop scaling cannot duplicate the lettering.
        let layer = CALayer()
        layer.frame = host.bounds
        layer.backgroundColor = NSColor(srgbRed: 12/255, green: 7/255, blue: 5/255, alpha: 1).cgColor
        host.addSublayer(layer)
        darkLayer = layer
    }

    func stageZoom(_ zoom: UnlockZoom) {
        guard let still, let host = still.layer,
              let image = still.image?.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return }
        // Scale only the incoming artwork, about the display center. Never
        // resize the window, the system wallpaper or the WebKit viewport.
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        let layer = zoomLayer ?? CALayer()
        layer.removeAllAnimations()
        layer.transform = CATransform3DIdentity
        layer.frame = host.bounds
        layer.contents = image
        layer.contentsScale = backingScaleFactor
        layer.magnificationFilter = .linear
        host.masksToBounds = true
        if layer.superlayer == nil { host.addSublayer(layer) }
        let scale = zoom.scales[0]
        layer.transform = CATransform3DMakeScale(scale, scale, 1)
        zoomLayer = layer
        CATransaction.commit()
    }

    func runZoom(_ zoom: UnlockZoom, startingAt start: CFTimeInterval) {
        guard let layer = zoomLayer else { return }
        let animation = CAKeyframeAnimation(keyPath: "transform.scale")
        animation.values = zoom.scales
        animation.keyTimes = UnlockZoom.samples.map { NSNumber(value: $0.time) }
        animation.duration = Double(zoom.durationMS) / 1000
        animation.beginTime = layer.convertTime(start, from: nil)
        animation.fillMode = .backwards
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        layer.transform = CATransform3DIdentity
        layer.add(animation, forKey: "unlockZoom")
        CATransaction.commit()
    }

    func waitForLiveFrame(cinema: Bool, duration: Double) {
        guard let still else { return }
        Task { [weak still] in
            let painted = try? await page.callAsyncJavaScript("""
                if (cinema) beginCinema(fromDoor);
                armTransition(duration);
                return new Promise(resolve => requestAnimationFrame(() =>
                    requestAnimationFrame(() => resolve(true))));
                """, arguments: ["cinema": cinema, "fromDoor": darkLayer == nil, "duration": duration * 1000],
                in: nil, contentWorld: .page)
            guard let still, self.still === still else { return }
            liveFrameReady = painted as? Bool == true
        }
    }

    func blendFirstFrame(_ fraction: Double) {
        guard let still else { return }
        if fraction >= 1 {
            releaseFirstFrame()
        } else {
            still.alphaValue = 1 - fraction * fraction * (3 - 2 * fraction)
        }
    }

    func releaseFirstFrame() {
        darkLayer?.removeFromSuperlayer()
        darkLayer = nil
        zoomLayer?.removeFromSuperlayer()
        zoomLayer = nil
        still?.removeFromSuperview()
        still = nil
        liveFrameReady = false
    }

    func playScene(start: Date, duration: Double) {
        page.evaluateJavaScript("playTransition(\(start.timeIntervalSince1970 * 1000), \(duration * 1000))") {
            _, error in
            if let error { NSLog("SaveScreen playback: %@", error.localizedDescription) }
        }
    }
}

@MainActor
final class UnlockTransition: NSObject {
    static let guestRoom = "04-ipad-guestroom.png"
    static let rooms = ["01-left-hearth.png", "02-center-taproom.png", "03-right-gallery.png", guestRoom]

    // A wallpaper extension may not expose an image URL. Remember the actual
    // room per display, independently of screen order and the active Space.
    static func aerialRoom(_ screen: NSScreen, remembering name: String? = nil) -> String? {
        let defaults = UserDefaults.standard
        guard defaults.bool(forKey: "aerialMovieSync"),
              let id = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber,
              let uuid = CGDisplayCreateUUIDFromDisplayID(id.uint32Value)?.takeRetainedValue() else { return nil }
        let key = "aerialRoom:" + (CFUUIDCreateString(nil, uuid) as String)
        if let name, rooms.contains(name), defaults.string(forKey: key) != name {
            defaults.set(name, forKey: key)
        }
        if let saved = defaults.string(forKey: key), rooms.contains(saved) { return saved }
        if defaults.bool(forKey: "sidecarGuestRoom"), screen.localizedName.localizedCaseInsensitiveContains("Sidecar") {
            return guestRoom
        }
        return nil
    }
    private let defaults = UserDefaults.standard
    private let assets: URL
    private let project: URL
    private var panels: [TransitionPanel] = []
    private var playback: Task<Void, Never>?
    private var generation = 0
    private var layout: [String] = []
    private enum Phase {
        case idle, preparing, staged(String), revealing, playing
    }
    private var phase: Phase = .idle
    private var coverCheck: Task<Void, Never>?
    private var confirmedCovered = false
    private var screenLocked = false
    private var stagedZoom: UnlockZoom?
    private var zoomEnd: CFTimeInterval?
    private enum SaverState { case inactive, running, stopping }
    private var saver: SaverState = .inactive

    private var awaitingUnlock: Bool {
        switch phase {
        case .preparing, .staged: return true
        case .idle, .revealing, .playing: return false
        }
    }

    // Opt in separately so turning on Reduce Motion still suppresses automatic
    // playback by default. The exception only applies to SaveScreen.
    var playWithReducedMotion: Bool {
        get { defaults.bool(forKey: "playWithReducedMotion") }
        set { defaults.set(newValue, forKey: "playWithReducedMotion") }
    }

    var holdNextUnlock: Bool {
        get { defaults.bool(forKey: "holdNextUnlock") }
        set { defaults.set(newValue, forKey: "holdNextUnlock") }
    }

    var style: LockTransitionStyle {
        get { LockTransitionStyle(rawValue: defaults.string(forKey: "lockTransitionStyle") ?? "") ?? .cinema }
        set { defaults.set(newValue.rawValue, forKey: "lockTransitionStyle") }
    }

    var doorReveal: DoorReveal {
        get {
            guard TransitionPanel.supportsDesktop else { return .room }
            return DoorReveal(rawValue: defaults.string(forKey: "doorReveal") ?? "") ?? .desktop
        }
        set { defaults.set(newValue.rawValue, forKey: "doorReveal") }
    }

    var zoom: UnlockZoom {
        get {
            UnlockZoom(initialPercent: min(99, max(85, defaults.integer(forKey: "unlockInitialPercent"))),
                       durationMS: min(500, max(100, defaults.integer(forKey: "unlockZoomDurationMS"))),
                       offsetMS: min(150, max(-200, defaults.integer(forKey: "unlockZoomOffsetMS"))))
        }
        set {
            defaults.set(newValue.initialPercent, forKey: "unlockInitialPercent")
            defaults.set(newValue.durationMS, forKey: "unlockZoomDurationMS")
            defaults.set(newValue.offsetMS, forKey: "unlockZoomOffsetMS")
        }
    }

    private var automaticPlayback: Bool {
        enabled && (playWithReducedMotion || !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
    }

    var enabled: Bool {
        get { defaults.bool(forKey: "unlockEnabled") }
        set {
            defaults.set(newValue, forKey: "unlockEnabled")
            if !newValue { stop() }
        }
    }

    var seconds: Double {
        get { min(3, max(1, defaults.double(forKey: "unlockSeconds"))) }
        set { defaults.set(newValue, forKey: "unlockSeconds") }
    }

    init(assets: URL, project: URL) {
        self.assets = assets
        self.project = project
        super.init()
        let preset = UnlockZoom.calibrated
        defaults.register(defaults: ["unlockEnabled": true, "unlockSeconds": 1.8,
                                     "unlockInitialPercent": preset.initialPercent,
                                     "unlockZoomDurationMS": preset.durationMS, "unlockZoomOffsetMS": preset.offsetMS])
    }

    func start() {
        // These notifications are visual cues only, never proof of identity.
        // Do not substitute a wake event: the login screen may still be visible.
        let distributed = DistributedNotificationCenter.default()
        distributed.addObserver(self, selector: #selector(unlocked(_:)), name: .init("com.apple.screenIsUnlocked"),
                                object: nil, suspensionBehavior: .deliverImmediately)
        distributed.addObserver(self, selector: #selector(locked(_:)), name: .init("com.apple.screenIsLocked"),
                                object: nil, suspensionBehavior: .deliverImmediately)
        distributed.addObserver(self, selector: #selector(saverStarted(_:)), name: .init("com.apple.screensaver.didstart"),
                                object: nil, suspensionBehavior: .deliverImmediately)
        for name in ["com.apple.screensaver.willstop", "com.apple.screensaver.didstop"] {
            distributed.addObserver(self, selector: #selector(saverStopped(_:)), name: .init(name),
                                    object: nil, suspensionBehavior: .deliverImmediately)
        }
        let workspace = NSWorkspace.shared.notificationCenter
        for name in [NSWorkspace.screensDidSleepNotification, NSWorkspace.sessionDidResignActiveNotification] {
            workspace.addObserver(self, selector: #selector(interrupted(_:)), name: name, object: nil)
        }
        NotificationCenter.default.addObserver(self, selector: #selector(displaysChanged(_:)),
            name: NSApplication.didChangeScreenParametersNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(visibilityChanged(_:)),
            name: NSWindow.didChangeOcclusionStateNotification, object: nil)
        refreshScreens()
    }

    @objc private func displaysChanged(_ notification: Notification) { refreshScreens() }
    @objc private func locked(_ notification: Notification) { screenDidLock() }
    @objc private func unlocked(_ notification: Notification) { screenDidUnlock() }

    @objc private func saverStarted(_ notification: Notification) {
        guard notification.object as? String != "runFromPref" else { return }
        saverDidStart()
    }

    @objc private func saverStopped(_ notification: Notification) { saverWillStop() }

    func saverDidStart() {
        saver = .running
        NSLog("SaveScreen: saver started")
        stageForUnlock()
    }

    func saverWillStop() {
        guard saver == .running else { return }
        NSLog("SaveScreen: saver stopping, locked=\(screenLocked)")
        // Stopping a saver can expose the password prompt, not the desktop.
        if screenLocked {
            saver = .stopping
            if case .preparing = phase { stop() }
        } else {
            saver = .inactive
            resumeAfterUnlock()
        }
    }

    func screenDidLock() {
        screenLocked = true
        // A saver can already have staged its sharp frame before macOS locks.
        if case .staged("dragon") = phase { stageLockFrame() }
        stageForUnlock()
    }

    func screenDidUnlock() {
        screenLocked = false
        saver = .inactive
        NSLog("SaveScreen: unlocked")
        resumeAfterUnlock()
    }

    @objc private func interrupted(_ notification: Notification) {
        // Sleeping displays must not discard the closed doors behind the lock screen.
        if !awaitingUnlock { stop() }
    }

    private var covered: Bool {
        panels.allSatisfy { !$0.occlusionState.contains(.visible) }
    }

    private func stageLockFrame() {
        switch style {
        case .cinema:
            panels.forEach { $0.stageDarkFrame() }
        case .zoom:
            stageZoom()
        case .direct:
            break
        }
    }

    private func stageZoom() {
        let settings = zoom
        stagedZoom = settings
        zoomEnd = nil
        panels.forEach { $0.stageZoom(settings) }
    }

    private func startZoom() {
        guard let settings = stagedZoom, zoomEnd == nil else { return }
        NSLog("SaveScreen: starting zoom correction")
        let start = CACurrentMediaTime() + Double(settings.offsetMS) / 1000
        zoomEnd = start + Double(settings.durationMS) / 1000
        panels.forEach { $0.runZoom(settings, startingAt: start) }
    }

    private func confirmCoverage() {
        guard coverCheck == nil else { return }
        // AppKit can deliver the first visible notification late if the main
        // thread is busy ordering displays. Check again on a later run-loop turn.
        coverCheck = Task { [weak self] in
            do { try await Task.sleep(for: .milliseconds(200)) } catch { return }
            guard let self, case .staged = phase, covered else { return }
            confirmedCovered = true
            if screenLocked && zoomEnd != nil { stageZoom() }
        }
    }

    @objc private func visibilityChanged(_ notification: Notification) {
        guard case .staged = phase, notification.object is TransitionPanel else { return }
        if covered {
            confirmCoverage()
        } else {
            coverCheck?.cancel()
            coverCheck = nil
            guard confirmedCovered else { return }
            confirmedCovered = false
            // Visibility can precede the unlock notification. Only correct the
            // still here; the doors themselves still wait for unlock.
            startZoom()
            // A missed unlock notification must not leave the still frame over
            // the user's work. Visibility alone never starts the animation.
            let token = generation
            Task { [weak self] in
                try? await Task.sleep(for: .seconds(3))
                guard let self, generation == token, case .staged = phase, !covered else { return }
                stop()
            }
        }
    }

    private func refreshScreens() {
        let rooms = Self.rooms
        let screens = NSScreen.screens.sorted { $0.frame.minX < $1.frame.minX }
        let matches = screens.compactMap { screen -> (NSScreen, String)? in
            if let name = NSWorkspace.shared.desktopImageURL(for: screen)?.lastPathComponent,
               rooms.contains(name) { return (screen, name) }
            return Self.aerialRoom(screen).map { (screen, $0) }
        }
        // An extra display (e.g. Sidecar) must not displace the right-hand room.
        let firstWide = screens.first { $0.frame.width >= $0.frame.height }
        let targets = matches.isEmpty ? screens.map { screen in
            let index = screen.frame.width < screen.frame.height ? 0 : (screen == firstWide ? 1 : 2)
            return (screen, rooms[index])
        } : matches
        let next = targets.map { "\($0.0.frame) \($0.0.backingScaleFactor) \($0.1)" }
        guard next != layout else { return }
        let restage = awaitingUnlock && automaticPlayback && saver != .stopping
        stop()
        panels.forEach { $0.close() }
        layout = next
        panels = targets.map { TransitionPanel(screen: $0.0, room: $0.1, assets: assets) }
        if restage { prepare(waitForUnlock: true) }
    }

    private func stageForUnlock() {
        guard automaticPlayback, !awaitingUnlock, saver != .stopping else { return }
        refreshScreens()
        prepare(waitForUnlock: true)
    }

    private func resumeAfterUnlock() {
        guard awaitingUnlock else { return }
        // Never bring a new window forward after the desktop has appeared.
        // If preparation lost the race, skip this unlock instead.
        guard automaticPlayback, case let .staged(mode) = phase,
              panels.allSatisfy({ $0.ready && $0.isVisible }) else {
            stop()
            return
        }
        playback?.cancel()
        phase = .revealing
        startZoom()
        let cinema = mode == "dragon" && style == .cinema
        let blend = mode == "terminal" ? 0.0 : 0.06
        let duration = seconds - blend
        // Overlap WebKit wake-up with the native desktop zoom. Reveal the
        // first sliver of light only after the desktop has settled.
        let revealAt = panels.contains(where: { $0.darkLayer != nil })
            ? CACurrentMediaTime() + 0.23 : (zoomEnd ?? 0)
        let token = generation
        playback = Task {
            // Unlock and saver-stop can arrive in either order. Do not advance
            // the clock behind the saver, or remove the still while WebKit wakes.
            let deadline = ContinuousClock.now + .seconds(2)
            var requested = false
            while generation == token && !Task.isCancelled {
                guard ContinuousClock.now < deadline else {
                    NSLog("SaveScreen: display or live frame timed out")
                    stop()
                    return
                }
                if panels.allSatisfy({ $0.occlusionState.contains(.visible) }) {
                    if !requested {
                        panels.forEach { $0.waitForLiveFrame(cinema: cinema, duration: duration) }
                        requested = true
                    }
                    if panels.allSatisfy(\.liveFrameReady), CACurrentMediaTime() >= revealAt {
                        // Diagnostic: keep the native still completely opaque.
                        // No WebKit motion, fade or camera change during this hold.
                        if holdNextUnlock {
                            holdNextUnlock = false
                            try? await Task.sleep(for: .seconds(2))
                            guard generation == token, !Task.isCancelled else { return }
                        }
                        NSLog("SaveScreen: all displays ready, starting transition")
                        animate(mode: mode, duration: duration, blend: blend)
                        return
                    }
                }
                try? await Task.sleep(for: .milliseconds(12))
            }
        }
    }

    func stop() {
        phase = .idle
        coverCheck?.cancel()
        coverCheck = nil
        confirmedCovered = false
        stagedZoom = nil
        zoomEnd = nil
        generation += 1
        playback?.cancel()
        playback = nil
        for panel in panels {
            panel.orderOut(nil)
            panel.releaseFirstFrame()
            panel.page.evaluateJavaScript("window.stopScene?.()")
        }
    }

    func play(previewMessage: String? = nil, previewMode: String? = nil) {
        refreshScreens()
        prepare(waitForUnlock: false, previewMessage: previewMessage, previewMode: previewMode)
    }

    private func prepare(waitForUnlock: Bool, previewMessage: String? = nil, previewMode: String? = nil) {
        stop()
        guard !panels.isEmpty else { return }
        if waitForUnlock { phase = .preparing }
        let token = generation
        let selected = previewMode ?? read("versions/active").trimmingCharacters(in: .whitespacesAndNewlines)
        let mode = selected == "terminal" ? "terminal" : "dragon"
        let message = previewMessage ?? read("public/message.txt")
        let reveal = doorReveal
        playback = Task { [weak self] in
            guard let self else { return }
            do {
                let deadline = Date().addingTimeInterval(waitForUnlock ? 8 : 0.55)
                while panels.contains(where: { !$0.ready }) && Date() < deadline {
                    try await Task.sleep(for: .milliseconds(20))
                }
                try Task.checkCancellation()
                guard panels.allSatisfy(\.ready) else { stop(); return }
                let previewDuration = seconds
                for panel in panels {
                    try Task.checkCancellation()
                    try await panel.prepare(mode: mode, message: message, pinFirstFrame: waitForUnlock,
                                            cinemaPreview: !waitForUnlock && mode == "dragon" && style == .cinema,
                                            reveal: reveal)
                    if !waitForUnlock {
                        _ = try await panel.page.evaluateJavaScript("armTransition(\(previewDuration * 1000))")
                    }
                }
                try Task.checkCancellation()
                guard generation == token else { return }
                // Order these ordinary, non-key desktop panels while the OS
                // still owns the lock screen. Keep them in place until fade-out.
                if waitForUnlock && screenLocked && mode == "dragon" { stageLockFrame() }
                for panel in panels {
                    panel.alphaValue = 1
                    panel.orderFrontRegardless()
                    panel.displayIfNeeded()
                }
                if waitForUnlock {
                    phase = .staged(mode)
                    if covered { confirmCoverage() }
                    NSLog("SaveScreen: first frame staged on \(panels.count) displays")
                    try await Task.sleep(for: .seconds(12 * 60 * 60))
                    if generation == token { stop() }
                } else {
                    animate(mode: mode, duration: previewDuration, blend: nil)
                }
            } catch is CancellationError {
                return
            } catch {
                if generation == token { stop() }
                NSLog("SaveScreen transition: %@", error.localizedDescription)
            }
        }
    }

    private func animate(mode: String, duration: Double, blend: Double?) {
        playback?.cancel()
        phase = .playing
        let token = generation
        let fade = mode == "terminal" ? 0.26 : 0.14
        playback = Task {
            defer { if generation == token { stop() } }
            guard generation == token, !Task.isCancelled else { return }
            // Give every WebKit process the same deadline. Only the stationary
            // cover and final window fade need work on the AppKit main thread.
            let lead = blend ?? 0.06
            let start = CACurrentMediaTime() + lead
            let epoch = Date(timeIntervalSinceNow: lead)
            panels.forEach { $0.playScene(start: epoch, duration: duration) }
            do {
                if let blend {
                    while blend > 0 && CACurrentMediaTime() < start {
                        let fraction = 1 - (start - CACurrentMediaTime()) / blend
                        panels.forEach { $0.blendFirstFrame(max(0, fraction)) }
                        try await Task.sleep(for: .milliseconds(8))
                    }
                    panels.forEach { $0.releaseFirstFrame() }
                }
                let fadeAt = start + duration * (1 - fade)
                try await Task.sleep(for: .seconds(max(0, fadeAt - CACurrentMediaTime())))
                let remaining = max(0, start + duration - CACurrentMediaTime())
                await NSAnimationContext.runAnimationGroup { context in
                    context.duration = remaining
                    context.timingFunction = CAMediaTimingFunction(name: .linear)
                    panels.forEach { $0.animator().alphaValue = 0 }
                }
            } catch {
                return
            }
        }
    }

    private func read(_ path: String) -> String {
        (try? String(contentsOf: project.appendingPathComponent(path), encoding: .utf8)) ?? ""
    }
}
