// Interactive test: temporarily changes the three tavern wallpapers, then
// restores them. Run with the installed wallpaper feature turned off.
import AppKit

@main
struct TavernWallpaperSmoke {
    struct Failure: Error { let reason: String }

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

    @MainActor static func check() async throws {
        let project = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
        let workspace = NSWorkspace.shared
        let screens = NSScreen.screens
        let originals = screens.map { workspace.desktopImageURL(for: $0) }
        func layout(_ screen: NSScreen) -> [Int] {
            let options = workspace.desktopImageOptions(for: screen) ?? [:]
            return [(options[.imageScaling] as? NSNumber)?.intValue ?? -1,
                    (options[.allowClipping] as? NSNumber)?.intValue ?? 0]
        }
        let originalLayouts = screens.map(layout)
        let artwork = project.appendingPathComponent("wallpapers").path + "/"
        let targets = originals.map { file in
            guard let file else { return false }
            return file.path.hasPrefix(artwork) && UnlockTransition.rooms.contains(file.lastPathComponent)
        }
        guard CommandLine.arguments.count == 2, targets.contains(true),
              !originals.contains(where: { $0?.path.contains("/SaveScreen/LockArt/") == true }) else {
            throw Failure(reason: "Supply assets and start with the original room wallpapers.")
        }
        let assets = URL(fileURLWithPath: CommandLine.arguments[1])
        let controller = TavernWallpaper(project: project, assets: assets)
        UserDefaults.standard.register(defaults: ["tavernLockWallpaper": true, "exactLockSize": true])
        controller.start()
        var failure: String?
        for _ in 0..<100 {
            if screens.indices.allSatisfy({ !targets[$0] || workspace.desktopImageURL(for: screens[$0]) != originals[$0] }) { break }
            try? await Task.sleep(for: .milliseconds(150))
        }
        try? await Task.sleep(for: .seconds(1))
        for i in screens.indices {
            let screen = screens[i]
            let file = workspace.desktopImageURL(for: screen)
            if !targets[i] {
                if file != originals[i] { failure = "Unexpected change to an unrelated display" }
                continue
            }
            if screen.backingScaleFactor == 1 && layout(screen) != [Int(NSImageScaling.scaleNone.rawValue), 0] {
                failure = "Door is not centered at actual size on \(screen.localizedName)"
            }
            guard let file, file.path.contains("/SaveScreen/LockArt/"),
                  file.lastPathComponent == originals[i]?.lastPathComponent,
                  let image = NSImage(contentsOf: file),
                  let rep = image.representations.first,
                  rep.pixelsWide == Int(screen.frame.width * screen.backingScaleFactor),
                  rep.pixelsHigh == Int(screen.frame.height * screen.backingScaleFactor),
                  NSApp.windows.contains(where: {
                      $0.frame == screen.frame && $0.isVisible && $0.ignoresMouseEvents &&
                      $0.level.rawValue < Int(CGWindowLevelForKey(.desktopIconWindow)) &&
                      $0.level.rawValue > Int(CGWindowLevelForKey(.desktopWindow)) &&
                      $0.contentView?.layer?.contents != nil
                  }) else {
                failure = controller.lastError ?? "Missing door or desktop layer on \(screen.localizedName)"
                continue
            }
            print("Door and room layer:", screen.localizedName, rep.pixelsWide, rep.pixelsHigh)
        }
        controller.restore()
        try? await Task.sleep(for: .seconds(1))
        guard screens.map({ workspace.desktopImageURL(for: $0) }) == originals,
              screens.map(layout) == originalLayouts else {
            throw Failure(reason: "Wallpaper restoration failed. Check the display settings.")
        }
        print("Verified all \(screens.count) original wallpaper paths and scaling settings after restoration")
        if let failure { throw Failure(reason: failure) }
    }
}
