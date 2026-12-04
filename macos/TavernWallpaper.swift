import AppKit
import CryptoKit
import WebKit

// The system owns the lock background. Keep the door as its wallpaper and
// draw the room only on the ordinary desktop, beneath Finder's icons.
@MainActor
final class RoomWindow: NSPanel, WKNavigationDelegate {
    let original: URL
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    override func constrainFrameRect(_ rect: NSRect, to screen: NSScreen?) -> NSRect { rect }

    init?(screen: NSScreen, original: URL, assets: URL) {
        guard let image = NSImage(contentsOf: original)?.cgImage(forProposedRect: nil, context: nil, hints: nil)
        else { return nil }
        self.original = original
        super.init(contentRect: screen.frame, styleMask: [.borderless, .nonactivatingPanel],
                   backing: .buffered, defer: false)
        isReleasedWhenClosed = false
        isRestorable = false
        hidesOnDeactivate = false
        ignoresMouseEvents = true
        hasShadow = false
        animationBehavior = .none
        collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
        level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) - 1)
        let view = NSView(frame: NSRect(origin: .zero, size: screen.frame.size))
        view.wantsLayer = true
        view.layer?.contents = image
        view.layer?.contentsGravity = .resizeAspectFill
        view.layer?.masksToBounds = true
        contentView = view
        setFrame(screen.frame, display: false)

        // Keep the original painting visible until the local animation is ready,
        // and as a fallback if WebKit is interrupted.
        let page = WKWebView(frame: view.bounds)
        page.autoresizingMask = [.width, .height]
        page.alphaValue = 0
        page.navigationDelegate = self
        view.addSubview(page)
        page.loadFileURL(assets.appendingPathComponent("index.html"), allowingReadAccessTo: assets)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task {
            do {
                _ = try await webView.callAsyncJavaScript("return await showWallpaper(file)",
                    arguments: ["file": original.lastPathComponent], in: nil, contentWorld: .page)
                webView.alphaValue = 1
            } catch {
                NSLog("SaveScreen firelight: %@", error.localizedDescription)
            }
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.alphaValue = 0
        webView.reload()
    }
}

@MainActor
final class TavernWallpaper {
    private let project: URL
    private let assets: URL
    private let cache: URL
    private let workspace = NSWorkspace.shared
    private var rooms: [NSNumber: RoomWindow] = [:]
    private var monitor: Task<Void, Never>?
    private(set) var lastError: String?

    init(project: URL, assets: URL) {
        self.project = project
        self.assets = assets
        cache = URL.applicationSupportDirectory.appendingPathComponent("SaveScreen/LockArt")
    }

    var enabled: Bool {
        get { UserDefaults.standard.bool(forKey: "tavernLockWallpaper") }
        set {
            UserDefaults.standard.set(newValue, forKey: "tavernLockWallpaper")
            start()
        }
    }

