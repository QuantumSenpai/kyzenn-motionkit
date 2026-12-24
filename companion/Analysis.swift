import CoreGraphics
import CryptoKit
import Foundation
import ImageIO

func image(_ source: CGImageSource, _ maxSide: Int) throws -> CGImage {
  let options =
    [
      kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: maxSide,
    ] as CFDictionary
  guard let thumb = CGImageSourceCreateThumbnailAtIndex(source, 0, options) else {
    throw Problem("ImageIO cannot decode this file")
  }
  return thumb
}
func photo(_ path: URL, _ size: Int) throws -> CGImage {
  guard let src = CGImageSourceCreateWithURL(path as CFURL, nil) else { throw Problem("Unsupported photo format") }
  return try image(src, size)
}
struct Measure {
  let pixels: [UInt8], mean: Double, low: Double, high: Double, sharp: Double, hash: UInt64
  init(_ image: CGImage) throws {
    var bytes = [UInt8](repeating: 0, count: 4096)
    try bytes.withUnsafeMutableBytes { raw in
      guard
        let context = CGContext(
          data: raw.baseAddress, width: 64, height: 64, bitsPerComponent: 8, bytesPerRow: 64,
          space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)
      else { throw Problem("Cannot create thumbnail buffer") }
      context.interpolationQuality = .high
      context.draw(image, in: CGRect(x: 0, y: 0, width: 64, height: 64))
    }
    pixels = bytes
    mean = Double(bytes.reduce(0) { $0 + Int($1) }) / 4096
    low = Double(bytes.filter { $0 <= 8 }.count) / 4096
    high = Double(bytes.filter { $0 >= 247 }.count) / 4096
    var sum = 0
    var bits: UInt64 = 0
    for y in 1..<63 {
      for x in 1..<63 {
        let i = y * 64 + x
        let adjacent = Int(bytes[i - 1]) + Int(bytes[i + 1]) + Int(bytes[i - 64]) + Int(bytes[i + 64])
        sum += abs(Int(bytes[i]) * 4 - adjacent)
      }
    }
    sharp = Double(sum) / 3844
    for y in 0..<8 {
      for x in 0..<8 {
        let i = (y * 8 + 4) * 64 + x * 7
        bits = (bits << 1) | (bytes[i] < bytes[i + 7] ? 1 : 0)
      }
    }
    hash = bits
  }
  func change(_ other: Measure) -> Double {
    var total = 0
    for i in pixels.indices { total += abs(Int(pixels[i]) - Int(other.pixels[i])) }
    return Double(total) / 4096
  }
}
func strip(_ frames: [CGImage]) throws -> CGImage {
  let width = frames.count * 112
  guard
    let c = CGContext(
      data: nil, width: width, height: 80, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
  else { throw Problem("Cannot build frame strip") }
  for (i, frame) in frames.enumerated() {
    let ratio = min(112 / Double(frame.width), 80 / Double(frame.height))
    let w = ratio * Double(frame.width)
    let h = ratio * Double(frame.height)
    c.draw(frame, in: CGRect(x: Double(i * 112) + (112 - w) / 2, y: (80 - h) / 2, width: w, height: h))
  }
  guard let result = c.makeImage() else { throw Problem("Frame strip failed") }
  return result
}
extension Engine {
  func prune(all: Bool = false) {
    let keys: Set<URLResourceKey> = [.fileSizeKey, .contentModificationDateKey]
    let files = (try? fm.contentsOfDirectory(at: cache, includingPropertiesForKeys: Array(keys))) ?? []
    var total = 0
    let entries = files.compactMap { url -> (URL, Date, Int)? in
      guard
        url.lastPathComponent.range(of: "^([a-f0-9]{64}|[0-9A-F-]{36})\\.jpg$", options: .regularExpression)
          != nil, let v = try? url.resourceValues(forKeys: keys)
      else { return nil }
      return (url, v.contentModificationDate ?? Date.distantPast, v.fileSize ?? 0)
    }
    let limit = lock.withLock { ledger.cache } * 1_048_576
    for (url, date, size) in entries.sorted(by: { $0.1 > $1.1 }) {
      total += size
      if all || total > limit || Date().timeIntervalSince(date) > 604800 { try? fm.removeItem(at: url) }
    }
  }
  func cacheThumb(_ id: String, _ image: CGImage) throws {
    let data = NSMutableData()
    guard let dest = CGImageDestinationCreateWithData(data, "public.jpeg" as CFString, 1, nil) else {
      throw Problem("Cannot encode thumbnail")
    }
    CGImageDestinationAddImage(dest, image, [kCGImageDestinationLossyCompressionQuality: 0.76] as CFDictionary)
    try require(CGImageDestinationFinalize(dest), "Thumbnail write failed")
    try (data as Data).write(to: cache.appendingPathComponent(id + ".jpg"), options: .atomic)
    prune()
  }
  func analyse(_ job: Job, _ url: URL, _ mode: String) throws -> Fields {
    let photoMode = imageTypes.contains(url.pathExtension.lowercased())
    let side = mode == "Eco" ? 160 : mode == "Performance" ? 400 : 256
    var result = Fields()
    var reasons = [String]()
    var frames = [CGImage]()
    var times = [Double]()
    if photoMode {
      guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
        let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
        let w = props[kCGImagePropertyPixelWidth] as? Int, let h = props[kCGImagePropertyPixelHeight] as? Int
      else { throw Problem("Unreadable photograph") }
      let orientation = props[kCGImagePropertyOrientation] as? Int ?? 1
      result["width"] = String(orientation >= 5 ? h : w)
      result["height"] = String(orientation >= 5 ? w : h)
      result["orientation"] = String(orientation)
      result["captured"] =
        (props[kCGImagePropertyExifDictionary] as? [CFString: Any])?[kCGImagePropertyExifDateTimeOriginal]
        as? String
      frames = [try image(source, side)]
      try progress(40, "Checking duplicates")
    } else {
      let meta = try probe(url)
      result = meta.fields
      if meta.video.isEmpty { return result }
      let limit = mode == "Eco" ? 3 : mode == "Performance" ? 12 : 6
      let density = max(2, min(limit, Int(job.options["samples"] ?? "") ?? limit))
      let count = min(density, max(1, Int(meta.duration * meta.rate)))
      for i in 0..<count {
        while lock.withLock({ thermal || constrained }) {
          try progress(0, "Paused · thermal or memory pressure")
          Thread.sleep(forTimeInterval: 2)
        }
        let time = max(0, (meta.duration - 1 / meta.rate) * Double(i) / Double(max(1, count - 1)) * 0.97)
        try progress(85 * Double(i) / Double(count), "Sample \(i+1) of \(count)")
        let args =
          ["-nostdin", "-v", "error", "-ss", String(time), "-threads", "1"] + localInput + [
            "-i", url.path, "-frames:v", "1", "-an", "-vf", "scale=160:160:force_original_aspect_ratio=decrease",
            "-threads", "1", "-c:v", "mjpeg", "-f", "image2pipe", "pipe:1",
          ]
        let data = try run("ffmpeg", args)
        if let src = CGImageSourceCreateWithData(data as CFData, nil), let sample = try? image(src, 160) {
          frames.append(sample)
          times.append(time)
        }
      }
      try require(!frames.isEmpty, "No decodable frames at sample times")
      result["times"] = times.map { String(format: "%.2f", $0) }.joined(separator: ", ")
      if frames.count < count { reasons.append("Some sampled frames unavailable") }
      if result["vfr"] == "possible" { reasons.append("Average and nominal FPS differ. Check VFR") }
      if meta.hdr { reasons.append("HDR or wide gamut. Check colour management") }
    }
    let width = Double(result["width"] ?? "") ?? 0
    let height = Double(result["height"] ?? "") ?? 0
    try require(width > 0 && height > 0, "No dimensions")
    let samples = try frames.map(Measure.init)
    let first = samples[0]
    var score = 100
    let exposure = samples.map { $0.mean }.reduce(0, +) / Double(samples.count)
    let low = samples.map { $0.low }.reduce(0, +) / Double(samples.count)
    let high = samples.map { $0.high }.reduce(0, +) / Double(samples.count)
    let sharp = samples.map { $0.sharp }.reduce(0, +) / Double(samples.count)
    result["luma"] = String(format: "%.1f", exposure)
    result["clipping"] = String(format: "%.1f%% black · %.1f%% white", low * 100, high * 100)
    result["sharpness"] = String(format: "%.2f", sharp)
    result["ratio"] = String(format: "%.2f", width / height)
    result["framing"] = String(
      format: "9:16 retains %.0f%% of frame", min(width / height * 16 / 9, height / width * 9 / 16) * 100)
    if low > 0.15 {
      score -= 20
      reasons.append("Deep shadows")
    }
    if high > 0.1 {
      score -= 20
      reasons.append("Clipped highlights")
    }
    if sharp < 6 {
      score -= 25
      reasons.append("Low edge detail. Check focus")
    }
    if width * height > 24_000_000 { reasons.append("Over 24 MP. Consider proxies") }
    if max(width, height) < 1000 {
      score -= 15
      reasons.append("Limited resolution")
    }
    if exposure < 40 || exposure > 220 {
      score -= 15
      reasons.append("Extreme average exposure")
    }
    if !photoMode {
      var best = Double.infinity
      var at = 0
      var cuts = [String]()
      var frozen = 0
      for i in 1..<samples.count {
        let d = samples[i].change(samples[i - 1])
        if d < 0.65 { frozen += 1 }
        if d > 48 { cuts.append(String(format: "%.2f", times[i])) }
        if d < best && d >= 0.65 && samples[i].mean > 12 {
          best = d
          at = i - 1
        }
      }
      if !cuts.isEmpty {
        reasons.append("Large changes near " + cuts.joined(separator: ", ") + " s. Check motion or cuts")
      }
      if frozen > 0 {
        reasons.append("Nearly identical samples. Check freezes")
        score -= 10
      }
      if samples.contains(where: { $0.mean < 10 }) {
        reasons.append("Near-black sample")
        score -= 20
      }
      let duration = Double(result["duration"]!)!
      result["from"] = String(times[at])
      result["to"] = String(min(times[at] + 3, duration))
      result["range"] = best < 24 ? "Lower-change interval" : "Check manually. No stable interval confirmed"
    }
    var hash = ""
    if photoMode {
      var h = SHA256()
      let file = try FileHandle(forReadingFrom: url)
      defer { try? file.close() }
      while let part = try file.read(upToCount: 1_048_576), !part.isEmpty {
        h.update(data: part)
        try progress(75, "Comparing content")
      }
      hash = h.finalize().map { String(format: "%02x", $0) }.joined()
      result["digest"] = hash
    }
    let prior = lock.withLock {
      ledger.jobs.filter {
        $0.task == "Analyse" && $0.state == "Completed" && $0.source != job.source && catalog[$0.source] != nil
          && ($0.result["duration"] == nil) == photoMode
      }
    }
    var category = score < 55 ? "Technical issue" : score < 85 ? "Review" : "Recommended"
    if !hash.isEmpty, let match = prior.first(where: { $0.result["digest"] == hash }) {
      category = "Possible duplicate"
      reasons.append("Identical bytes · " + match.name)
      result["match"] = match.source
    } else if let match = prior.first(where: { a in
      guard let bits = UInt64(a.result["bits"] ?? ""), let luma = Double(a.result["luma"] ?? "") else {
        return false
      }
      return (bits ^ first.hash).nonzeroBitCount <= 6 && abs(luma - first.mean) < 16
        && (photoMode || a.result["duration"] == result["duration"])
    }) {
      category = "Similar"
      reasons.append("Similar first-frame structure · " + match.name)
      result["match"] = match.source
    }
    if let captured = result["captured"], prior.contains(where: { $0.result["captured"] == captured }) {
      reasons.append("Possible burst · same capture second")
    }
    result["bits"] = String(first.hash)
    result["score"] = String(score)
    result["group"] = category
    result["reason"] = reasons.isEmpty ? "No technical threshold exceeded" : reasons.joined(separator: " · ")
    try progress(95, "Caching thumbnail")
    try cacheThumb(job.source, photoMode ? frames[0] : try strip(frames))
    _ = try lock.withLock { try source(job.source) }
    result["thumb"] = job.source
    return result
  }
}
