import {
  BlobSource, canEncodeAudio, canEncodeVideo, Conversion, Input, MP4, Mp4OutputFormat,
  Output, Quality, StreamTarget, WEBM, WebMOutputFormat, type StreamTargetChunk,
} from "mediabunny";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { MAX_SOLUTION_VIDEO_BYTES } from "../solution-video-upload-contract";

const audioBitrate = 96_000;
const tooLarge = "ไฟล์หลังแปลงยังเกิน 2 GB กรุณาแบ่งเป็นคลิปสั้นลงหรือย่อไฟล์บนเครื่องก่อน";

export type ConvertedSolutionVideo = { file: File; release: () => Promise<void> };
export type SolutionVideoConversionMode = "balanced" | "fast";

export async function convertSolutionVideo(
  source: File, mode: SolutionVideoConversionMode, signal: AbortSignal, onProgress: (progress: number) => void,
): Promise<ConvertedSolutionVideo> {
  if (!globalThis.isSecureContext || !globalThis.VideoDecoder || !globalThis.VideoEncoder || !navigator.storage?.getDirectory) {
    throw new Error("เบราว์เซอร์นี้ยังแปลงวิดีโอไม่ได้ กรุณาใช้ Chrome หรือ Edge รุ่นล่าสุดบนคอมพิวเตอร์");
  }
  const convert = (allowHardwarePreference: boolean) =>
    encodeSolutionVideo(source, mode, signal, onProgress, allowHardwarePreference);
  try {
    return await convert(true);
  } catch (cause) {
    signal.throwIfAborted();
    if (!(cause instanceof HardwareEncodingError)) throw cause;
    onProgress(0);
    return convert(false);
  }
}

class HardwareEncodingError extends Error {}