    var exactSize: Bool {
        get { UserDefaults.standard.object(forKey: "exactLockSize") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "exactLockSize") }
    }

    var sidecarEnabled: Bool {
        get { UserDefaults.standard.bool(forKey: "sidecarGuestRoom") }
        set {
            UserDefaults.standard.set(newValue, forKey: "sidecarGuestRoom")
            start()
        }
    }

    // Assign the room only to an extended Sidecar display. Once assigned,
    // the regular wallpaper and transition code can identify it by filename.
    func updateSidecar() {
        let defaults = UserDefaults.standard
        let previousKey = "sidecarPreviousWallpaper"
        let room = project.appendingPathComponent("wallpapers/travelers-inn")
            .appendingPathComponent(UnlockTransition.guestRoom)
        for screen in NSScreen.screens where screen.localizedName.localizedCaseInsensitiveContains("Sidecar") {
            guard let id = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber,
                  CGDisplayIsInMirrorSet(id.uint32Value) == 0,
                  let current = workspace.desktopImageURL(for: screen) else { continue }
            let assigned = original(for: current)?.path == room.path
            let previous = defaults.url(forKey: previousKey)
            do {
                if sidecarEnabled && !assigned {
                    if UnlockTransition.aerialRoom(screen) != nil { continue }
                    // Reapply after a reconnect, but respect a manually selected replacement.
                    guard previous == nil || previous?.path == current.path,
                          FileManager.default.fileExists(atPath: room.path) else { continue }
                    defaults.set(current, forKey: previousKey)
                    try workspace.setDesktopImageURL(room, for: screen, options: workspace.desktopImageOptions(for: screen) ?? [:])
                } else if !sidecarEnabled && assigned, let previous {
                    try select(previous, original: room, current: current, on: screen)
                    rooms.removeValue(forKey: id)?.close()
                    defaults.removeObject(forKey: previousKey)
                }
            } catch { report(error) }
        }
    }

    func start() {
        monitor?.cancel()
        lastError = nil
        updateSidecar()
        monitor = Task { [weak self] in
            while !Task.isCancelled {
                await self?.refresh()
                try? await Task.sleep(for: .seconds(3))
            }
        }
    }

    // Mirror the collection and room names in the cache. Even after a crash,
    // the selected file identifies its original without relying on screen order.
    private func original(for url: URL) -> URL? {
        let file = url.standardizedFileURL
        let parent = file.deletingLastPathComponent()
        let wallpapers = project.appendingPathComponent("wallpapers")
        let collection: String
        if parent.deletingLastPathComponent().path == wallpapers.path {
            collection = parent.lastPathComponent
        } else if ["a", "b"].contains(parent.lastPathComponent),
                  parent.deletingLastPathComponent().deletingLastPathComponent().path == cache.path {
            collection = parent.deletingLastPathComponent().lastPathComponent
        } else {
            return nil
        }
        guard UnlockTransition.rooms.contains(file.lastPathComponent) else { return nil }
        let original = wallpapers.appendingPathComponent(collection).appendingPathComponent(file.lastPathComponent)
        return FileManager.default.fileExists(atPath: original.path) ? original : nil
    }

    private func select(_ file: URL, original: URL, current: URL, on screen: NSScreen) throws {
        let defaults = UserDefaults.standard
        let key = "roomLayout:" + original.path
        let saved = defaults.dictionary(forKey: key)
        // Only the generated, native-size 1x door can be displayed without
        // scaling. Preserve the room's layout across restarts and slot changes.
        let native = exactSize && file.path != original.path && screen.backingScaleFactor == 1
        let changed = current.path != file.path
        guard changed || native != (saved != nil) else { return }
        var options = workspace.desktopImageOptions(for: screen) ?? [:]
        if native {
            if saved == nil || current.path == original.path {
                var layout: [String: Any] = [:]
                layout["scaling"] = options[.imageScaling]
                layout["clip"] = options[.allowClipping]
                defaults.set(layout, forKey: key)
            }
            options[.imageScaling] = NSNumber(value: NSImageScaling.scaleNone.rawValue)
            options[.allowClipping] = false
        } else if let saved {
            options[.imageScaling] = saved["scaling"]
            options[.allowClipping] = saved["clip"]
        }
        do {
            try workspace.setDesktopImageURL(file, for: screen, options: options)
        } catch {
            if saved == nil { defaults.removeObject(forKey: key) }
            throw error
        }
        if !native { defaults.removeObject(forKey: key) }
    }

    func restore() {
        monitor?.cancel()
        monitor = nil
        restoreDesktop()
    }

    private func report(_ error: Error) {
        lastError = error.localizedDescription
        NSLog("SaveScreen wallpaper: %@", error.localizedDescription)
    }

    private func refresh() async {
        guard !Task.isCancelled else { return }
        let mode = try? String(contentsOf: project.appendingPathComponent("versions/active"), encoding: .utf8)
        // Room firelight belongs to the desktop, independently of whether
        // the lock wallpaper is currently replaced by the tavern door.
        let showDoor = enabled && mode?.trimmingCharacters(in: .whitespacesAndNewlines) != "terminal"
        let message = try? String(contentsOf: project.appendingPathComponent("public/message.txt"), encoding: .utf8)
        var active = Set<NSNumber>()
        lastError = nil
        if !showDoor { restoreWallpapers() }
        for screen in NSScreen.screens {
            guard !Task.isCancelled else { return }
            let current = workspace.desktopImageURL(for: screen)
            let selected = current.flatMap { original(for: $0) }
            let remembered = UnlockTransition.aerialRoom(screen, remembering: selected?.lastPathComponent)
            guard let original = selected ?? remembered.map({
                project.appendingPathComponent("wallpapers/travelers-inn").appendingPathComponent($0)
            }) else { continue }
            guard let id = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber else { continue }
            active.insert(id)
            do {
                if rooms[id]?.original != original || rooms[id]?.frame != screen.frame {
                    guard let window = RoomWindow(screen: screen, original: original, assets: assets) else {
                        throw CocoaError(.fileReadCorruptFile)
                    }
                    window.orderFrontRegardless()
                    window.displayIfNeeded()
                    rooms.updateValue(window, forKey: id)?.close()
                }
                // Only manage the native wallpaper while it is still a SaveScreen image.
                guard selected != nil, let current, showDoor, let message else { continue }
                let door = try await artwork(screen: screen, current: current, original: original, message: message)
                try Task.checkCancellation()
                // Respect a manual wallpaper change made while WebKit was drawing.
                guard workspace.desktopImageURL(for: screen)?.path == current.path else { continue }
                try select(door, original: original, current: current, on: screen)
            } catch is CancellationError { return }
            catch { report(error) }
        }
        guard !Task.isCancelled else { return }
        for id in Set(rooms.keys).subtracting(active) { rooms.removeValue(forKey: id)?.close() }
    }

    private func restoreWallpapers() {
        for screen in NSScreen.screens {
            guard let current = workspace.desktopImageURL(for: screen),
                  let original = original(for: current), current.path != original.path else { continue }
            do { try select(original, original: original, current: current, on: screen) }
            catch { report(error) }
        }
    }

    private func restoreDesktop() {
        restoreWallpapers()
        rooms.values.forEach { $0.close() }
        rooms.removeAll()
    }

    private func artwork(screen: NSScreen, current: URL, original: URL, message: String) async throws -> URL {
        let room = original.lastPathComponent
        let collection = original.deletingLastPathComponent().lastPathComponent
        let input = "door-v1|\(screen.frame.size)|\(screen.backingScaleFactor)|\(message)"
        let stamp = Data(SHA256.hash(data: Data(input.utf8)))
        let folder = cache.appendingPathComponent(collection)
        // Alternate filenames so macOS notices a new image without accumulating
        // an unbounded history of the user's messages.
        for slot in ["a", "b"] {
            let file = folder.appendingPathComponent(slot).appendingPathComponent(room)
            if FileManager.default.fileExists(atPath: file.path),
               (try? Data(contentsOf: file.appendingPathExtension("stamp"))) == stamp { return file }
        }
        let slot = current.deletingLastPathComponent().lastPathComponent == "a" ? "b" : "a"
        let directory = folder.appendingPathComponent(slot)
        let file = directory.appendingPathComponent(room)
        let png = try await TransitionPanel.doorPNG(screen: screen, room: room, assets: assets, message: message)
        try Task.checkCancellation()
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
        try png.write(to: file, options: .atomic)
        try stamp.write(to: file.appendingPathExtension("stamp"), options: .atomic)
        return file
    }
}
