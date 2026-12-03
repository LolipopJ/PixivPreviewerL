interface UgoiraFrame {
  file: string;
  delay: number;
}

interface ZipImagePlayerOptions {
  canvas: HTMLCanvasElement;
  source: string;
  metadata: { frames: UgoiraFrame[]; mime_type?: string };
  chunkSize: number;
  trailerBytes: number;
  cachedFrames?: Blob[];
  onFrameDecoded?: (frame: UgoiraFrame & { index: number; blob: Blob }) => void;
  onFirstFrame: (width: number, height: number) => void;
  onError: (error: unknown) => void;
}

interface ZipFileEntry {
  offset: number;
  size: number;
}

export default class ZipImagePlayer {
  private readonly options: ZipImagePlayerOptions;
  private readonly context: CanvasRenderingContext2D;
  private readonly requests = new Set<XMLHttpRequest>();
  private readonly files = new Map<string, ZipFileEntry>();
  private readonly images: HTMLImageElement[] = [];
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private frame = 0;
  private nextFrame = 0;
  private decoding = false;
  private buffer: ArrayBuffer | undefined;
  private head = 0;
  private nextHead = 0;
  private nextOffset = 0;
  private tail = 0;

  constructor(options: ZipImagePlayerOptions) {
    const context = options.canvas.getContext("2d");
    if (!context) throw new Error("Failed to get Ugoira canvas context");
    if (!options.metadata.frames.length)
      throw new Error("No frames in Ugoira metadata");
    this.options = options;
    this.context = context;
    if (options.cachedFrames) this.loadNextFrame();
    else this.loadZip();
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    clearTimeout(this.timer);
    for (const request of this.requests) request.abort();
    this.requests.clear();
    this.images.length = 0;
    this.buffer = undefined;
  }

  private fail(error: unknown): void {
    if (this.stopped) return;
    this.stop();
    this.options.onError(error);
  }

  private request(
    method: "HEAD" | "GET",
    onLoad: (xhr: XMLHttpRequest) => void,
    range?: [offset: number, length: number]
  ): void {
    const xhr = new XMLHttpRequest();
    xhr.open(method, this.options.source);
    if (method === "GET") xhr.responseType = "arraybuffer";
    if (range) {
      const [offset, length] = range;
      xhr.setRequestHeader("Range", `bytes=${offset}-${offset + length - 1}`);
    }
    xhr.addEventListener("load", () => {
      if (this.stopped) return;
      try {
        onLoad(xhr);
      } catch (error) {
        this.fail(error);
      }
    });
    xhr.addEventListener("error", () =>
      this.fail(new Error("Ugoira ZIP request failed"))
    );
    xhr.addEventListener("loadend", () => this.requests.delete(xhr), {
      once: true,
    });
    this.requests.add(xhr);
    xhr.send();
  }

  private loadZip(): void {
    this.request("HEAD", (xhr) => {
      if ((xhr.status < 200 || xhr.status >= 300) && xhr.status !== 304)
        throw new Error(
          `Ugoira ZIP length request failed (HTTP ${xhr.status})`
        );
      const size = Number(xhr.getResponseHeader("Content-Length"));
      if (!size) {
        this.loadBytes(() => this.loadDirectory());
        return;
      }
      this.buffer = new ArrayBuffer(size);
      this.tail = Math.max(0, size - this.options.trailerBytes);
      this.loadBytes(() => this.loadDirectory(), [this.tail, size - this.tail]);
    });
  }

  private loadBytes(
    onLoad: () => void,
    range?: [offset: number, length: number]
  ): void {
    this.request(
      "GET",
      (xhr) => {
        if (this.tail === 0 && this.head > 0) return;
        const bytes = xhr.response as ArrayBuffer;
        if (xhr.status === 200) {
          this.buffer = bytes;
          this.head = bytes.byteLength;
          this.tail = 0;
        } else {
          if (xhr.status !== 206 || !range)
            throw new Error(`Unexpected Ugoira ZIP status ${xhr.status}`);
          const [offset, length] = range;
          if (bytes.byteLength !== length)
            throw new Error("Unexpected Ugoira ZIP range length");
          new Uint8Array(this.buffer!).set(new Uint8Array(bytes), offset);
        }
        onLoad();
      },
      range
    );
  }

