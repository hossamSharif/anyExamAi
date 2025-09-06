// Web scraping types and interfaces
import { z } from 'zod';

// Core web scraping types
export type ScrapingMethod = 'CHEERIO' | 'PLAYWRIGHT';
export type ContentType = 'STATIC' | 'DYNAMIC';

// URL validation schema
export const urlValidationSchema = z.object({
  url: z.string().url('Invalid URL format'),
  checkAccessibility: z.boolean().default(true),
  respectRobots: z.boolean().default(true),
  userAgent: z.string().optional(),
});

export type URLValidationInput = z.infer<typeof urlValidationSchema>;

// URL validation result
export interface URLValidationResult {
  isValid: boolean;
  isAccessible: boolean;
  responseCode: number;
  contentType: string;
  robotsCompliant: boolean;
  canonicalUrl?: string;
  redirectUrl?: string;
  errors: string[];
  warnings: string[];
}

// Web scraping metadata
export interface WebScrapingMetadata {
  scraped_content_length: number;
  extraction_method: string;
  content_quality_score: number;
  ads_removed: boolean;
  navigation_filtered: boolean;
  last_modified: Date;
  source_title: string;
  source_description: string;
}

// Rate limiting configuration
export interface RateLimitConfig {
  maxRequestsPerMinute: number;
  maxRequestsPerHour: number;
  delayBetweenRequests: number;
  maxConcurrentRequests: number;
}

// Robots.txt parsing result
export interface RobotsInfo {
  isAllowed: boolean;
  crawlDelay?: number;
  disallowedPaths: string[];
  allowedPaths: string[];
  userAgent: string;
  sitemapUrls: string[];
}

// URL accessibility check result
export interface AccessibilityCheckResult {
  isAccessible: boolean;
  responseCode: number;
  responseTime: number;
  contentType: string;
  contentLength: number;
  lastModified?: string;
  serverHeaders: Record<string, string>;
  errors: string[];
}

// URL preprocessing result
export interface URLProcessingResult {
  originalUrl: string;
  processedUrl: string;
  canonicalUrl?: string;
  finalUrl: string;
  redirectChain: string[];
  hasRedirect: boolean;
  isCanonical: boolean;
}

// Web scraping service configuration
export interface WebScrapingConfig {
  defaultUserAgent: string;
  respectRobots: boolean;
  rateLimit: RateLimitConfig;
  timeout: number;
  retryAttempts: number;
  retryDelay: number;
}

// Domain validation result
export interface DomainValidationResult {
  isValid: boolean;
  isDomainAccessible: boolean;
  hasRobotsTxt: boolean;
  robotsInfo?: RobotsInfo;
  trustScore: number;
  isBlacklisted: boolean;
  warnings: string[];
}