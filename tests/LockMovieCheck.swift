// Decode the exported movies, including the loop boundary. The crop is
// relative to the same cover-scaled door painting used by the renderer.
import AVFoundation
import Foundation

@main
struct LockMovieCheck {
    enum Failure: Error { case invalid(String) }

    static func main() async {
        do {
            guard CommandLine.arguments.count > 1 else { throw Failure.invalid("Supply one or more .mov files") }
            for path in CommandLine.arguments.dropFirst() {
                try await check(URL(fileURLWithPath: path))
            }
        } catch {
            print("Verification failed:", error)
            exit(1)
        }
    }

    static func luma(_ buffer: CVPixelBuffer, in rect: CGRect) throws -> [UInt8] {
        guard CVPixelBufferLockBaseAddress(buffer, .readOnly) == kCVReturnSuccess else {
            throw Failure.invalid("Cannot read decoded frame")
        }
        defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
        guard rect.minX >= 0, rect.minY >= 0, rect.maxX <= CGFloat(CVPixelBufferGetWidth(buffer)),
              rect.maxY <= CGFloat(CVPixelBufferGetHeight(buffer)),
              let base = CVPixelBufferGetBaseAddressOfPlane(buffer, 0) else {
            throw Failure.invalid("Lamp outside frame")
        }
        let stride = CVPixelBufferGetBytesPerRowOfPlane(buffer, 0)
        var data: [UInt8] = []
        data.reserveCapacity(Int(rect.width * rect.height))
        for y in Int(rect.minY)..<Int(rect.maxY) {
            let row = base.assumingMemoryBound(to: UInt8.self) + y * stride + Int(rect.minX)
            data.append(contentsOf: UnsafeBufferPointer(start: row, count: Int(rect.width)))
        }
        return data
    }

    static func check(_ url: URL) async throws {
        let asset = AVURLAsset(url: url)
        let duration = try await asset.load(.duration)
        let tracks = try await asset.loadTracks(withMediaType: .video)
        guard let track = tracks.first else { throw Failure.invalid("No video") }
        let (size, fps, formats) = try await track.load(.naturalSize, .nominalFrameRate, .formatDescriptions)
        guard duration.seconds == 16, fps == 30,
              formats.first?.mediaSubType == .hevc else { throw Failure.invalid("Unexpected video format") }
        let tall = size.height >= size.width
        let art = tall ? CGSize(width: 941, height: 1672) : CGSize(width: 1672, height: 941)
        let scale = max(size.width / art.width, size.height / art.height)
        let center = tall ? CGPoint(x: 74, y: 724) : CGPoint(x: 291, y: 338)
        let lamp = CGRect(x: (size.width - art.width * scale) / 2 + (center.x - 16) * scale,
                          y: (size.height - art.height * scale) / 2 + (center.y - 28) * scale,
                          width: 32 * scale, height: 56 * scale).integral
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange
        ])
        output.alwaysCopiesSampleData = false
        reader.add(output)
        guard reader.startReading() else { throw reader.error ?? Failure.invalid("Cannot start decoder") }
        var samples: [[UInt8]] = []
        while let sample = output.copyNextSampleBuffer() {
            guard sample.presentationTimeStamp == CMTime(value: Int64(samples.count), timescale: 30),
                  let image = sample.imageBuffer else { throw Failure.invalid("Missing frame") }
            samples.append(try luma(image, in: lamp))
        }
        guard reader.status == .completed, samples.count == 480 else { throw Failure.invalid("Incomplete movie") }
        let changes = zip(samples, samples.dropFirst()).map { a, b in
            Double(zip(a, b).reduce(0) { $0 + abs(Int($1.0) - Int($1.1)) }) / Double(a.count)
        }
        let seam = Double(zip(samples.last!, samples.first!).reduce(0) {
            $0 + abs(Int($1.0) - Int($1.1))
        }) / Double(samples[0].count)
        let sorted = changes.sorted()
        let p99 = sorted[Int(Double(sorted.count) * 0.99)]
        print(url.lastPathComponent, "480 frames, changed pairs:", changes.filter { $0 > 0 }.count,
              String(format: "median %.2f, p99 %.2f, seam %.2f", sorted[sorted.count / 2], p99, seam))
        guard changes.allSatisfy({ $0 > 0 }), seam <= max(1, p99 * 1.5)
        else { throw Failure.invalid("Check flame motion and loop seam") }
    }
}