  private loadDirectory(): void {
    const buffer = this.buffer!;
    // Pixiv's ZIPs end with the fixed-length record and have no ZIP comment.
    const end = new DataView(buffer, buffer.byteLength - 22, 22);
    if (end.getUint32(0, true) !== 0x06054b50)
      throw new Error("End of ZIP central directory not found");

    const count = end.getUint16(10, true);
    const size = end.getUint32(12, true);
    const offset = end.getUint32(16, true);
    if (offset < this.tail) {
      this.loadBytes(() => {
        if (this.tail !== 0) this.tail = offset;
        this.readDirectory(offset, size, count);
      }, [offset, this.tail - offset]);
    } else {
      this.readDirectory(offset, size, count);
    }
  }

  private readDirectory(offset: number, size: number, count: number): void {
    const buffer = this.buffer!;
    const directory = new DataView(buffer, offset, size);
    const decoder = new TextDecoder();
    let position = 0;
    for (let i = 0; i < count; i++) {
      if (directory.getUint32(position, true) !== 0x02014b50)
        throw new Error("Invalid ZIP central directory signature");
      if (directory.getUint16(position + 10, true) !== 0)
        throw new Error("Unsupported ZIP compression method");

      const length = directory.getUint32(position + 24, true);
      const nameLength = directory.getUint16(position + 28, true);
      const extraLength = directory.getUint16(position + 30, true);
      const commentLength = directory.getUint16(position + 32, true);
      const entryOffset = directory.getUint32(position + 42, true);
      position += 46;
      const name = decoder.decode(
        new Uint8Array(buffer, offset + position, nameLength)
      );
      position += nameLength + extraLength + commentLength;
      this.files.set(name, { offset: entryOffset, size: length });
    }

    if (this.tail === 0) {
      this.head = buffer.byteLength;
      this.loadNextFrame();
    } else {
      // Keep at most two frame-data ranges in flight.
      this.loadNextChunk();
      this.loadNextChunk();
    }
  }

  private loadNextChunk(): void {
    const offset = this.nextOffset;
    if (offset >= this.tail) return;
    const length = Math.min(this.options.chunkSize, this.tail - offset);
    this.nextOffset += length;
    this.loadBytes(() => {
      if (this.tail === 0) {
        this.loadNextFrame();
        return;
      }
      if (offset === this.head) {
        this.head = this.nextHead || offset + length;
        this.nextHead = 0;
        if (this.head >= this.tail) this.head = this.buffer!.byteLength;
        this.loadNextFrame();
      } else {
        this.nextHead = offset + length;
      }
      this.loadNextChunk();
    }, [offset, length]);
  }

  private readFrame(file: string): Blob | undefined {
    const entry = this.files.get(file);
    if (!entry) throw new Error(`File ${file} not found in Ugoira ZIP`);
    if (this.head < entry.offset + 30) return;
    const buffer = this.buffer!;
    const header = new DataView(buffer, entry.offset, 30);
    const start =
      entry.offset +
      30 +
      header.getUint16(26, true) +
      header.getUint16(28, true);
    const end = start + entry.size;
    if (this.head < end) return;
    return new Blob([buffer.slice(start, end)], {
      type: this.options.metadata.mime_type ?? "image/png",
    });
  }

  private loadNextFrame(): void {
    if (this.stopped || this.decoding) return;
    const index = this.nextFrame;
    const metadata = this.options.metadata.frames[index];
    if (!metadata) return;
    const cached = this.options.cachedFrames;
    const blob = cached ? cached[index] : this.readFrame(metadata.file);
    if (!blob) return;
    if (!cached) this.options.onFrameDecoded?.({ ...metadata, index, blob });

    this.nextFrame++;
    this.decoding = true;
    const image = new Image();
    const url = URL.createObjectURL(blob);
    image.src = url;
    void image
      .decode()
      .then(() => {
        if (this.stopped) return;
        this.images[index] = image;
        this.decoding = false;
        if (this.timer === undefined) this.drawFrame();
        if (index === 0)
          this.options.onFirstFrame(image.naturalWidth, image.naturalHeight);
        if (this.nextFrame === this.options.metadata.frames.length)
          this.buffer = undefined;
        else this.loadNextFrame();
      })
      .catch((error) => this.fail(error))
      .finally(() => URL.revokeObjectURL(url));
  }

  private drawFrame(): void {
    const image = this.images[this.frame];
    if (!image) return;
    const { canvas } = this.options;
    const { naturalWidth: width, naturalHeight: height } = image;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    this.context.clearRect(0, 0, width, height);
    this.context.drawImage(image, 0, 0);
    const { frames } = this.options.metadata;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.frame = (this.frame + 1) % frames.length;
      this.drawFrame();
    }, frames[this.frame].delay);
  }
}
