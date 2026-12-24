#!/opt/homebrew/bin/node
// Executed only inside a temporary fixture folder. This stub never makes network requests.
const assert = require('node:assert/strict')
const { basename } = require('node:path')
const args = process.argv.slice(2)
if (args.includes('--version') || args.includes('-version')) console.log('offline fixture')
else if (basename(process.argv[1]) === 'ffprobe') {
  if (args.at(-1).includes('invalid')) console.log('{"streams":false}')
  else
    console.log(
      JSON.stringify({
        format: { duration: '604800', format_name: 'mov' },
        streams: [
          { codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080, avg_frame_rate: '30/1' },
        ],
      }),
    )
} else {
  for (const flag of [
    '--ignore-config',
    '--no-plugin-dirs',
    '--no-playlist',
    '--no-cache-dir',
    '--no-overwrites',
  ])
    assert.ok(args.includes(flag))
  assert.ok(!args.includes('--cookies') && !args.includes('--cookies-from-browser'))
  assert.equal(args.at(-2), '--')
  if (args.includes('--dump-single-json')) {
    const id = args.at(-1).slice(-11)
    const formats = [
      {
        format_id: '22',
        vcodec: 'avc1',
        acodec: 'mp4a',
        protocol: 'https',
        height: 720,
        ext: 'mp4',
        filesize: 1800000,
      },
      {
        format_id: '35',
        vcodec: 'avc1',
        acodec: 'mp4a',
        protocol: 'https',
        height: 2160,
        has_drm: true,
        ext: 'mp4',
      },
    ]
    console.log(
      JSON.stringify({
        duration: 4,
        title: 'Synthetic test',
        categories: [id.startsWith('music') ? 'Music' : 'Education'],
        formats,
      }),
    )
  } else if (!args.includes('--write-thumbnail')) {
    assert.equal(args[args.indexOf('-f') + 1], '22')
    assert.ok(args.includes('--continue'))
    assert.equal(args[args.indexOf('--download-sections') + 1], '*1.0-3.0')
    // A successful child without a file must not be accepted as a completed job.
    console.log('MK|47%|1MB/s|00:02')
  }
}
