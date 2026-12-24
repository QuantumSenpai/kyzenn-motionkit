import Foundation

struct Tools {
  var paths = [String: String]()
  var info = [JSON]()
  var encoders = Set<String>()
  let env = ["PATH": "/opt/homebrew/bin:/usr/bin:/bin", "LC_ALL": "C", "PYTHONNOUSERSITE": "1"]
  init() {
    for name in ["ffmpeg", "ffprobe", "yt-dlp"] {
      let path =
        arg(name) ?? ["/opt/homebrew/bin/", "/usr/local/bin/"].map { $0 + name }.first(where: fm.isExecutableFile)
        ?? "/opt/homebrew/bin/" + name
      var row: JSON = ["name": name, "path": path, "available": false]
      do {
        try require(
          path.hasPrefix("/") && URL(fileURLWithPath: path).lastPathComponent == name
            && fm.isExecutableFile(atPath: path), "Choose an executable named " + name + " with --" + name)
        let version = try capture(path, name == "yt-dlp" ? ["--ignore-config", "--version"] : ["-version"])
        row["version"] = String(version.prefix(while: { $0 != "\n" }))
        let arch = try capture("/usr/bin/file", ["-Lb", path])
        row["architecture"] = String(arch.prefix(145))
        if name == "ffmpeg" {
          let list = try capture(path, ["-hide_banner", "-encoders"])
          for id in [
            "libx264", "libx265", "prores_ks", "h264_videotoolbox", "hevc_videotoolbox", "aac", "libmp3lame",
            "pcm_s16le",
          ] where list.contains(" " + id + " ") { encoders.insert(id) }
          row["capabilities"] = encoders.sorted().joined(separator: ", ")
        } else {
          row["capabilities"] =
            name == "yt-dlp" ? "Single video metadata and download" : "Stream and container inspection"
        }
        paths[name] = path
        row["available"] = true
      } catch { row["error"] = error.localizedDescription }
      info.append(row)
    }
  }
  func capture(_ path: String, _ args: [String]) throws -> String {
    let p = Process()
    let pipe = Pipe()
    p.executableURL = URL(fileURLWithPath: path)
    p.arguments = args
    p.environment = env
    p.standardOutput = pipe
    p.standardError = pipe
    p.standardInput = FileHandle.nullDevice
    try p.run()
    DispatchQueue.global().asyncAfter(deadline: .now() + 10) { if p.isRunning { p.terminate() } }
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    p.waitUntilExit()
    try require(p.terminationStatus == 0, "Tool check failed. Verify permissions and version")
    return String(decoding: data, as: UTF8.self)
  }
}
