import AppKit
import WebKit

@MainActor
final class MenuController: NSObject, NSApplicationDelegate, NSPopoverDelegate, WKNavigationDelegate {
    private let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    private let popup = NSPopover()
    private let editor = WKWebView()
    private let url = URL(string: "http://127.0.0.1:8765/control")!
    private var loaded = false
    private static let assets = Bundle.main.resourceURL!.appendingPathComponent("Transition")
    private static let project = URL(fileURLWithPath: Bundle.main.object(forInfoDictionaryKey: "SaveScreenProject") as! String)
    private let transition = UnlockTransition(assets: MenuController.assets, project: MenuController.project)
    private let wallpaper = TavernWallpaper(project: MenuController.project, assets: MenuController.assets)
    private let aerial = AerialSync(project: MenuController.project, assets: MenuController.assets)
    private let durationLabel = NSTextField(labelWithString: "")

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let button = item.button else { return }
        button.image = NSImage(systemSymbolName: "display", accessibilityDescription: "SaveScreen")
        button.toolTip = "SaveScreen"
        button.target = self
        button.action = #selector(toggle)
        button.sendAction(on: [.leftMouseUp, .rightMouseUp])

        wallpaper.start()
        aerial.start()
        transition.start()
        let content = NSViewController()
        let container = NSView(frame: NSRect(x: 0, y: 0, width: 432, height: 398))
        editor.frame = NSRect(x: 0, y: 46, width: 432, height: 352)
        editor.navigationDelegate = self
        container.addSubview(editor)
        addTransitionControls(to: container)
        content.view = container
        popup.contentViewController = content
        popup.contentSize = container.frame.size
        popup.behavior = .transient
        popup.delegate = self
    }

    func applicationWillTerminate(_ notification: Notification) {
        wallpaper.restore()
    }

    func applicationDidChangeScreenParameters(_ notification: Notification) {
        wallpaper.updateSidecar()
    }

    @objc private func toggleSidecar() {
        wallpaper.sidecarEnabled.toggle()
    }

    @objc private func toggleWallpaper() {
        wallpaper.enabled.toggle()
    }

    @objc private func toggleAerial() {
        do {
            try aerial.setEnabled(!aerial.enabled)
            wallpaper.start()
        } catch {
            NSAlert(error: error).runModal()
        }
    }

    @objc private func retryAerial() { aerial.start() }

    @objc private func toggleExactSize() {
        wallpaper.exactSize.toggle()
    }

    @objc private func toggleReducedMotionPlayback() {
        transition.playWithReducedMotion.toggle()
    }

    @objc private func toggleUnlockHold() {
        transition.holdNextUnlock.toggle()
    }

    private func addTransitionControls(to container: NSView) {
        let toggle = NSSwitch()
        toggle.state = transition.enabled ? .on : .off
        toggle.target = self
        toggle.action = #selector(changeEnabled)
        toggle.setAccessibilityLabel("Unlock animation")
        toggle.toolTip = "Play after unlocking. Right-click SaveScreen for motion options."
        let slider = NSSlider(value: transition.seconds, minValue: 1, maxValue: 3,
                              target: self, action: #selector(changeDuration))
        slider.setAccessibilityLabel("Animation duration in seconds")
        slider.toolTip = "Animation duration"
        slider.isContinuous = true
        durationLabel.font = .monospacedDigitSystemFont(ofSize: 12, weight: .regular)
        durationLabel.widthAnchor.constraint(equalToConstant: 40).isActive = true
        changeDuration(slider)
        let preview = NSButton(title: "Preview", target: self, action: #selector(preview))
        preview.image = NSImage(systemSymbolName: "play.fill", accessibilityDescription: nil)
        preview.imagePosition = .imageLeading
        preview.toolTip = "Preview the selected style on your displays"
        let row = NSStackView(views: [NSTextField(labelWithString: "Unlock"), toggle, slider, durationLabel, preview])
        row.spacing = 12
        row.appearance = NSAppearance(named: .darkAqua)
        row.translatesAutoresizingMaskIntoConstraints = false
        container.wantsLayer = true
        container.layer?.backgroundColor = NSColor(white: 0.075, alpha: 1).cgColor
        container.addSubview(row)
        NSLayoutConstraint.activate([
            row.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 16),
            row.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -16),
            row.bottomAnchor.constraint(equalTo: container.bottomAnchor, constant: -9),
            row.heightAnchor.constraint(equalToConstant: 28)
        ])
    }

    @objc private func changeEnabled(_ sender: NSSwitch) {
        transition.enabled = sender.state == .on
    }

    @objc private func changeDuration(_ sender: NSSlider) {
        transition.seconds = (sender.doubleValue * 10).rounded() / 10
        durationLabel.stringValue = String(format: "%.1f s", transition.seconds)
    }

    @objc private func preview() {
        editor.evaluateJavaScript("[document.body.dataset.version, document.querySelector('textarea')?.value]") {
            [weak self] result, _ in
            guard let self else { return }
            let values = result as? [String]
            popup.performClose(nil)
            transition.play(previewMessage: values?.last, previewMode: values?.first)
        }
    }

    @objc private func toggle(_ button: NSStatusBarButton) {
        transition.stop()
        if NSApp.currentEvent?.type == .rightMouseUp {
            let menu = NSMenu()
            let sidecar = menu.addItem(withTitle: "iPad Guest Room", action: #selector(toggleSidecar), keyEquivalent: "")
            sidecar.target = self
            sidecar.state = wallpaper.sidecarEnabled ? .on : .off
            sidecar.toolTip = "Use the guest room on an extended Sidecar display. Turn off to restore its previous wallpaper."
            let lock = menu.addItem(withTitle: "Tavern Lock Background", action: #selector(toggleWallpaper), keyEquivalent: "")
            lock.target = self
            lock.state = wallpaper.enabled ? .on : .off
            lock.toolTip = "Use the door as the system wallpaper and show the rooms beneath desktop icons. Turn off to restore the original wallpapers."
            if wallpaper.enabled {
                let exact = menu.addItem(withTitle: "Actual Size Lock Background", action: #selector(toggleExactSize), keyEquivalent: "")
                exact.target = self
                exact.state = wallpaper.exactSize ? .on : .off
                exact.toolTip = "Center the native-resolution door without scaling on 1x displays."
            }
            if let error = wallpaper.lastError {
                menu.addItem(withTitle: error, action: nil, keyEquivalent: "")
            }
            let sync = menu.addItem(withTitle: "Sync Movies to Aerial", action: #selector(toggleAerial), keyEquivalent: "")
            sync.target = self
            sync.state = aerial.enabled ? .on : .off
            sync.toolTip = "Publish message movies to Aerial’s shared library. Aerial may cache thumbnails. Turning off removes links, not macOS settings."
            if aerial.enabled {
                menu.addItem(withTitle: aerial.status, action: nil, keyEquivalent: "")
                menu.addItem(withTitle: "Retry Aerial Sync", action: #selector(retryAerial), keyEquivalent: "").target = self
            }
            let reveals = NSMenu()
            reveals.autoenablesItems = false
            for reveal in DoorReveal.allCases {
                let choice = reveals.addItem(withTitle: reveal.rawValue, action: #selector(selectReveal(_:)), keyEquivalent: "")
                choice.target = self
                choice.state = transition.doorReveal == reveal ? .on : .off
                choice.isEnabled = reveal != .desktop || TransitionPanel.supportsDesktop
                choice.toolTip = choice.isEnabled ? nil : "Transparent pages are unavailable in this version of WebKit."
            }
            menu.addItem(withTitle: "Door Reveal", action: nil, keyEquivalent: "").submenu = reveals
            let styles = NSMenu()
            for style in LockTransitionStyle.allCases {
                let choice = styles.addItem(withTitle: style.rawValue, action: #selector(selectStyle(_:)), keyEquivalent: "")
                choice.target = self
                choice.state = transition.style == style ? .on : .off
            }
            menu.addItem(withTitle: "Lock Transition", action: nil, keyEquivalent: "").submenu = styles
            if transition.style == .zoom {
                menu.addItem(withTitle: "Unlock Zoom", action: nil, keyEquivalent: "").submenu = zoomMenu()
            }
            let motion = menu.addItem(withTitle: "Play with Reduce Motion", action: #selector(toggleReducedMotionPlayback), keyEquivalent: "")
            motion.target = self
            motion.state = transition.playWithReducedMotion ? .on : .off
            motion.toolTip = "Keep the unlock animation when macOS Reduce Motion is on."
            let hold = menu.addItem(withTitle: "Hold Next Unlock for 2s", action: #selector(toggleUnlockHold), keyEquivalent: "")
            hold.target = self
            hold.state = transition.holdNextUnlock ? .on : .off
            hold.toolTip = "Keep the first frame still for two seconds before playing, once."
            menu.addItem(.separator())
            menu.addItem(withTitle: "Quit SaveScreen", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
            menu.popUp(positioning: nil, at: .zero, in: button)
            return
        }
        if popup.isShown {
            popup.performClose(nil)
            return
        }
        if loaded {
            editor.evaluateJavaScript("refreshEditor()")
        } else {
            editor.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
        }
        NSApp.activate(ignoringOtherApps: true)
        popup.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
        editor.window?.makeKey()
        editor.window?.makeFirstResponder(editor)
    }

    func popoverWillClose(_ notification: Notification) {
        if loaded { editor.evaluateJavaScript("saveMessage()") }
    }

    private func zoomMenu() -> NSMenu {
        let menu = NSMenu()
        let zoom = transition.zoom
        func choices(_ title: String, _ current: Int, _ values: [Int], _ unit: String, _ action: Selector) {
            let options = NSMenu()
            for value in values {
                let item = options.addItem(withTitle: "\(value)\(unit)", action: action, keyEquivalent: "")
                item.target = self
                item.tag = value
                item.state = current == value ? .on : .off
            }
            menu.addItem(withTitle: "\(title): \(current)\(unit)", action: nil, keyEquivalent: "").submenu = options
        }
        choices("Initial Desktop Size", zoom.initialPercent, Array(85...99), "%", #selector(setInitialSize(_:)))
        choices("Duration", zoom.durationMS, Array(stride(from: 100, through: 500, by: 20)), " ms", #selector(setZoomDuration(_:)))
        choices("Start Offset", zoom.offsetMS, Array(stride(from: -200, through: 150, by: 10)), " ms", #selector(setZoomOffset(_:)))
        menu.addItem(.separator())
        menu.addItem(withTitle: "Reset Calibration", action: #selector(resetZoom), keyEquivalent: "").target = self
        return menu
    }

    @objc private func selectReveal(_ sender: NSMenuItem) {
        if let reveal = DoorReveal(rawValue: sender.title) { transition.doorReveal = reveal }
    }
    @objc private func selectStyle(_ sender: NSMenuItem) {
        if let style = LockTransitionStyle(rawValue: sender.title) { transition.style = style }
    }
    @objc private func setInitialSize(_ sender: NSMenuItem) { transition.zoom.initialPercent = sender.tag }
    @objc private func setZoomDuration(_ sender: NSMenuItem) { transition.zoom.durationMS = sender.tag }
    @objc private func setZoomOffset(_ sender: NSMenuItem) { transition.zoom.offsetMS = sender.tag }
    @objc private func resetZoom() { transition.zoom = .calibrated }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loaded = webView.url == url
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        loaded = false
        webView.loadHTMLString("<body style='font:16px system-ui;padding:24px'>SaveScreen is offline. Reopen the menu to retry.</body>", baseURL: nil)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loaded = false
        if popup.isShown { webView.load(URLRequest(url: url)) }
    }
}

@main
struct SaveScreenMenu {
    @MainActor static func main() {
        let app = NSApplication.shared
        let controller = MenuController()
        app.setActivationPolicy(.accessory)
        app.delegate = controller
        withExtendedLifetime(controller) { app.run() }
    }
}
