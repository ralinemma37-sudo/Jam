import ExpoModulesCore
import AVFoundation

public class JamVideoMergeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("JamVideoMerge")

    AsyncFunction("mergeVideos") { (uris: [String], promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          let out = try Self.mergeVideoFiles(uris: uris)
          promise.resolve(out)
        } catch {
          promise.reject(error)
        }
      }
    }
  }

  private static func loadAssetSync(_ asset: AVURLAsset) throws {
    let keys = ["tracks", "duration", "playable"]
    var loadError: NSError?
    let sem = DispatchSemaphore(value: 0)
    asset.loadValuesAsynchronously(forKeys: keys) {
      sem.signal()
    }
    sem.wait()

    for key in keys {
      let status = asset.statusOfValue(forKey: key, error: &loadError)
      if status == .failed {
        throw loadError ?? NSError(
          domain: "JamVideoMerge",
          code: 10,
          userInfo: [NSLocalizedDescriptionKey: "Failed to load \(key)"]
        )
      }
    }
  }

  private static func mergeVideoFiles(uris: [String]) throws -> String {
    guard uris.count > 0 else {
      throw NSError(domain: "JamVideoMerge", code: 1, userInfo: [NSLocalizedDescriptionKey: "No clips"])
    }
    if uris.count == 1 {
      return normalizeUri(uris[0])
    }

    let composition = AVMutableComposition()
    guard
      let videoTrack = composition.addMutableTrack(
        withMediaType: .video,
        preferredTrackID: kCMPersistentTrackID_Invalid
      )
    else {
      throw NSError(domain: "JamVideoMerge", code: 2, userInfo: [NSLocalizedDescriptionKey: "No video track"])
    }

    let audioTrack = composition.addMutableTrack(
      withMediaType: .audio,
      preferredTrackID: kCMPersistentTrackID_Invalid
    )

    var cursor = CMTime.zero

    for uri in uris {
      let url = URL(fileURLWithPath: stripFilePrefix(uri))
      let asset = AVURLAsset(url: url)
      try loadAssetSync(asset)

      let duration = asset.duration
      guard duration.isValid, !duration.isIndefinite, duration.seconds > 0.05 else { continue }

      if let srcVideo = asset.tracks(withMediaType: .video).first {
        try videoTrack.insertTimeRange(
          CMTimeRange(start: .zero, duration: duration),
          of: srcVideo,
          at: cursor
        )
      }

      if let audioTrack, let srcAudio = asset.tracks(withMediaType: .audio).first {
        try? audioTrack.insertTimeRange(
          CMTimeRange(start: .zero, duration: duration),
          of: srcAudio,
          at: cursor
        )
      }

      cursor = CMTimeAdd(cursor, duration)
    }

    guard cursor.seconds > 0.05 else {
      throw NSError(domain: "JamVideoMerge", code: 5, userInfo: [NSLocalizedDescriptionKey: "Empty composition"])
    }

    let outUrl = FileManager.default.temporaryDirectory
      .appendingPathComponent("jam-merged-\(Int(Date().timeIntervalSince1970 * 1000)).mp4")

    if FileManager.default.fileExists(atPath: outUrl.path) {
      try? FileManager.default.removeItem(at: outUrl)
    }

    guard let export = AVAssetExportSession(asset: composition, presetName: AVAssetExportPreset1280x720) else {
      throw NSError(domain: "JamVideoMerge", code: 3, userInfo: [NSLocalizedDescriptionKey: "Export failed"])
    }

    export.outputURL = outUrl
    export.outputFileType = .mp4
    export.shouldOptimizeForNetworkUse = true

    let sem = DispatchSemaphore(value: 0)
    var exportError: Error?
    var exportStatus: AVAssetExportSession.Status = .unknown
    export.exportAsynchronously {
      exportStatus = export.status
      if exportStatus != .completed {
        exportError = export.error ?? NSError(
          domain: "JamVideoMerge",
          code: 4,
          userInfo: [NSLocalizedDescriptionKey: "Export status \(exportStatus.rawValue)"]
        )
      }
      sem.signal()
    }
    sem.wait()

    if let exportError { throw exportError }
    return outUrl.absoluteString
  }

  private static func stripFilePrefix(_ uri: String) -> String {
    if uri.hasPrefix("file://") {
      return String(uri.dropFirst("file://".count))
    }
    return uri
  }

  private static func normalizeUri(_ uri: String) -> String {
    if uri.hasPrefix("file://") { return uri }
    return "file://\(uri)"
  }
}
