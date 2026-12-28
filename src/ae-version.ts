export const candidate = '0.3.0-amv.6'

// Also embedded verbatim in host.jsx by the build. Keep this function ES3.
export function aeVersion(raw: unknown) {
  var s = typeof raw === 'string' ? raw : ''
  var m = /^\s*(\d{1,3})\.(\d{1,3})((?:\.\d{1,6}){0,3})(?:x\d{1,7}|\s+Build\s+\d{1,7}|\s*\((?:Build\s+)?\d{1,7}\))?\s*$/i.exec(s)
  var normalized = m ? Number(m[1]) + '.' + Number(m[2]) + m[3] : ''
  var reason = !m ? 'Missing or malformed AE version' :
    Number(m[1]) !== 26 || Number(m[2]) < 5 || Number(m[2]) > 9 ? 'Outside AE 26.5–26.9' : ''
  return { raw: s, normalized: normalized, reason: reason }
}
