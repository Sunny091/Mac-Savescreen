import AppKit
import CryptoKit

// The library can index symlinks, but the wallpaper extension cannot follow
// them outside My Videos. Publish a private-mode hard link at a stable path.
struct MovieLibrary {
    let root: URL
    let library: URL
    private let fm = FileManager.default

    func prepare() throws {
        try fm.createDirectory(at: root, withIntermediateDirectories: true,
                               attributes: [.posixPermissions: 0o700])
        try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: root.path)
        guard fm.isWritableFile(atPath: library.path) else {
            throw LockMovies.Failure("Open Aerial once to create My Videos.")
        }
    }

    private func link(_ size: String) -> URL {
        library.appendingPathComponent("SaveScreen-\(size).mov")
    }

    private func owns(_ size: String) -> Bool {
        let target = link(size)
        if let path = try? fm.destinationOfSymbolicLink(atPath: target.path) {
            // Migrate only the exact link created by the first trial build.
            return path == root.appendingPathComponent(target.lastPathComponent).path
        }
        var file = stat()
        guard lstat(target.path, &file) == 0 else { return false }
        let files = (try? fm.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? []
        return files.contains { candidate in
            var source = stat()
            return candidate.pathExtension == "mov" && lstat(candidate.path, &source) == 0
                && source.st_dev == file.st_dev && source.st_ino == file.st_ino
        }
    }

    func cache(_ size: String, mode: String, key: String) -> URL {
        root.appendingPathComponent("\(mode)-\(size)-\(key).mov")
    }

    func publish(_ movies: [String: URL], mode: String) throws {
        // A single-item loop can reuse an already-open AVAsset indefinitely.
        // Alternate paths so the next item reopens the current generation.
        let slots = movies.keys.flatMap { [$0, $0 + "-loop"] }
        for size in slots where !owns(size) {
            if (try? fm.attributesOfItem(atPath: link(size).path)) != nil {
                throw LockMovies.Failure("Existing file: " + link(size).lastPathComponent)
            }
        }
        for (size, movie) in movies {
            try fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: movie.path)
            try replace(size, with: movie)
            try replace(size + "-loop", with: movie)
            for old in try fm.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)
                where old.lastPathComponent.hasPrefix("\(mode)-\(size)-") && old.pathExtension == "mov"
                    && old.lastPathComponent != movie.lastPathComponent {
                try fm.removeItem(at: old)
            }
        }
    }

    private func replace(_ slot: String, with movie: URL) throws {
        guard owns(slot) else {
            try fm.linkItem(at: movie, to: link(slot))
            return
        }
        // A player already reading the previous inode can finish cleanly.
        let next = library.appendingPathComponent("." + UUID().uuidString)
        try fm.linkItem(at: movie, to: next)
        defer { try? fm.removeItem(at: next) }
        guard rename(next.path, link(slot).path) == 0 else {
            throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
        }
    }

    func unlink() throws {
        guard fm.fileExists(atPath: root.path) else { return }
        for name in try fm.contentsOfDirectory(atPath: library.path)
            where name.hasPrefix("SaveScreen-") && name.hasSuffix(".mov") {
            let size = String(name.dropFirst("SaveScreen-".count).dropLast(4))
            if owns(size) { try fm.removeItem(at: link(size)) }
        }
    }
}

@MainActor
final class AerialSync {
    private let project: URL
    private let assets: URL
    private let library = MovieLibrary(
        root: URL.applicationSupportDirectory.appendingPathComponent("SaveScreen/AerialMovies"),
        library: URL(fileURLWithPath: "/Users/Shared/Aerial/My Videos"))
    private var monitor: Task<Void, Never>?
    private var render: Task<Void, Never>?
    private var pending: Request?
    private(set) var status = "Off"
    var enabled: Bool { UserDefaults.standard.bool(forKey: "aerialMovieSync") }

    init(project: URL, assets: URL) {
        self.project = project
        self.assets = assets
    }

    private struct Request: Equatable {
        let mode: String
        let message: String
        let sizes: [String]
        var key: String {
            let data = Data(("v1:" + mode + ":" + message).utf8)
            return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        }
    }

    private func request() throws -> Request {
        let value = try String(contentsOf: project.appendingPathComponent("versions/active"), encoding: .utf8)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard ["dragon", "terminal"].contains(value) else { throw LockMovies.Failure("Unknown style") }
        let text = try String(contentsOf: project.appendingPathComponent("public/message.txt"), encoding: .utf8)
        let sizes = Set(NSScreen.screens.map { LockMovies.dimensions($0) })
        guard !sizes.isEmpty else { throw LockMovies.Failure("Waiting for displays") }
        return Request(mode: value, message: text, sizes: sizes.sorted())
    }

    func setEnabled(_ on: Bool) throws {
        if on { try library.prepare() } else { try library.unlink() }
        UserDefaults.standard.set(on, forKey: "aerialMovieSync")
        start()
    }

    func start() {
        monitor?.cancel()
        render?.cancel()
        pending = nil
        status = enabled ? "Checking displays…" : "Off"
        guard enabled else { return }
        monitor = Task {
            while !Task.isCancelled {
                do {
                    let next = try request()
                    if pending != next {
                        render?.cancel()
                        pending = next
                        status = "Waiting for edits…"
                        render = Task { await update(next) }
                    }
                } catch {
                    render?.cancel()
                    pending = nil
                    status = error.localizedDescription
                }
                try? await Task.sleep(for: .seconds(1))
            }
        }
    }

    private func update(_ input: Request) async {
        do {
            try await Task.sleep(for: .seconds(3))
            try library.prepare()
            var completed: [String: URL] = [:]
            for (index, size) in input.sizes.enumerated() {
                try Task.checkCancellation()
                guard let screen = NSScreen.screens.first(where: { LockMovies.dimensions($0) == size })
                    else { throw LockMovies.Failure("Display changed") }
                let movie = library.cache(size, mode: input.mode, key: input.key)
                if !FileManager.default.fileExists(atPath: movie.path) {
                    try await LockMovies.export(screen, assets: assets, mode: input.mode,
                                               message: input.message, output: movie) { percent in
                        self.status = "\(input.mode.capitalized) \(index + 1)/\(input.sizes.count) · \(percent)%"
                    }
                }
                completed[size] = movie
            }
            try Task.checkCancellation()
            guard try request() == input else { pending = nil; return }
            try library.publish(completed, mode: input.mode)
            status = "\(input.mode.capitalized) · \(completed.count) movies ready"
        } catch {
            guard !Task.isCancelled else { return }
            status = "Sync failed: " + error.localizedDescription
            try? await Task.sleep(for: .seconds(60))
            if !Task.isCancelled { pending = nil }
        }
    }
}
