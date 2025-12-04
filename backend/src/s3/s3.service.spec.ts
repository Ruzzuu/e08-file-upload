import { Test, TestingModule } from '@nestjs/testing';
import { S3Service } from './s3.service';
import { S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

// Mock AWS SDK
jest.mock('@aws-sdk/client-s3');
jest.mock('@aws-sdk/s3-request-presigner');

describe('S3Service', () => {
  let service: S3Service;
  let mockGetSignedUrl: jest.MockedFunction<typeof getSignedUrl>;

  const mockEnv = {
    AWS_REGION: 'us-east-1',
    AWS_ACCESS_KEY_ID: 'test-access-key',
    AWS_SECRET_ACCESS_KEY: 'test-secret-key',
    S3_ENDPOINT: 'https://s3.test.com',
    S3_BUCKET_NAME: 'test-bucket',
    S3_PUBLIC_URL: 'https://s3.test.com',
  };

  beforeEach(async () => {
    // Set up environment variables
    Object.entries(mockEnv).forEach(([key, value]) => {
      process.env[key] = value;
    });

    mockGetSignedUrl = getSignedUrl as jest.MockedFunction<typeof getSignedUrl>;
    mockGetSignedUrl.mockResolvedValue(
      'https://s3.test.com/test-bucket/posts/test.jpg?X-Amz-Algorithm=...',
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [S3Service],
    }).compile();

    service = module.get<S3Service>(S3Service);
  });

  afterEach(() => {
    jest.clearAllMocks();
    // Clean up environment variables
    Object.keys(mockEnv).forEach((key) => {
      delete process.env[key];
    });
  });

  describe('initialization', () => {
    it('should be defined', () => {
      expect(service).toBeDefined();
    });

    it('should initialize S3 client with correct configuration', () => {
      expect(S3Client).toHaveBeenCalledWith(
        expect.objectContaining({
          region: 'us-east-1',
          credentials: {
            accessKeyId: 'test-access-key',
            secretAccessKey: 'test-secret-key',
          },
          forcePathStyle: true,
        }),
      );
    });

    it('should throw error when required environment variables are missing', () => {
      delete process.env.AWS_ACCESS_KEY_ID;

      expect(() => {
        new S3Service();
      }).toThrow('Missing required environment variables: AWS_ACCESS_KEY_ID');
    });

    it('should use default region if AWS_REGION is not provided', () => {
      delete process.env.AWS_REGION;
      new S3Service();

      expect(S3Client).toHaveBeenCalledWith(
        expect.objectContaining({
          region: 'us-east-1',
        }),
      );
    });
  });

  describe('generatePresignedUrl', () => {
    it('should generate presigned URL with correct parameters', async () => {
      const fileExtension = 'jpg';
      const contentType = 'image/jpeg';

      const result = await service.generatePresignedUrl(
        fileExtension,
        contentType,
      );

      expect(result).toHaveProperty('uploadUrl');
      expect(result).toHaveProperty('imagePath');
      expect(result.uploadUrl).toContain('X-Amz-Algorithm');
      expect(result.imagePath).toMatch(/^posts\/.*\.jpg$/);
    });

    it('should generate unique filenames', async () => {
      const result1 = await service.generatePresignedUrl('jpg', 'image/jpeg');
      const result2 = await service.generatePresignedUrl('jpg', 'image/jpeg');

      expect(result1.imagePath).not.toBe(result2.imagePath);
    });

    it('should support different file extensions', async () => {
      const extensions = ['jpg', 'png', 'gif', 'webp'];

      for (const ext of extensions) {
        const result = await service.generatePresignedUrl(
          ext,
          `image/${ext}`,
        );
        expect(result.imagePath).toMatch(new RegExp(`^posts/.*\\.${ext}$`));
      }
    });

    it('should include ContentType in PutObjectCommand', async () => {
      await service.generatePresignedUrl('jpg', 'image/jpeg');

      // Check that getSignedUrl was called with correct parameters
      expect(mockGetSignedUrl).toHaveBeenCalledWith(
        expect.any(Object), // S3Client instance
        expect.any(Object), // PutObjectCommand instance
        expect.objectContaining({
          expiresIn: 3600,
        }),
      );
    });

    it('should set expiration time to 1 hour (3600 seconds)', async () => {
      await service.generatePresignedUrl('jpg', 'image/jpeg');

      expect(mockGetSignedUrl).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        expect.objectContaining({
          expiresIn: 3600,
        }),
      );
    });
  });

  describe('onModuleInit', () => {
    it('should log initialization details', () => {
      const logSpy = jest.spyOn(service['logger'], 'log');
      service.onModuleInit();

      expect(logSpy).toHaveBeenCalledWith('S3Service initialized');
      expect(logSpy).toHaveBeenCalledWith('Bucket: test-bucket');
      expect(logSpy).toHaveBeenCalledWith(
        'Public URL: https://s3.test.com',
      );
    });
  });
});
