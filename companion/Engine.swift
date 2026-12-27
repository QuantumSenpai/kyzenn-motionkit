import AppKit
import CryptoKit
import Foundation

typealias Fields = [String: String]
func digest(_ string: String) -> String {
  SHA256.hash(data: Data(string.utf8)).map { String(format: "%02x", $0) }.joined()
}
func safeName(_ name: String) throws -> String {
  try require(
    !name.isEmpty && !name.hasPrefix(".") && name.utf8.count <= 190 && !name.contains("/") && !name.contains(":")
      && !name.contains("\\") && name.rangeOfCharacter(from: .controlCharacters) == nil,
    "Use a plain filename without paths or control characters")
  return name
}
struct Request {
  var op: String
  var f: Fields
  static func parse(_ data: Data) throws -> Request {
    var f = try JSONDecoder().decode(Fields.self, from: data)
    guard let op = f.removeValue(forKey: "op") else { throw Problem("Expected an operation") }
    let schema = [
      "doctor": "", "status": "", "tools": "", "pick": "kind", "list": "", "thumb": "id", "cancel": "id",
      "retry": "id", "reveal": "id folder", "clear": "", "profile": "name cache",
      "review": "id decision category from to", "export": "name", "forget": "",
      "queue":
        "task ids url rights format resolution fps bitrate quality rate channels from to name folder samples roles",
    ]
    guard let keys = schema[op], Set(f.keys).isSubset(of: keys.split(separator: " ").map(String.init)) else {
      throw Problem("Unsupported operation or parameter")
    }
    for (name, value) in f { try require(value.count <= (name == "ids" ? 40000 : 1024), "Parameter too long") }
    return Request(op: op, f: f)
  }
}
struct Asset: Codable {
  let id: String, path: String, size: Int64
  var name: String { URL(fileURLWithPath: path).lastPathComponent }
  static func load(_ url: URL, root: URL) throws -> Asset {
    let values = try url.resourceValues(forKeys: [
      .fileSizeKey, .contentModificationDateKey, .isRegularFileKey, .isSymbolicLinkKey,
    ])
    try require(
      values.isRegularFile == true && values.isSymbolicLink == false
        && url.resolvingSymlinksInPath().path.hasPrefix(root.path + "/"), "File moved or outside selected folder")
    let size = Int64(values.fileSize ?? 0)
    let id = digest(
      url.path + "|" + String(size) + "|" + String(values.contentModificationDate?.timeIntervalSince1970 ?? 0))
    return Asset(id: id, path: url.path, size: size)
  }
}
struct Job: Codable {
  var id = UUID().uuidString
  var task: String, source: String, name: String, options: Fields
  var state = "Queued", progress = 0.0, attempts = 0, detail = "", result = Fields(), ms = 0
  var output: String? { result["path"] }
  var active: Bool { ["Queued", "Preparing", "Running", "Cancelling"].contains(state) }
  var signature: String {
    digest(
      task + "|" + source + "|" + options.keys.sorted().map { $0 + "=" + options[$0]! }.joined(separator: "|"))
  }
}
struct Ledger: Codable {
  var version = 1, jobs = [Job](), reviews = [String: Fields](), profile = "Balanced", cache = 96
}
func jsonObject<T: Encodable>(_ value: T) throws -> Any {
  try JSONSerialization.jsonObject(with: JSONEncoder().encode(value))
}
let imageTypes = ["jpg", "jpeg", "heic", "png", "heif"]
let videoTypes = ["mp4", "mov", "m4v", "mxf", "webm", "mkv"]
let audioTypes = ["wav", "aac", "mp3", "m4a", "flac", "aif", "aiff"]
let mediaTypes = imageTypes + videoTypes + audioTypes

