import Foundation

struct Listing {
  var title: String, duration: Double, formats = [String: String](), sizes = [String: String]()
  init(_ data: Data) throws {
    guard let item = try JSONSerialization.jsonObject(with: data) as? JSON,
      let name = item["title"] as? String, let raw = item["formats"] as? [JSON],
      (item["_type"] as? String ?? "video") == "video", item["is_live"] as? Bool != true,
      item["has_drm"] as? Bool != true, !(item["categories"] as? [String] ?? []).contains("Music"),
      item["track"] as? String == nil, item["artist"] as? String == nil
    else { throw Problem("Use a permitted non-music, non-live video without access restrictions") }
    title = String(name.prefix(200))
    duration = number(item["duration"])
    try require(duration > 0 && duration <= 86400, "Unknown or excessive duration")
    let usable = raw.filter { f in
      (f["format_id"] as? String)?.range(of: "^[a-zA-Z0-9_-]{1,36}$", options: .regularExpression) != nil
        && f["has_drm"] as? Bool != true && (f["dynamic_range"] as? String ?? "SDR") == "SDR"
        && f["protocol"] as? String == "https"
    }
    let aac = usable.last {
      ($0["acodec"] as? String ?? "").hasPrefix("mp4a") && $0["vcodec"] as? String == "none"
    }
    func bytes(_ f: JSON) -> Double { number(f["filesize"] ?? f["filesize_approx"]) }
    for v in usable {
      guard let vid = v["format_id"] as? String, let codec = v["vcodec"] as? String, let h = v["height"] as? Int,
        (1...8192).contains(h), v["ext"] as? String == "mp4",
        codec.hasPrefix("avc") || codec.hasPrefix("av01") || codec.hasPrefix("hev")
      else { continue }
      var selector = vid
      var estimate = bytes(v)
      if v["acodec"] as? String == "none" {
        guard let audio = aac, let aid = audio["format_id"] as? String else { continue }
        selector += "+" + aid
        estimate = estimate > 0 && bytes(audio) > 0 ? estimate + bytes(audio) : 0
      } else if !(v["acodec"] as? String ?? "").hasPrefix("mp4a") {
        continue
      }
      let key =
        String(h) + "p " + (codec.hasPrefix("avc") ? "H.264" : codec.hasPrefix("av01") ? "AV1" : "HEVC") + " + AAC"
      formats[key] = selector
      sizes[key] = estimate > 0 ? String(format: "%.1f MB", estimate / 1_000_000) : "Size unavailable"
    }
    try require(!formats.isEmpty, "No compatible direct MP4 + AAC combination advertised")
  }
  var choices: [String] {
    formats.keys.sorted {
      number($0.split(separator: "p")[0]) > number($1.split(separator: "p")[0])
        || (number($0.split(separator: "p")[0]) == number($1.split(separator: "p")[0]) && $0 > $1)
    }
  }
}
extension Engine {
  func download(_ job: Job) throws -> Fields {
    let url = try canonical(job.source)
    let f = job.options
    try require(f["rights"] == "yes", "Permission confirmation required")
    let listing = try Listing(
      run("yt-dlp", ytd + ["--dump-single-json", "--skip-download", "--", url], timeout: 90))
    if job.task == "Metadata" {
      var result = [
        "title": listing.title, "duration": String(listing.duration),
        "choices": listing.choices.joined(separator: "|"),
      ]
      for choice in listing.choices { result[choice] = listing.sizes[choice] }
      let image = home.appendingPathComponent(job.id + ".jpg")
      defer { try? fm.removeItem(at: image) }
      if (try? run(
        "yt-dlp",
        ytd + [
          "--skip-download", "--write-thumbnail", "--convert-thumbnails", "jpg", "-o",
          home.appendingPathComponent(job.id + ".%(ext)s").path, "--", url,
        ], timeout: 45)) != nil, let thumb = try? photo(image, 256)
      {
        try cacheThumb(job.id, thumb)
        result["thumb"] = job.id
      }
      try progress(99, "Formats inspected")
      return result
    }
    let choice = f["format"] ?? ""
    guard let selector = listing.formats[choice], let height = Int(choice.prefix(while: { $0.isNumber })) else {
      throw Problem("Refresh available formats before downloading")
    }
    let (start, end) = try interval(f)
    let length = (end ?? listing.duration) - start
    try require(length > 0 && (end ?? 0) <= listing.duration, "Range exceeds duration")
    let dir = try destination(job)
    let free = try dir.resourceValues(forKeys: [.volumeAvailableCapacityKey]).volumeAvailableCapacity ?? 0
    let mb = number(listing.sizes[choice]?.split(separator: " ").first)
    try checkSpace(Int64(free), Int64(min(1e14, max(0, mb * 2_000_000))))
    let target = dir.appendingPathComponent(
      try safeName(((f["name"] ?? "").isEmpty ? String(url.suffix(11)) : f["name"]!) + ".mp4"))
    try require(!fm.fileExists(atPath: target.path), "Destination exists. Choose another name")
    let staging = dir.appendingPathComponent(".motionkit-" + job.id, isDirectory: true)
    try require(staging.resolvingSymlinksInPath().path == staging.path, "Invalid staging path")
    if !fm.fileExists(atPath: staging.path) {
      try fm.createDirectory(
        at: staging, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
    }
    let children = try fm.contentsOfDirectory(at: staging, includingPropertiesForKeys: [.isRegularFileKey])
    try require(
      children.allSatisfy {
        $0.lastPathComponent.hasPrefix("video.") && $0.resolvingSymlinksInPath().path == $0.path
          && (try? $0.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true
      }, "Inspect partial files before retry")
    var args =
      ytd + [
        "--continue", "--newline", "--progress", "--progress-template",
        "download:MK|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
        "--merge-output-format", "mp4", "-P", staging.path, "-o", "video.%(ext)s", "-f", selector,
      ]
    if let ffmpeg = tools.paths["ffmpeg"] {
      args += ["--ffmpeg-location", ffmpeg]
    } else {
      throw Problem("FFmpeg required")
    }
    if start > 0 || end != nil {
      args += ["--download-sections", "*\(start)-\(end ?? listing.duration)", "--force-keyframes-at-cuts"]
    }
    _ = try run("yt-dlp", args + ["--", url], timeout: 7200, report: { line in
      let parts = line.split(separator: "|")
      if parts.count == 4 && parts[0] == "MK" {
        try self.progress(
          number(parts[1].trimmingCharacters(in: CharacterSet(charactersIn: " %"))),
          String(parts[2]) + " · ETA " + parts[3])
      }
    })
    let file = staging.appendingPathComponent("video.mp4")
    try progress(99, "Verifying stream metadata")
    let out = try probe(file)
    let wanted = choice.contains("H.264") ? "h264" : choice.contains("AV1") ? "av1" : "hevc"
    try require(
      out.container.contains("mp4") && out.video == wanted && out.audio == "aac" && out.height == height
        && out.width > 0 && out.rate > 0 && abs(out.duration - length) < max(0.3, 2 / out.rate),
      "Downloaded streams or duration differ from selection. File retained in staging")
    try publish(file, to: target)
    _ = rmdir(staging.path)
    var fields = out.fields
    fields["path"] = target.path
    return fields
  }
}
