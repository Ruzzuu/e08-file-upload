import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class S3Service implements OnModuleInit {
  private readonly logger = new Logger(S3Service.name);
  private s3Client: S3Client;
  private bucketName: string;
  private publicUrl: string;

  constructor() {
    // Validate required environment variables
    this.validateEnvironment();

    const region = process.env.AWS_REGION || 'us-east-1';
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID || '';
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || '';
    const endpoint = process.env.S3_ENDPOINT;

    this.bucketName = process.env.S3_BUCKET_NAME || '';
    this.publicUrl = process.env.S3_PUBLIC_URL || '';

    // Create S3 client configuration
    const s3Config: any = {
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
      forcePathStyle: true,
    };

    // Only add endpoint if provided (optional for real AWS S3)
    if (endpoint) {
      s3Config.endpoint = endpoint;
      this.logger.log(`Using custom S3 endpoint: ${endpoint}`);
    }

    this.s3Client = new S3Client(s3Config);
  }

  onModuleInit() {
    this.logger.log('S3Service initialized');
    this.logger.log(`Bucket: ${this.bucketName}`);
    this.logger.log(`Public URL: ${this.publicUrl}`);
  }

  private validateEnvironment(): void {
    const requiredVars = [
      'AWS_ACCESS_KEY_ID',
      'AWS_SECRET_ACCESS_KEY',
      'S3_BUCKET_NAME',
      'S3_PUBLIC_URL',
    ];

    const missing = requiredVars.filter((varName) => !process.env[varName]);

    if (missing.length > 0) {
      const errorMessage = `Missing required environment variables: ${missing.join(', ')}. Please check your .env file.`;
      this.logger.error(errorMessage);
      throw new Error(errorMessage);
    }
  }

  async generatePresignedUrl(
    fileExtension: string,
    contentType: string,
  ): Promise<{ uploadUrl: string; imagePath: string }> {
    const fileName = `${uuidv4()}.${fileExtension}`;
    const key = `posts/${fileName}`;

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(this.s3Client, command, {
      expiresIn: 3600,
    });

    return {
      uploadUrl,
      imagePath: key,
    };
  }
}
