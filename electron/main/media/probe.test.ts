import { describe, expect, it } from 'vitest';
import { parseFfprobeJson, parseMdlsOutput } from './probe';

describe('P4b.1 Media metadata prober', () => {
  it('parses ffprobe JSON duration, fps, and dimensions', () => {
    const json = JSON.stringify({
      format: { duration: '14.62' },
      streams: [
        { codec_type: 'audio', sample_rate: '48000' },
        { codec_type: 'video', width: 1920, height: 1080, avg_frame_rate: '30000/1001', r_frame_rate: '30/1' },
      ],
    });
    expect(parseFfprobeJson(json)).toEqual({
      durationSec: 15,
      fps: 29.97,
      width: 1920,
      height: 1080,
    });
  });

  it('handles malformed ffprobe JSON safely', () => {
    expect(parseFfprobeJson('not json')).toEqual({});
  });

  it('parses macOS mdls output for duration and dimensions', () => {
    const raw = `
kMDItemDurationSeconds = 42.4
kMDItemPixelHeight     = 1920
kMDItemPixelWidth      = 1080
`;
    expect(parseMdlsOutput(raw)).toEqual({
      durationSec: 42,
      width: 1080,
      height: 1920,
    });
  });

  it('ignores (null) fields in mdls output', () => {
    const raw = `
kMDItemDurationSeconds = (null)
kMDItemPixelHeight     = 2000
kMDItemPixelWidth      = 1600
`;
    expect(parseMdlsOutput(raw)).toEqual({
      width: 1600,
      height: 2000,
    });
  });
});
