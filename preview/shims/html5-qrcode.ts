// Preview stand-in: the camera scanner isn't available in the preview. Paste a badge code instead.
export class Html5Qrcode {
  constructor(_id: string) {}
  async start(): Promise<void> { throw new Error('Camera scanning is not available in the preview.'); }
  async stop(): Promise<void> {}
}
