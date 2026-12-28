import Foundation

func audioRoles(_ fields: Fields) throws -> [String] {
  if fields["task"] == "Music" && fields["roles"] == "auto" { return [] }
  let roles = (fields["roles"] ?? "").components(separatedBy: ",")
  try require(roles.count <= 8 && (fields["task"] == "Music"
      ? Set(roles) == ["music"]
      : roles.contains("dialogue") && Set(roles).isSubset(of: ["dialogue", "music"])),
              "Specify dialogue or music for each channel")
  return roles
}

extension Engine {
  func audioSummary(_ job: Job, _ url: URL) throws -> Fields {
    let roles = try audioRoles(job.options)
    let meta = try probe(url)
    let channels = job.task == "Music" && job.options["roles"] == "auto" ? meta.channels : roles.count
    try require((1...8).contains(channels) && meta.channels == channels && meta.sampleRate > 0 && meta.duration <= 7201,
                "Missing channel or source exceeds two hours")
    let args = ["-nostdin", "-v", "error", "-xerror"] + localInput + [
      "-i", url.path, "-map", "0:a:0", "-ar", "16000", "-f", "s16le", "pipe:1",
    ]
    let music = job.task == "Music"
    var filtered = Array(repeating: 0, count: channels), bass = 0, treble = 0
    var priorBass = 0, priorTreble = 0, hits = [[Int]]()
    var partial: UInt8?
    var frames = 0, channel = 0, peak = 0, bucket = 0, peaks = [Int]()
    var quiet: Int?, gaps = [[Int]]()
    func closeGap(_ end: Int) throws {
      if let start = quiet, end - start >= 12800 {
        try require(gaps.count < 8192, "Too many gaps. Select a shorter stem")
        gaps.append([start, end])
      }
      quiet = nil
    }
    _ = try run("ffmpeg", args, timeout: max(120, meta.duration * 2), stream: { block in
      for byte in block {
        guard let low = partial else { partial = byte; continue }
        partial = nil
        let signed = Int(Int16(bitPattern: UInt16(low) | UInt16(byte) << 8))
        let value = abs(signed)
        if music {
          filtered[channel] += (signed - filtered[channel]) / 12
          bass = max(bass, abs(filtered[channel]))
          treble = max(treble, abs(signed - filtered[channel]))
        }
        if music || roles[channel] == "dialogue" { peak = max(peak, value) }
        channel += 1
        if channel < channels { continue }
        channel = 0
        frames += 1
        if frames % 160 != 0 { continue }
        // 10 ms windows, −42 dBFS close and −39 dBFS open. Never sum microphones.
        if music {
          let a = max(0, bass - priorBass), b = max(0, treble - priorTreble)
          if max(a, b) > 192 {
            if let last = hits.last, frames - 160 - last[0] < 800 {
              // Keep the strongest attack, even when a quiet pickup arrived first.
              if max(a, b) > max(last[1], last[2]) { hits[hits.count - 1] = [frames - 160, a, b] }
            } else {
              try require(hits.count < 32768, "Too many onsets. Choose a shorter stem")
              hits.append([frames - 160, a, b])
            }
          }
          priorBass = bass
          priorTreble = treble
          bass = 0
          treble = 0
        } else {
          if peak < 260 && quiet == nil { quiet = frames - 160 }
          if peak >= 368 { try closeGap(frames - 160) }
        }
        bucket = max(bucket, peak)
        peak = 0
        if frames % 16000 == 0 {
          try require(frames <= 7201 * 16000, "Decoded audio too long")
          peaks.append(bucket)
          bucket = 0
          try self.progress(99 * Double(frames) / 16000 / meta.duration, music ? "Scanning music" : "Scanning dialogue")
        }
      }
    })
    try require(partial == nil && channel == 0 && frames > 0 && abs(Double(frames)/16000 - meta.duration) < 0.1,
                "Incomplete audio or unaligned duration")
    try closeGap(frames - frames % 160)
    if frames % 16000 != 0 { peaks.append(max(bucket, peak)) }
    _ = try lock.withLock { try source(job.source) }
    if music {
      return ["rate": "16000", "samples": String(frames), "mode": "onsets",
              "hits": String(decoding: try JSONEncoder().encode(hits), as: UTF8.self)]
    }
    return ["rate": "16000", "samples": String(frames), "sourceRate": String(meta.sampleRate),
            "gaps": String(decoding: try JSONEncoder().encode(gaps), as: UTF8.self),
            "peaks": String(decoding: try JSONEncoder().encode(peaks), as: UTF8.self), "mode": "review"]
  }
}
