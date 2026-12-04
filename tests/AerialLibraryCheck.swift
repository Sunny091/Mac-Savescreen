import Foundation

@main
struct AerialLibraryCheck {
    static func main() throws {
        let fm = FileManager.default
        let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let shared = dir.appendingPathComponent("My Videos")
        try fm.createDirectory(at: shared, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: dir) }
        let store = MovieLibrary(root: dir.appendingPathComponent("private"), library: shared)
        try store.prepare()
        let size = "2560x1440-1x"
        let visible = shared.appendingPathComponent("SaveScreen-" + size + ".mov")
        let a = store.cache(size, mode: "dragon", key: "first")
        let b = store.cache(size, mode: "terminal", key: "second")
        try Data("old".utf8).write(to: a)
        try Data("new".utf8).write(to: b)
        try store.publish([size: a], mode: "dragon")
        let player = try FileHandle(forReadingFrom: visible)
        defer { try? player.close() }
        try store.publish([size: b], mode: "terminal")
        try store.publish([size: b], mode: "terminal")
        let previous = try player.readToEnd()
        let next = try Data(contentsOf: visible)
        precondition(previous == Data("old".utf8) && next == Data("new".utf8))
        let loop = shared.appendingPathComponent("SaveScreen-" + size + "-loop.mov")
        let alternate = try Data(contentsOf: loop)
        precondition(alternate == next)
        try store.unlink()
        precondition(!fm.fileExists(atPath: visible.path) && !fm.fileExists(atPath: loop.path))
        try Data("other".utf8).write(to: visible)
        do {
            try store.publish([size: a], mode: "dragon")
            fatalError("Overwrote another library item")
        } catch is LockMovies.Failure {}
        try store.unlink()
        let other = try Data(contentsOf: visible)
        precondition(other == Data("other".utf8))
        print("Movie replacement, existing readers, collisions and cleanup passed.")
    }
}
