import AppKit
@preconcurrency import AVFoundation
import WebKit

// Render the same WebKit scene and logical display size as the native handoff.
// No window is ordered on screen and no desktop pixels enter the movie.
#if LOCK_MOVIE_CLI
@main
#endif
struct LockMovies {
    static let fps: Int32 = 30
    static let seconds = 16

    struct Failure: LocalizedError {
        let errorDescription: String?
        init(_ message: String) { errorDescription = message }
    }

    @MainActor static func dimensions(_ screen: NSScreen) -> String {
        let scale = screen.backingScaleFactor
        return "\(Int(screen.frame.width * scale))x\(Int(screen.frame.height * scale))-\(Int(scale))x"
    }

    #if LOCK_MOVIE_CLI
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        app.finishLaunching()
        Task { @MainActor in
            do {
                guard CommandLine.arguments.count == 4 else {
                    throw Failure("Expected transition assets, message file and output directory.")
                }
                let args = CommandLine.arguments.map { URL(fileURLWithPath: $0) }
                let message = try String(contentsOf: args[2], encoding: .utf8)
                var rendered = Set<String>()
                for screen in NSScreen.screens {
                    let name = "Tavern-" + dimensions(screen)
                    guard rendered.insert(name).inserted else { continue }
                    try await export(screen, assets: args[1], mode: "dragon", message: message,
                                     output: args[3].appendingPathComponent(name + ".mov"))
                }
                guard !rendered.isEmpty else { throw Failure("No displays connected.") }
                exit(0)
            } catch {
                print("Export failed: \(error.localizedDescription)")
                exit(1)
            }
        }
        app.run()
    }

    #endif

    @MainActor static func export(_ screen: NSScreen, assets: URL, mode: String,
                                  message: String, output: URL,
                                  progress: (Int) -> Void = { _ in }) async throws {
        let width = Int(screen.frame.width * screen.backingScaleFactor)
        let height = Int(screen.frame.height * screen.backingScaleFactor)
        let panel = TransitionPanel(screen: screen, room: UnlockTransition.rooms[1], assets: assets)
        defer { panel.close() }
        let deadline = ContinuousClock.now + .seconds(15)
        while !panel.ready {
            guard ContinuousClock.now < deadline else { throw Failure("The door artwork did not load.") }
            try await Task.sleep(for: .milliseconds(50))
        }
        try await panel.prepare(mode: mode, message: message, pinFirstFrame: false)
        let rate: Int32 = mode == "terminal" ? 15 : fps

        let temp = output.deletingLastPathComponent().appendingPathComponent(".\(UUID().uuidString).mov")
        let writer = try AVAssetWriter(outputURL: temp, fileType: .mov)
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.hevc,
            AVVideoWidthKey: width, AVVideoHeightKey: height,
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: 16_000_000,
                AVVideoMaxKeyFrameIntervalKey: Int(rate) * 2,
                AVVideoExpectedSourceFrameRateKey: Int(rate)
            ],
            AVVideoColorPropertiesKey: [
                AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
                AVVideoTransferFunctionKey: AVVideoTransferFunction_IEC_sRGB,
                AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2
            ]
        ])
        let adapter = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height
        ])
        guard writer.canAdd(input) else { throw Failure("HEVC output is unavailable for this display.") }
        writer.add(input)
        guard writer.startWriting() else { throw writer.error ?? Failure("Could not start encoding.") }
        defer {
            if writer.status == .writing { writer.cancelWriting() }
            try? FileManager.default.removeItem(at: temp)
        }
        writer.startSession(atSourceTime: .zero)
        guard let pool = adapter.pixelBufferPool else { throw Failure("No encoder buffers.") }
        let count = seconds * Int(rate)
        for frame in 0..<count {
            try Task.checkCancellation()
            progress(frame * 100 / count)
            if frame % 120 == 0 { print("\(output.lastPathComponent): \(frame)/\(count)") }
            let waitUntil = ContinuousClock.now + .seconds(20)
            while !input.isReadyForMoreMediaData {
                guard writer.status == .writing, ContinuousClock.now < waitUntil else {
                    throw writer.error ?? Failure("Encoder timed out.")
                }
                try await Task.sleep(for: .milliseconds(5))
            }
            _ = try await panel.page.callAsyncJavaScript("renderLockFrame(t, period); return true",
                arguments: ["t": Double(frame) / Double(rate), "period": seconds], in: nil, contentWorld: .page)
            let image = try await panel.page.takeSnapshot(configuration: nil)
            try autoreleasepool {
                let buffer = try pixels(image, width, height, pool)
                let time = CMTime(value: Int64(frame), timescale: rate)
                guard adapter.append(buffer, withPresentationTime: time) else {
                    throw writer.error ?? Failure("Failed to append frame \(frame).")
                }
            }
        }
        writer.endSession(atSourceTime: CMTime(value: Int64(count), timescale: rate))
        input.markAsFinished()
        await writer.finishWriting()
        guard writer.status == .completed else { throw writer.error ?? Failure("Incomplete movie.") }
        try Task.checkCancellation()
        // Aerial ignores regular files <= 100 KB. A very short Terminal
        // message can compress below that. A QuickTime free atom adds no frames.
        if mode == "terminal" {
            let file = try FileHandle(forWritingTo: temp)
            defer { try? file.close() }
            let padding = 100_009 - Int(try file.seekToEnd())
            if padding >= 8 {
                var length = UInt32(padding).bigEndian
                var atom = Data(bytes: &length, count: 4)
                atom.append(contentsOf: "free".utf8)
                atom.append(Data(count: padding - 8))
                try file.write(contentsOf: atom)
            }
        }
        try FileManager.default.moveItem(at: temp, to: output)
        print("Saved \(output.path)")
    }

    static func pixels(_ image: NSImage, _ width: Int, _ height: Int,
                       _ pool: CVPixelBufferPool) throws -> CVPixelBuffer {
        var buffer: CVPixelBuffer?
        guard let source = image.cgImage(forProposedRect: nil, context: nil, hints: nil),
              source.width == width, source.height == height,
              CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer) == kCVReturnSuccess, let buffer,
              CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess else {
            throw Failure("Unable to prepare a native-size movie frame.")
        }
        defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
        let format = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
        guard let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height,
                                      bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
                                      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: format)
        else { throw Failure("Unable to draw the movie frame.") }
        context.draw(source, in: CGRect(x: 0, y: 0, width: width, height: height))
        return buffer
    }
}
