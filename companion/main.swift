import AppKit
import Foundation
import Network

let fm = FileManager.default
typealias JSON = [String: Any]
struct Problem: LocalizedError {
  let message: String
  init(_ message: String) { self.message = message }
  var errorDescription: String? { message }
}
func require(_ condition: Bool, _ message: String) throws { if !condition { throw Problem(message) } }
func arg(_ name: String) -> String? {
  let args = CommandLine.arguments
  guard let i = args.firstIndex(of: "--" + name), i + 1 < args.count else { return nil }
  return args[i + 1]
}
func directory(_ path: String) throws -> URL {
  let url = URL(fileURLWithPath: path).standardizedFileURL.resolvingSymlinksInPath()
  try require(
    url.path != "/" && (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true,
    "Select an existing folder")
  return url
}
func choose(_ prompt: String) throws -> URL {
  let panel = NSOpenPanel()
  panel.canChooseFiles = false
  panel.canChooseDirectories = true
  panel.canCreateDirectories = true
  panel.prompt = prompt
  NSApplication.shared.setActivationPolicy(.accessory)
  NSApplication.shared.activate(ignoringOtherApps: true)
  guard panel.runModal() == .OK, let url = panel.url else { throw Problem("No folder selected") }
  return try directory(url.path)
}
let port: UInt16 = 43871
let key = UUID().uuidString + UUID().uuidString
let io = DispatchQueue(label: "motionkit.http")
var connections = 0
let engine = try Engine()
func respond(_ c: NWConnection, _ code: Int, _ body: JSON, _ origin: String = "") {
  let data = (try? JSONSerialization.data(withJSONObject: body)) ?? Data("{}".utf8)
  var headers = [
    "HTTP/1.1 \(code) \(code == 200 ? "OK":"Error")", "Content-Type: application/json", "Connection: close",
    "Cache-Control: no-store", "Content-Length: \(data.count)",
  ]
  if !origin.isEmpty {
    headers += [
      "Access-Control-Allow-Origin: " + origin, "Access-Control-Allow-Methods: POST",
      "Access-Control-Allow-Headers: authorization, content-type",
    ]
  }
  c.send(
    content: Data((headers.joined(separator: "\r\n") + "\r\n\r\n").utf8) + data,
    completion: .contentProcessed { _ in c.cancel() })
}
func read(_ c: NWConnection, _ bytes: Data = Data()) {
  c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { part, _, finished, error in
    guard error == nil, let part else {
      c.cancel()
      return
    }
    var data = bytes
    data.append(part)
    guard data.count <= 70000 else { return respond(c, 413, [:]) }
    guard let sep = data.range(of: Data("\r\n\r\n".utf8)) else {
      if finished || data.count > 8192 { return respond(c, 400, [:]) }
      return read(c, data)
    }
    let lines = String(decoding: data[..<sep.lowerBound], as: UTF8.self).components(separatedBy: "\r\n")
    var fields = [String: String]()
    for line in lines.dropFirst() {
      let kv = line.split(separator: ":", maxSplits: 1)
      guard kv.count == 2 else { return respond(c, 400, [:]) }
      let name = kv[0].lowercased()
      guard fields[name] == nil else { return respond(c, 400, [:]) }
      fields[name] = kv[1].trimmingCharacters(in: .whitespaces)
    }
    let origin = fields["origin"] ?? ""
    guard fields["host"] == "127.0.0.1:\(port)", fields["transfer-encoding"] == nil,
      ["", "null", "file://", "uxp://com.kyzenn.motionkit", "http://127.0.0.1:4183"].contains(origin)
    else { return respond(c, 403, [:]) }
    if lines.first == "OPTIONS /v1 HTTP/1.1" { return respond(c, 200, [:], origin) }
    guard lines.first == "POST /v1 HTTP/1.1", fields["authorization"] == "Bearer " + key else {
      return respond(c, 401, ["error": "Pair again with the current session key"], origin)
    }
    guard let size = Int(fields["content-length"] ?? ""), (2...61440).contains(size) else {
      return respond(c, 400, [:], origin)
    }
    let payload = data.subdata(in: sep.upperBound..<data.count)
    if payload.count < size && !finished { return read(c, data) }
    guard payload.count == size else { return respond(c, 400, [:], origin) }
    do {
      let request = try Request.parse(payload)
      let result = try engine.handle(request)
      respond(c, 200, result, origin)
    } catch { respond(c, 400, ["error": error.localizedDescription], origin) }
  }
}
let params = NWParameters.tcp
params.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: port)!)
let server = try NWListener(using: params)
server.newConnectionHandler = { c in
  guard connections < 12 else {
    c.cancel()
    return
  }
  connections += 1
  c.stateUpdateHandler = { state in if case .cancelled = state { connections -= 1 } }
  c.start(queue: io)
  io.asyncAfter(deadline: .now() + 90) { c.cancel() }
  read(c)
}
server.stateUpdateHandler = { state in
  switch state {
  case .ready:
    print("MotionKit session key: " + key)
    fflush(stdout)
  case .failed(let error):
    fputs("Loopback unavailable: \(error)\n", stderr)
    exit(1)
  default: break
  }
}
let pressure = DispatchSource.makeMemoryPressureSource(eventMask: [.normal, .warning, .critical], queue: io)
pressure.setEventHandler { engine.pressure(pressure.data != .normal) }
pressure.resume()
let timer = DispatchSource.makeTimerSource(queue: io)
timer.schedule(deadline: .now() + 15, repeating: 15)
timer.setEventHandler { if engine.idle() { exit(0) } }
timer.resume()
server.start(queue: io)
RunLoop.main.run()