async function encodeSolutionVideo(
  source: File, mode: SolutionVideoConversionMode, signal: AbortSignal, onProgress: (progress: number) => void,
  allowHardwarePreference: boolean,
): Promise<ConvertedSolutionVideo> {
  const input = new Input({ formats: [MP4, WEBM], source: new BlobSource(source) });
  let release: ConvertedSolutionVideo["release"] | undefined;
  let writable: FileSystemWritableFileStream | undefined;
  let keepOutput = false;
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error("เปิดคลิปไม่ได้ กรุณาเลือกไฟล์วิดีโอ MP4 หรือ WebM ที่เล่นได้");
    const audioTracks = await input.getAudioTracks();
    const duration = await input.getDurationFromMetadata() ?? await input.computeDuration();
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("อ่านความยาววิดีโอไม่ได้");
    signal.throwIfAborted();

    // Leave room for encoder variance and the container's seek index.
    const budget = Math.min(source.size, MAX_SOLUTION_VIDEO_BYTES) * 0.9 * 8 / duration;
    const targetBitrate = mode === "fast" ? 900_000 : 1_800_000;
    const bitrate = Math.min(targetBitrate, Math.floor(budget) - audioTracks.length * audioBitrate);
    if (bitrate < 500_000) {
      throw new Error("คลิปนี้ยาวเกินกว่าจะแปลงให้เล็กลงโดยยังอ่านตัวหนังสือได้ กรุณาแบ่งคลิปก่อน");
    }
    const sourceWidth = await video.getDisplayWidth();
    const sourceHeight = await video.getDisplayHeight();
    const limit = mode === "balanced" && bitrate >= 1_600_000 ? 1080 : 720;
    const scale = Math.min(1, limit / Math.min(sourceWidth, sourceHeight), limit * 16 / 9 / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(2, 2 * Math.floor(sourceWidth * scale / 2));
    const height = Math.max(2, 2 * Math.floor(sourceHeight * scale / 2));
    const videoOptions = { width, height, quality: new Quality({ bitrate }) };
    const audioOptions = { sampleRate: 48_000, numberOfChannels: 2, quality: new Quality({ bitrate: audioBitrate }) };
    const canUseAac = audioTracks.length === 0 || await canEncodeAudio("aac", audioOptions);
    const decoderConfig = allowHardwarePreference && canUseAac ? await video.getDecoderConfig() : null;
    const preferHardware = decoderConfig !== null && await VideoDecoder.isConfigSupported({
      ...decoderConfig, hardwareAcceleration: "prefer-hardware",
    }).then(({ supported }) => supported, () => false) && await canEncodeVideo("avc", {
      ...videoOptions, hardwareAcceleration: "prefer-hardware",
    });
    const useMp4 = canUseAac && (preferHardware || await canEncodeVideo("avc", videoOptions));
    const videoCodec = useMp4 ? "avc" : "vp9";
    const audioCodec = useMp4 ? "aac" : "opus";
    if (!useMp4 && (!await canEncodeVideo(videoCodec, videoOptions) ||
      (audioTracks.length > 0 && !await canEncodeAudio(audioCodec, audioOptions)))) {
      throw new Error("เบราว์เซอร์นี้เข้ารหัสวิดีโอไม่ได้ กรุณาลอง Chrome หรือ Edge รุ่นล่าสุดบนคอมพิวเตอร์");
    }

    const root = await navigator.storage.getDirectory();
    const folder = await root.getDirectoryHandle("webb-solution-video-conversions", { create: true });
    const extension = useMp4 ? "mp4" : "webm";
    const name = `${safeRandomUUID()}.${extension}`;
    release = () => folder.removeEntry(name).catch(() => {});
    const handle = await folder.getFileHandle(name, { create: true });
    const sink = await handle.createWritable();
    writable = sink;
    const target = new StreamTarget(new WritableStream<StreamTargetChunk>({
      write(chunk) {
        signal.throwIfAborted();
        if (chunk.position + chunk.data.byteLength > MAX_SOLUTION_VIDEO_BYTES) throw new Error(tooLarge);
        return sink.write(chunk);
      },
      close: () => sink.close(),
      abort: () => sink.abort(),
    }), { chunked: true });
    const output = new Output({
      format: useMp4 ? new Mp4OutputFormat({ fastStart: "reserve" }) : new WebMOutputFormat(),
      target,
    });
    const conversion = await Conversion.init({
      input, output, showWarnings: false, copy: false,
      video: {
        ...videoOptions, fit: "contain", codec: videoCodec, allowTransformationMetadata: false,
        hardwareAcceleration: preferHardware ? "prefer-hardware" : "no-preference",
      },
      audio: { ...audioOptions, codec: audioCodec },
    });
    if (!conversion.isValid || conversion.discardedTracks.length) {
      throw new Error("แปลงแทร็กภาพหรือเสียงของคลิปนี้ไม่ได้ กรุณาลองแปลงเป็น MP4 บนเครื่องก่อน");
    }
    const cancel = () => { void conversion.cancel().catch(() => {}); };
    signal.throwIfAborted();
    signal.addEventListener("abort", cancel, { once: true });
    try {
      conversion.onProgress = (progress) => onProgress(Math.min(99, Math.floor(progress * 100)));
      await conversion.execute();
    } catch (cause) {
      // Encoder support can change between probing and when WebCodecs opens the codec.
      if (preferHardware && cause instanceof DOMException &&
        (cause.name === "NotSupportedError" || cause.name === "EncodingError")) {
        throw new HardwareEncodingError(cause.message, { cause });
      }
      throw cause;
    } finally {
      signal.removeEventListener("abort", cancel);
    }
    signal.throwIfAborted();
    const saved = await handle.getFile();
    if (!saved.size) throw new Error("แปลงวิดีโอไม่สำเร็จ");
    if (saved.size > MAX_SOLUTION_VIDEO_BYTES) throw new Error(tooLarge);
    if (saved.size >= source.size) throw new Error("ไฟล์ที่แปลงไม่เล็กลง สามารถใช้ไฟล์ต้นฉบับได้");
    const file = new File([saved], `${source.name.replace(/\.[^.]+$/, "")}-compressed.${extension}`, {
      type: useMp4 ? "video/mp4" : "video/webm",
    });
    keepOutput = true;
    return { file, release };
  } finally {
    input.dispose();
    if (!keepOutput) {
      await writable?.abort().catch(() => {});
      await release?.();
    }
  }
}