final class Engine {
  let lock = NSRecursiveLock(), worker = DispatchQueue(label: "motionkit.jobs", qos: .utility)
  let home: URL
  var input: URL?, output: URL?, catalog = [String: Asset](), ledger = Ledger(), tools = Tools()
  var current: String?, child: Process?, warning = "", constrained = false, last = Date()
  var file: URL { home.appendingPathComponent(digest((input?.path ?? "") + "|" + (output?.path ?? "")) + ".json") }
  var thermal: Bool { ProcessInfo.processInfo.thermalState.rawValue >= 2 }
  var profile: String { constrained || thermal ? "Eco" : ledger.profile }
  var cache: URL { home.appendingPathComponent("thumbs") }
  var active: Bool { current != nil || ledger.jobs.contains(where: { $0.active }) }
  init() throws {
    home =
      arg("state").map { URL(fileURLWithPath: $0) }
      ?? fm.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Kyzenn MotionKit")
    if let p = arg("input") { input = try directory(p) }
    if let p = arg("output") { output = try directory(p) }
    try fm.createDirectory(at: cache, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    load()
  }
  func load() {
    ledger = Ledger()
    catalog = [:]
    warning = ""
    if fm.fileExists(atPath: file.path) {
      do {
        let decoded = try JSONDecoder().decode(Ledger.self, from: Data(contentsOf: file))
        try require(
          decoded.version == 1 && (8...512).contains(decoded.cache) && decoded.jobs.count <= 500
            && decoded.jobs.allSatisfy { UUID(uuidString: $0.id) != nil }, "Unknown library version")
        ledger = decoded
        for i in ledger.jobs.indices where ledger.jobs[i].active {
          ledger.jobs[i].state = "Interrupted"
          ledger.jobs[i].detail = "Refresh files, then retry"
        }
      } catch {
        let backup = file.appendingPathExtension(UUID().uuidString + ".backup")
        do {
          try fm.moveItem(at: file, to: backup)
          warning = "Unreadable history retained at " + backup.path
        } catch { warning = "Storage unavailable. History is read-only" }
      }
    }
  }
  func persist() throws {
    try require(!warning.contains("read-only"), warning)
    try JSONEncoder().encode(ledger).write(to: file, options: .atomic)

  }
  func pressure(_ value: Bool) {
    lock.withLock {
      constrained = value
      if !value { start() }
    }
  }
  func idle() -> Bool {
    lock.withLock {
      start()
      return !active && Date().timeIntervalSince(last) > 600
    }
  }
  func scan() throws {
    guard let root = input else { throw Problem("Choose a source folder") }
    try require(try directory(root.path) == root, "Reconnect the selected drive")
    guard
      let files = fm.enumerator(
        at: root, includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey],
        options: [.skipsHiddenFiles, .skipsPackageDescendants])
    else { throw Problem("Cannot inspect source folder") }
    var found = [String: Asset]()
    var visited = 0
    for case let url as URL in files {
      visited += 1
      if visited > 10000 || found.count >= 1000 {
        warning = "Showing first 1000 files or 10000 entries. Select a smaller folder"
        break
      }
      if url == output || (try? url.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) == true {
        files.skipDescendants()
        continue
      }
      if mediaTypes.contains(url.pathExtension.lowercased()), let a = try? Asset.load(url, root: root) {
        found[a.id] = a
      }
    }
    catalog = found
  }
  func source(_ id: String) throws -> URL {
    guard let a = catalog[id], let root = input else { throw Problem("Refresh the selected files") }
    let url = URL(fileURLWithPath: a.path)
    try require(try Asset.load(url, root: root).id == id, "Source changed. Refresh files")
    return url
  }
  func destination(_ job: Job) throws -> URL {
    let base: URL
    if let output {
      base = try directory(output.path)
      try require(base == output, "Destination moved")
    } else {
      let dir = job.task == "Download" ? "Downloads/YouTube" : "Movies/MotionKit"
      base = fm.homeDirectoryForCurrentUser.appendingPathComponent(dir, isDirectory: true)
      try require(base.resolvingSymlinksInPath().path == base.path, "Select the real destination folder")
      try fm.createDirectory(at: base, withIntermediateDirectories: true)
    }
    let folder = job.options["folder"] ?? ""
    if folder.isEmpty { return base }
    let sub = base.appendingPathComponent(try safeName(folder), isDirectory: true)
    try require(sub.resolvingSymlinksInPath().path == sub.path, "Destination may not be a link")
    try fm.createDirectory(at: sub, withIntermediateDirectories: true)
    return sub
  }
  func handle(_ req: Request) throws -> JSON {
    lock.lock()
    defer { lock.unlock() }
    last = Date()
    let f = req.f
    let id = f["id"] ?? ""
    let idx = ledger.jobs.firstIndex { $0.id == id }
    switch req.op {
    case "pick":
      try require(!active, "Wait for the queue before switching folders")
      let isInput = f["kind"] == "input"
      try require(isInput || f["kind"] == "output", "Choose input or output")
      let root = try DispatchQueue.main.sync { try choose(isInput ? "Choose media" : "Choose destination") }
      if isInput { input = root } else { output = root }
      load()
    case "list":
      try scan()
      return ["assets": try jsonObject(catalog.values.sorted { $0.path < $1.path })]
    case "doctor":
      var findings = [String]()
      if let root = input {
        if !fm.fileExists(atPath: root.path) {
          findings.append("Error · Input disconnected. Reconnect the drive and refresh files.")
        } else {
          for a in catalog.values.prefix(300) {
            if (try? source(a.id)) == nil {
              findings.append("Error · " + a.name + " missing or changed. Refresh before processing.")
            }
          }
          let hidden = ["cr2", "cr3", "raf", "arw", "dng", "raw", "r3d", "braw"]
          if let files = try? fm.contentsOfDirectory(
            at: root, includingPropertiesForKeys: nil, options: .skipsHiddenFiles)
          {
            for v in files.prefix(300) where hidden.contains(v.pathExtension.lowercased()) {
              findings.append(
                "Review · " + v.lastPathComponent + " requires a separate decoder. Export a supported copy.")
            }
          }
        }
      }
      for job in ledger.jobs.suffix(300) where job.state == "Completed" {
        if let path = job.output, !fm.fileExists(atPath: path) {
          findings.append(
            "Error · " + job.task + " missing · " + URL(fileURLWithPath: path).lastPathComponent
              + ". Check storage before regenerating.")
        }
      }
      return ["findings": Array(findings.prefix(100)), "total": findings.count]
    case "tools":
      try require(!active, "Wait for jobs to finish")
      tools = Tools()
    case "queue": try enqueue(f)
    case "cancel", "retry":
      guard let i = idx else { throw Problem("Unknown job") }
      if req.op == "cancel" {
        try require(ledger.jobs[i].active, "Job already ended")
        ledger.jobs[i].state = current == id ? "Cancelling" : "Cancelled"
        if current == id, let child { stop(child) }
      } else {
        try require(
          ["Failed", "Interrupted", "Cancelled"].contains(ledger.jobs[i].state) && ledger.jobs[i].attempts < 4,
          "Retry unavailable or exhausted")
        let signature = ledger.jobs[i].signature
        try require(!ledger.jobs.contains { $0.active && $0.signature == signature }, "Already queued")
        if !["Download", "Metadata"].contains(ledger.jobs[i].task) { _ = try source(ledger.jobs[i].source) }
        ledger.jobs[i].state = "Queued"
        ledger.jobs[i].detail = ""
        ledger.jobs[i].progress = 0
      }
      try persist()
      start()
    case "profile":
      guard let name = f["name"], ["Eco", "Balanced", "Performance"].contains(name),
        let mb = Int(f["cache"] ?? "96"), (8...512).contains(mb)
      else { throw Problem("Choose a profile and 8–512 MB cache") }
      ledger.profile = name
      ledger.cache = mb
      try persist()
      prune()
    case "review":
      _ = try source(id)
      try require(
        ["Accept", "Reject", "Favourite", "Review"].contains(f["decision"] ?? ""), "Choose a review decision")
      if let name = f["category"], !name.isEmpty { _ = try safeName(name) }
      let (start, end) = try interval(f)
      if let duration = ledger.jobs.last(where: {
        $0.source == id && $0.task == "Analyse" && $0.state == "Completed"
      })?.result["duration"], let seconds = Double(duration) {
        try require(start < seconds && (end ?? seconds) <= seconds, "Use an in/out range within the clip")
      }
      ledger.reviews[id] = f
      try persist()
    case "thumb":
      try require(catalog[id] != nil || idx != nil, "Unknown asset")
      let url = cache.appendingPathComponent(id + ".jpg")
      try require(
        (try? url.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) == false, "Invalid cache entry")
      return ["image": try Data(contentsOf: url).base64EncodedString()]
    case "clear":
      try require(!active, "Wait for jobs")
      prune(all: true)
    case "forget":
      try require(!active, "Wait for jobs")
      ledger.jobs = []
      try persist()
    case "export":
      let job = Job(task: "Export", source: "", name: "", options: [:])
      let dir = try destination(job)
      let url = dir.appendingPathComponent(try safeName(f["name"] ?? "Selections") + ".json")
      let selected = try ledger.reviews.values.filter { ["Accept", "Favourite"].contains($0["decision"]) }.map {
        review in
        var data = review
        data["path"] = try source(review["id"] ?? "").path
        return data
      }
      try require(!selected.isEmpty, "Accept media first")
      try JSONEncoder().encode(selected).write(to: url, options: .withoutOverwriting)
      return ["path": url.path]
    case "reveal":
      guard let i = idx, let path = ledger.jobs[i].output else { throw Problem("No output") }
      let url = URL(fileURLWithPath: path)
      let root = try destination(ledger.jobs[i])
      try require(
        url.deletingLastPathComponent().path == root.path && url.resolvingSymlinksInPath().path == path
          && fm.fileExists(atPath: path), "Output moved")
      DispatchQueue.main.async {
        NSWorkspace.shared.activateFileViewerSelecting([f["folder"] == "yes" ? root : url])
      }
    case "status": break
    default: throw Problem("Unsupported command")
    }
    let volume = output ?? home
    if !fm.fileExists(atPath: volume.path) {
      warning = "Destination disconnected. Reconnect it before retrying."
    } else if warning.hasPrefix("Destination disconnected") {
      warning = ""
    }
    let space =
      (try? (output ?? home).resourceValues(forKeys: [.volumeAvailableCapacityKey]).volumeAvailableCapacity) ?? 0
    return [
      "ledger": try jsonObject(ledger), "input": input?.path ?? "", "output": output?.path ?? "",
      "tools": tools.info, "warning": warning, "free": space, "pressure": thermal || constrained,
      "thermal": ProcessInfo.processInfo.thermalState.rawValue, "profile": profile,
    ]
  }
  func enqueue(_ f: Fields) throws {
    guard let task = f["task"], ["Music", "Dialogue", "Analyse", "Convert", "Proxy", "Copy", "Metadata", "Download"].contains(task)
    else { throw Problem("Unsupported job") }
    var options = f
    options.removeValue(forKey: "ids")
    if let name = f["name"], !name.isEmpty { _ = try safeName(name) }
    if let folder = f["folder"], !folder.isEmpty { _ = try safeName(folder) }
    _ = try interval(f)
    let online = ["Metadata", "Download"].contains(task)
    var ids = (f["ids"] ?? "").split(separator: ",").map(String.init)
    if online {
      try require(f["rights"] == "yes", "Confirm permitted non-music video")
      let url = try canonical(f["url"] ?? "")
      ids = [url]
      options["url"] = url
    } else {
      try require(f["url"] == nil, "Local media only")
    }
    if ["Dialogue", "Music"].contains(task) {
      try require(ids.count == 1 && Set(f.keys).isSubset(of: ["ids", "task", "roles"]), "Choose one aligned stem")
      _ = try audioRoles(f)
    }
    if task == "Analyse" {
      try require(
        ids.allSatisfy { id in
          guard let entry = catalog[id] else { return false }
          return (imageTypes + videoTypes).contains(URL(fileURLWithPath: entry.path).pathExtension.lowercased())
        }, "Choose photos or video clips for analysis")
    }
    if !online && task != "Copy" && ids.count > 1 && !(f["name"] ?? "").isEmpty {
      throw Problem("Leave base name blank for batches")
    }
    try require(
      !ids.isEmpty && ids.count <= 200 && ledger.jobs.count + ids.count <= 500,
      "Select 1–200 files. Clear history at 500 jobs")
    var added = [Job]()
    var signatures = Set(ledger.jobs.filter { $0.active }.map { $0.signature })
    for id in ids {
      let name = online ? id : try source(id).lastPathComponent
      let job = Job(task: task, source: id, name: name, options: options)
      if signatures.insert(job.signature).inserted { added.append(job) }
    }
    try require(!added.isEmpty, "Already queued")
    ledger.jobs += added
    do { try persist() } catch {
      ledger.jobs.removeLast(added.count)
      throw error
    }
    start()
  }
  func start() {
    guard current == nil, !thermal, !constrained, let i = ledger.jobs.firstIndex(where: { $0.state == "Queued" })
    else { return }
    ledger.jobs[i].state = "Preparing"
    ledger.jobs[i].attempts += 1
    let job = ledger.jobs[i]
    let mode = profile
    current = job.id
    worker.async { [self] in
      let began = Date()
      var result = Fields()
      var failure = ""
      do {
        try progress(0, "Preparing")
        result = try perform(job, mode)
      } catch { failure = error.localizedDescription }
      lock.withLock {
        var finished = ledger.jobs[i]
        if ["Dialogue", "Music"].contains(job.task) && finished.state == "Cancelling" {
          failure = "Cancelled"
          result = [:]
        }
        finished.ms = Int(Date().timeIntervalSince(began) * 1000)
        finished.state = failure.isEmpty ? "Completed" : finished.state == "Cancelling" ? "Cancelled" : "Failed"
        finished.detail = failure
        finished.result = result
        if failure.isEmpty { finished.progress = 100 }
        ledger.jobs[i] = finished
        current = nil
        last = Date()
        do { try persist() } catch { warning = error.localizedDescription }
        start()
      }
    }
  }
  func publish(_ stage: URL, to target: URL) throws {
    try lock.withLock {
      try progress(99, "Committing verified output")
      let values = try stage.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
      try require(
        values.isRegularFile == true && values.isSymbolicLink == false && (values.fileSize ?? 0) > 0,
        "Missing or empty output")
      try require(
        renamex_np(stage.path, target.path, UInt32(RENAME_EXCL)) == 0,
        "Cannot commit output. Check destination, existing files and available space")
    }
  }
  func progress(_ value: Double, _ detail: String) throws {
    try lock.withLock {
      guard let i = ledger.jobs.firstIndex(where: { $0.id == current }), ledger.jobs[i].state != "Cancelling"
      else { throw Problem("Cancelled") }
      ledger.jobs[i].state = "Running"
      ledger.jobs[i].detail = detail
      if value.isFinite { ledger.jobs[i].progress = max(ledger.jobs[i].progress, min(99, value)) }
    }
  }
  func stop(_ p: Process) {
    guard p.isRunning else { return }
    let pid = p.processIdentifier
    if getpgid(pid) == pid { kill(-pid, SIGTERM) } else { p.terminate() }
    workerTimeout(p, 2, SIGKILL)
  }
  func workerTimeout(_ p: Process, _ delay: Double, _ signal: Int32) {
    DispatchQueue.global().asyncAfter(deadline: .now() + delay) { [weak p] in
      guard let p, p.isRunning else { return }
      let pid = p.processIdentifier
      kill(getpgid(pid) == pid ? -pid : pid, signal)
    }
  }
  func run(_ tool: String, _ args: [String], timeout: Double = 40, stream: ((Data) throws -> Void)? = nil, report: ((String) throws -> Void)? = nil) throws
    -> Data
  {
    guard let path = tools.paths[tool] else { throw Problem("Missing " + tool + ". Check Tools and rediscover") }
    let p = Process()
    let pipe = Pipe()
    p.executableURL = URL(fileURLWithPath: path)
    p.arguments = args
    p.environment = tools.env
    p.standardInput = FileHandle.nullDevice
    p.standardOutput = pipe
    p.standardError = stream == nil ? pipe : FileHandle.nullDevice
    p.qualityOfService = .utility
    try lock.withLock {
      try progress(0, tool)
      try p.run()
      child = p
    }
    defer { lock.withLock { child = nil } }
    workerTimeout(p, timeout, SIGKILL)
    var data = Data()
    do {
      while true {
        let block = autoreleasepool { pipe.fileHandleForReading.availableData }
        if block.isEmpty { break }
        if let stream { try stream(block); continue }
        data.append(block)
        if let report {
          while let e = data.firstIndex(of: 10) {
            try report(String(decoding: data[..<e], as: UTF8.self))
            data.removeSubrange(...e)
          }
        }
        try require(data.count <= 8 * 1024 * 1024, "Tool response exceeds 8 MB")
      }
    } catch {
      stop(p)
      pipe.fileHandleForReading.closeFile()
      p.waitUntilExit()
      throw error
    }
    p.waitUntilExit()
    try require(p.terminationStatus == 0, tool + " failed. " + String(decoding: data.suffix(320), as: UTF8.self))
    return data
  }
}
