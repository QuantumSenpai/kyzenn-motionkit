import Foundation

func interval(_ f: Fields) throws -> (Double, Double?) {
  let a = f["from"] ?? ""
  let b = f["to"] ?? ""
  guard let start = Double(a.isEmpty ? "0" : a), start >= 0, start <= 86400 else {
    throw Problem("Invalid start time")
  }
  if b.isEmpty { return (start, nil) }
  guard let end = Double(b), end > start, end <= 86400 else { throw Problem("End must follow start") }
  return (start, end)
}
func canonical(_ raw: String) throws -> String {
  guard let url = URLComponents(string: raw), url.scheme == "https", url.user == nil, url.password == nil,
    url.port == nil, let host = url.host?.lowercased(),
    ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].contains(host),
    !(url.queryItems ?? []).contains(where: { $0.name == "list" })
  else { throw Problem("Use one HTTPS YouTube video without a playlist") }
  let path = url.path
  var id = ""
  if host == "youtu.be" {
    id = String(path.dropFirst())
  } else if path.hasPrefix("/shorts/") {
    id = String(path.dropFirst(8))
  } else if path == "/watch" {
    id = url.queryItems?.first(where: { $0.name == "v" })?.value ?? ""
  }
  try require(
    id.range(of: "^[a-zA-Z0-9_-]{11}$", options: .regularExpression) != nil && id.count == 11, "Invalid video ID")
  return "https://www.youtube.com/watch?v=" + id
}
func number(_ x: Any?) -> Double {
  let v = Double(String(describing: x ?? "")) ?? 0
  return v.isFinite ? v : 0
}
func fps(_ x: Any?) -> Double {
  let parts = (x as? String ?? "").split(separator: "/")
  guard parts.count == 2, number(parts[1]) > 0 else { return 0 }
  let value = number(parts[0]) / number(parts[1])
  return value.isFinite && value <= 1000 ? value : 0
}
struct Probe {
  let duration: Double, width: Int, height: Int, rate: Double, nominal: Double, video: String, audio: String,
    container: String, timecode: String, hdr: Bool, rotation: Int, sampleRate: Int, channels: Int
  init(_ data: Data) throws {
    guard let info = try JSONSerialization.jsonObject(with: data) as? JSON,
      let streams = info["streams"] as? [JSON], let format = info["format"] as? JSON
    else { throw Problem("Invalid stream metadata") }
    let v =
      streams.first {
        $0["codec_type"] as? String == "video" && number(($0["disposition"] as? JSON)?["attached_pic"]) == 0
      } ?? [:]
    let a = streams.first { $0["codec_type"] as? String == "audio" } ?? [:]
    let tags = v["tags"] as? JSON
    let side = v["side_data_list"] as? [JSON] ?? []
    timecode = (tags?["timecode"] ?? (format["tags"] as? JSON)?["timecode"]) as? String ?? ""
    duration = number(format["duration"])
    rate = fps(v["avg_frame_rate"])
    nominal = fps(v["r_frame_rate"])
    rotation = Int(
      number(side.first(where: { $0["rotation"] != nil })?["rotation"]).truncatingRemainder(dividingBy: 360))
    let w = number(v["width"])
    let h = number(v["height"])
    try require(
      duration > 0 && duration <= 604800 && w >= 0 && h >= 0 && w <= 65536 && h <= 65536,
      "Invalid duration or dimensions")
    width = Int(abs(rotation) == 90 ? h : w)
    height = Int(abs(rotation) == 90 ? w : h)
    video = v["codec_name"] as? String ?? ""
    audio = a["codec_name"] as? String ?? ""
    sampleRate = Int(min(768000, max(0, number(a["sample_rate"]))))
    channels = Int(min(256, max(0, number(a["channels"]))))
    container = format["format_name"] as? String ?? ""
    hdr =
      ["smpte2084", "arib-std-b67"].contains(v["color_transfer"] as? String ?? "")
      || v["color_primaries"] as? String == "bt2020"
      || side.contains { String(describing: $0["side_data_type"]).contains("DOVI") }
    try require(
      !container.isEmpty && (!audio.isEmpty || (!video.isEmpty && width > 0 && height > 0 && rate > 0)),
      "No usable streams")
  }
  var fields: Fields {
    [
      "duration": String(duration), "width": String(width), "height": String(height), "fps": String(rate),
      "codec": video, "audio": audio, "container": container, "timecode": timecode,
      "orientation": String(rotation), "sampleRate": String(sampleRate), "channels": String(channels),
      "hdr": hdr ? "yes" : "no", "vfr": abs(rate - nominal) > 0.05 ? "possible" : "unconfirmed",
    ]
  }
}
let localInput = [
  "-protocol_whitelist", "file", "-format_whitelist", "mov,matroska,webm,avi,mxf,wav,mp3,aac,flac,aiff,mpegts",
]
let ytd = [
  "--ignore-config", "--no-plugin-dirs", "--no-cache-dir", "--no-playlist", "--no-warnings", "--no-overwrites",
  "--retries", "2", "--socket-timeout", "15",
]
let codecs = [
  "MP4 H.264": "h264", "MOV H.264": "h264", "MP4 HEVC": "hevc", "MOV HEVC": "hevc", "ProRes Proxy": "prores",
  "ProRes LT": "prores", "ProRes 422": "prores", "WAV": "pcm_s16le", "MP3": "mp3", "AAC": "aac", "M4A": "aac",
  "MP4 Remux": "copy", "MOV Remux": "copy",
]
func checkSpace(_ available: Int64, _ needed: Int64) throws {
  try require(available >= needed + 33_554_432, "Insufficient space. Choose a larger destination")
}
extension Engine {
  func probe(_ url: URL) throws -> Probe {
    guard let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey]),
      values.isRegularFile == true, values.isSymbolicLink == false, (values.fileSize ?? 0) > 0
    else { throw Problem("Missing or empty media file") }
    return try Probe(
      run("ffprobe", ["-v", "error"] + localInput + ["-show_format", "-show_streams", "-of", "json", url.path]))
  }
  func perform(_ job: Job, _ mode: String) throws -> Fields {
    let f = job.options
    if job.task == "Metadata" || job.task == "Download" { return try download(job) }
    let src = try lock.withLock { try source(job.source) }
    if ["Dialogue", "Music"].contains(job.task) { return try audioSummary(job, src) }
    if job.task == "Analyse" { return try analyse(job, src, mode) }
    try require(["Convert", "Proxy", "Copy"].contains(job.task), "Invalid task")
    let dir = try destination(job)
    let name = try safeName((f["name"] ?? "").isEmpty ? src.deletingPathExtension().lastPathComponent : f["name"]!)
    let size = try src.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
    let free = try dir.resourceValues(forKeys: [.volumeAvailableCapacityKey]).volumeAvailableCapacity ?? 0
    if job.task == "Copy" {
      try checkSpace(Int64(free), Int64(size))
      let target = dir.appendingPathComponent(try safeName(src.lastPathComponent))
      let temp = dir.appendingPathComponent(".motionkit-" + UUID().uuidString)
      try require(fm.createFileExclusive(temp), "Temporary copy already exists")
      defer { try? fm.removeItem(at: temp) }
      let input = try FileHandle(forReadingFrom: src)
      let out = try FileHandle(forWritingTo: temp)
      defer {
        try? input.close()
        try? out.close()
      }
      var written = 0
      while let block = try input.read(upToCount: 1_048_576), !block.isEmpty {
        try out.write(contentsOf: block)
        written += block.count
        try progress(99 * Double(written) / Double(max(size, 1)), "Copying")
      }
      try require(written == size && size > 0, "Incomplete copy")
      try out.synchronize()
      _ = try lock.withLock { try source(job.source) }
      try publish(temp, to: target)
      return ["path": target.path]
    }
    let sourceInfo = try probe(src)
    let proxy = job.task == "Proxy"
    let format = f["format"] ?? "MP4 H.264"
    guard let codec = codecs[format] else { throw Problem("Select a supported output format") }
    let audioOnly = ["WAV", "MP3", "AAC", "M4A"].contains(format)
    let ext = audioOnly ? format.lowercased() : format.hasPrefix("MP4") ? "mp4" : "mov"
    let height = Int(f["resolution"] ?? "0") ?? -1
    try require(height == 0 || (64...8192).contains(height), "Choose a height between 64 and 8192")
    let (start, end) = try interval(f)
    let length = (end ?? sourceInfo.duration) - start
    try require(length > 0 && (end ?? 0) <= sourceInfo.duration + 0.001, "Trim range outside the source")
    try require(
      !proxy || (!audioOnly && codec != "copy" && start == 0 && end == nil && (f["fps"] ?? "").isEmpty),
      "Proxies must preserve the full source timing")
    try require(
      audioOnly ? !sourceInfo.audio.isEmpty : !sourceInfo.video.isEmpty, "Required source stream missing")
    try require(
      !sourceInfo.hdr || audioOnly || codec == "copy",
      "HDR or wide gamut detected. Remux or use a colour-managed workflow")
    let suffix = proxy ? "-proxy-" + String(job.signature.prefix(12)) : "-converted"
    let target = dir.appendingPathComponent(try safeName(name + suffix + "." + ext))
    let temp = dir.appendingPathComponent(".motionkit-" + UUID().uuidString + "." + ext)
    let audioCodec = ["MP3": "libmp3lame", "WAV": "pcm_s16le"][format] ?? "aac"
    let expectedAudio =
      sourceInfo.audio.isEmpty
      ? "" : codec == "copy" ? sourceInfo.audio : audioCodec == "libmp3lame" ? "mp3" : audioCodec
    let expectedVideo = audioOnly ? "" : codec == "copy" ? sourceInfo.video : codec
    let rate = f["fps"] ?? ""
    let supported = [
      "23.976": "24000/1001", "29.97": "30000/1001", "59.94": "60000/1001", "24": "24", "25": "25", "30": "30",
      "50": "50", "60": "60",
    ]
    let requested = Double(rate) ?? sourceInfo.rate
    try require(rate.isEmpty || supported[rate] != nil, "Unsupported frame rate")
    let desiredHeight = height == 0 ? sourceInfo.height : min(height, sourceInfo.height)
    let bitrate = Int(f["bitrate"] ?? "8000") ?? 0
    let sample = Int(f["rate"] ?? "48000") ?? 0
    let channels = Int(f["channels"] ?? "2") ?? 0
    let quality = Int(f["quality"] ?? "20") ?? 0
    try require(
      (100...200000).contains(bitrate) && [44100, 48000, 96000].contains(sample) && [1, 2].contains(channels)
        && (1...50).contains(quality), "Check bitrate, quality, sample rate and channels")
    func verify(_ url: URL) throws -> Fields {
      try require((try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0) > 0, "Empty output")
      let info = try probe(url)
      try require(
        info.video == expectedVideo && info.audio == expectedAudio
          && abs(info.duration - length) <= max(0.15, 2 / max(1, requested)), "Codec, duration or audio mismatch")
      let expectedContainer = ["mov": "mov", "mp4": "mp4", "m4a": "m4a"][ext] ?? ext
      try require(
        info.container.split(separator: ",").contains(Substring(expectedContainer)), "Container mismatch")
      if !audioOnly {
        try require(
          info.height == desiredHeight
            && abs(
              Double(info.width) * Double(sourceInfo.height) / Double(sourceInfo.width) - Double(desiredHeight))
              <= 3
            && abs(info.rate - requested) < max(0.15, requested * 0.01), "Output dimensions or rate mismatch")
        if proxy && !sourceInfo.timecode.isEmpty {
          try require(sourceInfo.timecode == info.timecode, "Proxy timecode mismatch")
        }
      } else {
        try require(info.sampleRate == sample && info.channels == channels, "Output audio settings mismatch")
      }
      var fields = info.fields
      fields["path"] = target.path
      return fields
    }
    if fm.fileExists(atPath: target.path) {
      try require(
        proxy && target.resolvingSymlinksInPath().path == target.path, "Output exists. Choose a new name")
      var verified = try verify(target)
      verified["reuse"] = "Verified existing proxy"
      return verified
    }
    let estimate = Int64(length * (codec == "prores" ? 18_000_000 : audioOnly ? 384000 : Double(bitrate) * 125))
    try checkSpace(Int64(free), estimate)
    var args = [
      "-nostdin", "-n", "-hide_banner", "-v", "error", "-progress", "pipe:1", "-nostats", "-filter_threads", "1",
      "-threads", "2",
    ]
    if start > 0 { args += ["-ss", String(start)] }
    args += localInput + ["-i", src.path]
    if end != nil { args += ["-t", String(length)] }
    args += ["-map_metadata", "0"]
    if codec == "copy" {
      try require(
        rate.isEmpty && height == 0 && start == 0 && end == nil, "Remux requires original size, duration and rate")
      args += ["-map", "0:V:0", "-map", "0:a?", "-c", "copy"]
    } else {
      if !audioOnly {
        args += ["-map", "0:V:0", "-vf", "scale=-2:" + String(desiredHeight)]
        if let fps = supported[rate] {
          args += ["-r", fps, "-fps_mode", "cfr"]
        } else {
          args += ["-fps_mode", "passthrough"]
        }
        if !sourceInfo.timecode.isEmpty && start == 0 && rate.isEmpty {
          args += ["-timecode", sourceInfo.timecode]
        }
      }
      if !sourceInfo.audio.isEmpty {
        args += ["-map", "0:a:0", "-c:a", audioCodec]
        if !proxy { args += ["-ar", String(sample), "-ac", String(channels)] }
      }
    }
    let cpu = codec == "h264" ? "libx264" : "libx265"
    let hw = codec + "_videotoolbox"
    func encode(_ accelerated: Bool) throws {
      var params = args
      if codec == "prores" {
        params += [
          "-c:v", "prores_ks", "-profile:v", format == "ProRes Proxy" ? "0" : format == "ProRes LT" ? "1" : "2",
          "-pix_fmt", "yuv422p10le",
        ]
      } else if !audioOnly && codec != "copy" {
        let encoder = accelerated ? hw : cpu
        try require(tools.encoders.contains(encoder), "Encoder unavailable: " + encoder)
        params += ["-c:v", encoder, "-pix_fmt", "yuv420p"]
        if accelerated {
          params += ["-allow_sw", "0", "-b:v", "\(bitrate)k"]
        } else {
          params += [
            "-preset", "veryfast", "-crf", String(quality), "-maxrate", "\(bitrate)k", "-bufsize", "\(bitrate*2)k",
          ]
          if codec == "hevc" { params += ["-x265-params", "pools=1:frame-threads=1:log-level=error"] }
        }
        if codec == "hevc" { params += ["-tag:v", "hvc1"] }
      }
      params += ["-threads", mode == "Eco" ? "1" : "2", temp.path]
      var elapsed = 0.0
      var diagnostic = ""
      do {
        _ = try run("ffmpeg", params, timeout: 7200, report: { line in
          if line.hasPrefix("out_time_us=") {
            elapsed = number(String(line.dropFirst(12))) / 1_000_000
          } else if line.hasPrefix("speed=") {
            let speed = number(line.dropFirst(6).trimmingCharacters(in: CharacterSet(charactersIn: " x")))
            let eta = speed > 0 ? " · ETA " + String(format: "%.0f", (length - elapsed) / speed) + " s" : ""
            try self.progress(elapsed / length * 100, line + eta)
          } else if !line.contains("=") {
            diagnostic = String(line.prefix(240))
          }
        })
      } catch { throw Problem(error.localizedDescription + " " + diagnostic) }
    }
    try require(
      !fm.fileExists(atPath: temp.path), "Interrupted stage exists. Inspect the destination before retrying")
    defer { try? fm.removeItem(at: temp) }
    let useHW = mode != "Eco" && tools.encoders.contains(hw)
    var accelerated = useHW
    do { try encode(useHW) } catch {
      guard useHW else { throw error }
      try progress(0, "Hardware unavailable. Retrying on CPU")
      accelerated = false
      try? fm.removeItem(at: temp)
      try encode(false)
    }
    try progress(99, "Verifying output")
    var fields = try verify(temp)
    fields["engine"] = accelerated ? hw : codec == "copy" ? "stream copy" : "CPU"
    _ = try lock.withLock { try source(job.source) }
    try publish(temp, to: target)
    return fields
  }
}
extension FileManager {
  func createFileExclusive(_ url: URL) -> Bool {
    do {
      try Data().write(to: url, options: .withoutOverwriting)
      return true
    } catch { return false }
  }
}
