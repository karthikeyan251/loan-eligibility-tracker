export interface PutObjectParams {
  key: string;
  body: Buffer;
  contentType: string;
}

export interface StorageProvider {
  putObject(params: PutObjectParams): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  getSignedDownloadUrl(params: {
    key: string;
    fileName: string;
    mimeType: string;
    expiresInSeconds: number;
  }): Promise<string>;
}
