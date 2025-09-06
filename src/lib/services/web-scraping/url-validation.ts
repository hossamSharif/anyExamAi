import { URL } from 'url';
import robotsParser from 'robots-parser';
import type {
  URLValidationResult,
  URLValidationInput,
  AccessibilityCheckResult,
  URLProcessingResult,
  DomainValidationResult,
  RobotsInfo,
  WebScrapingConfig
} from '../../../types/web-scraping';

/**
 * URLValidationService handles URL validation, accessibility checking,
 * robots.txt compliance, and rate limiting for ethical web scraping
 */
export class URLValidationService {
  private config: WebScrapingConfig;
  private rateLimitTracker: Map<string, number[]> = new Map();
  private robotsCache: Map<string, RobotsInfo> = new Map();

  constructor(config?: Partial<WebScrapingConfig>) {
    this.config = {
      defaultUserAgent: 'AnyExamAI Educational Content Scraper/1.0 (+https://anyexam.ai)',
      respectRobots: true,
      timeout: 30000,
      retryAttempts: 3,
      retryDelay: 1000,
      rateLimit: {
        maxRequestsPerMinute: 30,
        maxRequestsPerHour: 500,
        delayBetweenRequests: 2000,
        maxConcurrentRequests: 3
      },
      ...config
    };
  }

  /**
   * Validates a URL and checks its accessibility and robots.txt compliance
   */
  async validateUrl(input: URLValidationInput): Promise<URLValidationResult> {
    const result: URLValidationResult = {
      isValid: false,
      isAccessible: false,
      responseCode: 0,
      contentType: '',
      robotsCompliant: false,
      errors: [],
      warnings: []
    };

    try {
      // Step 1: Basic URL validation
      const urlValidation = this.validateUrlFormat(input.url);
      if (!urlValidation.isValid) {
        result.errors.push(...urlValidation.errors);
        return result;
      }
      result.isValid = true;

      // Step 2: Domain validation
      const domain = new URL(input.url).hostname;
      const domainValidation = await this.validateDomain(domain);
      if (!domainValidation.isValid) {
        result.errors.push(`Domain validation failed: ${domainValidation.warnings.join(', ')}`);
        return result;
      }

      // Step 3: Rate limiting check
      if (!this.checkRateLimit(domain)) {
        result.errors.push('Rate limit exceeded for this domain');
        return result;
      }

      // Step 4: URL preprocessing (resolve redirects, canonicalization)
      const processingResult = await this.preprocessUrl(input.url);
      result.canonicalUrl = processingResult.canonicalUrl;
      result.redirectUrl = processingResult.finalUrl;

      // Step 5: Accessibility check
      if (input.checkAccessibility) {
        const accessibilityResult = await this.checkAccessibility(
          processingResult.finalUrl,
          input.userAgent || this.config.defaultUserAgent
        );
        result.isAccessible = accessibilityResult.isAccessible;
        result.responseCode = accessibilityResult.responseCode;
        result.contentType = accessibilityResult.contentType;
        
        if (!accessibilityResult.isAccessible) {
          result.errors.push(...accessibilityResult.errors);
        }
      } else {
        result.isAccessible = true;
        result.responseCode = 200;
      }

      // Step 6: Robots.txt compliance check
      if (input.respectRobots && result.isAccessible) {
        const robotsCompliance = await this.checkRobotsCompliance(
          processingResult.finalUrl,
          input.userAgent || this.config.defaultUserAgent
        );
        result.robotsCompliant = robotsCompliance.isAllowed;
        
        if (!robotsCompliance.isAllowed) {
          result.errors.push('URL is disallowed by robots.txt');
        }
        
        if (robotsCompliance.crawlDelay && robotsCompliance.crawlDelay > 0) {
          result.warnings.push(`Robots.txt specifies crawl delay of ${robotsCompliance.crawlDelay} seconds`);
        }
      } else {
        result.robotsCompliant = true;
      }

      // Update rate limiting tracker
      this.updateRateLimit(domain);

      return result;
    } catch (error) {
      result.errors.push(`Validation error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return result;
    }
  }

  /**
   * Validates URL format and basic structure
   */
  private validateUrlFormat(url: string): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    try {
      const parsedUrl = new URL(url);
      
      // Check protocol
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        errors.push('Only HTTP and HTTPS protocols are supported');
      }

      // Check for localhost/private IPs (security measure)
      if (this.isPrivateNetwork(parsedUrl.hostname)) {
        errors.push('Private network URLs are not allowed');
      }

      // Check for suspicious TLDs or domains
      if (this.isSuspiciousDomain(parsedUrl.hostname)) {
        errors.push('Domain appears suspicious or potentially malicious');
      }

      return { isValid: errors.length === 0, errors };
    } catch (error) {
      errors.push('Invalid URL format');
      return { isValid: false, errors };
    }
  }

  /**
   * Validates domain accessibility and trust
   */
  private async validateDomain(domain: string): Promise<DomainValidationResult> {
    const result: DomainValidationResult = {
      isValid: true,
      isDomainAccessible: false,
      hasRobotsTxt: false,
      trustScore: 0,
      isBlacklisted: false,
      warnings: []
    };

    // Basic domain format validation
    if (!domain || domain.length < 3 || !domain.includes('.')) {
      result.isValid = false;
      result.warnings.push('Invalid domain format');
      return result;
    }

    // Check domain blacklist (educational institutions are preferred)
    if (this.isDomainBlacklisted(domain)) {
      result.isBlacklisted = true;
      result.warnings.push('Domain is blacklisted');
      return result;
    }

    // Calculate trust score based on domain characteristics
    result.trustScore = this.calculateDomainTrust(domain);

    return result;
  }

  /**
   * Preprocesses URL to handle redirects and canonicalization
   */
  private async preprocessUrl(url: string): Promise<URLProcessingResult> {
    const result: URLProcessingResult = {
      originalUrl: url,
      processedUrl: url,
      finalUrl: url,
      redirectChain: [],
      hasRedirect: false,
      isCanonical: true
    };

    try {
      // Follow redirects with fetch HEAD request
      const response = await fetch(url, {
        method: 'HEAD',
        redirect: 'follow',
        headers: {
          'User-Agent': this.config.defaultUserAgent
        },
        signal: AbortSignal.timeout(this.config.timeout)
      });

      result.finalUrl = response.url;
      result.hasRedirect = url !== response.url;
      result.isCanonical = !result.hasRedirect;

      // Extract canonical URL from response headers if available
      const linkHeader = response.headers.get('Link');
      if (linkHeader) {
        const canonicalMatch = linkHeader.match(/<([^>]+)>;\s*rel="canonical"/);
        if (canonicalMatch) {
          result.canonicalUrl = canonicalMatch[1];
        }
      }

    } catch (error) {
      // If preprocessing fails, use original URL but don't throw
      result.finalUrl = url;
      result.hasRedirect = false;
      result.isCanonical = true;
    }

    return result;
  }

  /**
   * Checks URL accessibility with HEAD request
   */
  private async checkAccessibility(url: string, userAgent: string): Promise<AccessibilityCheckResult> {
    const startTime = Date.now();
    
    try {
      const response = await fetch(url, {
        method: 'HEAD',
        headers: { 'User-Agent': userAgent },
        signal: AbortSignal.timeout(this.config.timeout)
      });

      const responseTime = Date.now() - startTime;
      const serverHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        serverHeaders[key] = value;
      });

      return {
        isAccessible: response.ok,
        responseCode: response.status,
        responseTime,
        contentType: response.headers.get('content-type') || '',
        contentLength: parseInt(response.headers.get('content-length') || '0'),
        lastModified: response.headers.get('last-modified') || undefined,
        serverHeaders,
        errors: response.ok ? [] : [`HTTP ${response.status}: ${response.statusText}`]
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      return {
        isAccessible: false,
        responseCode: 0,
        responseTime,
        contentType: '',
        contentLength: 0,
        serverHeaders: {},
        errors: [`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`]
      };
    }
  }

  /**
   * Checks robots.txt compliance for the given URL
   */
  private async checkRobotsCompliance(url: string, userAgent: string): Promise<RobotsInfo> {
    try {
      const parsedUrl = new URL(url);
      const domain = parsedUrl.hostname;
      const robotsUrl = `${parsedUrl.protocol}//${domain}/robots.txt`;

      // Check cache first
      const cacheKey = `${domain}:${userAgent}`;
      if (this.robotsCache.has(cacheKey)) {
        return this.robotsCache.get(cacheKey)!;
      }

      // Fetch robots.txt
      const response = await fetch(robotsUrl, {
        signal: AbortSignal.timeout(this.config.timeout)
      });

      let robotsContent = '';
      if (response.ok) {
        robotsContent = await response.text();
      }

      // Parse robots.txt
      const robots = robotsParser(robotsUrl, robotsContent);
      
      const crawlDelay = robots.getCrawlDelay(userAgent);
      const robotsInfo: RobotsInfo = {
        isAllowed: robots.isAllowed(url, userAgent),
        crawlDelay: crawlDelay,
        disallowedPaths: robots.getMatchingLinesByField('disallow', userAgent) || [],
        allowedPaths: robots.getMatchingLinesByField('allow', userAgent) || [],
        userAgent,
        sitemapUrls: robots.getSitemaps() || []
      };

      // Cache the result for 1 hour
      this.robotsCache.set(cacheKey, robotsInfo);
      setTimeout(() => this.robotsCache.delete(cacheKey), 3600000);

      return robotsInfo;
    } catch (error) {
      // If robots.txt can't be fetched, assume allowed
      return {
        isAllowed: true,
        disallowedPaths: [],
        allowedPaths: [],
        userAgent,
        sitemapUrls: []
      };
    }
  }

  /**
   * Checks and enforces rate limiting per domain
   */
  private checkRateLimit(domain: string): boolean {
    const now = Date.now();
    const requests = this.rateLimitTracker.get(domain) || [];
    
    // Remove requests older than 1 hour
    const validRequests = requests.filter(time => now - time < 3600000);
    
    // Check hourly limit
    if (validRequests.length >= this.config.rateLimit.maxRequestsPerHour) {
      return false;
    }
    
    // Check per-minute limit
    const recentRequests = validRequests.filter(time => now - time < 60000);
    if (recentRequests.length >= this.config.rateLimit.maxRequestsPerMinute) {
      return false;
    }
    
    return true;
  }

  /**
   * Updates rate limiting tracker
   */
  private updateRateLimit(domain: string): void {
    const now = Date.now();
    const requests = this.rateLimitTracker.get(domain) || [];
    requests.push(now);
    this.rateLimitTracker.set(domain, requests);
  }

  /**
   * Checks if hostname is a private network address
   */
  private isPrivateNetwork(hostname: string): boolean {
    const privateRanges = [
      /^localhost$/i,
      /^127\./,
      /^10\./,
      /^172\.(1[6-9]|2[0-9]|3[01])\./,
      /^192\.168\./,
      /^::1$/,
      /^fe80:/i
    ];
    return privateRanges.some(range => range.test(hostname));
  }

  /**
   * Checks if domain appears suspicious
   */
  private isSuspiciousDomain(domain: string): boolean {
    const suspiciousPatterns = [
      /\.(tk|ml|ga|cf)$/i, // Free TLDs often used for spam
      /[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+/, // IP addresses
      /[a-z]{20,}/i, // Very long domain names
    ];
    return suspiciousPatterns.some(pattern => pattern.test(domain));
  }

  /**
   * Checks if domain is blacklisted
   */
  private isDomainBlacklisted(domain: string): boolean {
    const blacklistedDomains = [
      // Add known problematic domains
      'example.com',
      'test.com'
    ];
    return blacklistedDomains.some(blocked => domain.includes(blocked));
  }

  /**
   * Calculates domain trust score (0-10)
   */
  private calculateDomainTrust(domain: string): number {
    let score = 5; // Base score

    // Educational institutions get higher trust
    if (domain.endsWith('.edu') || domain.endsWith('.ac.uk')) {
      score += 3;
    }

    // Government sites get higher trust
    if (domain.endsWith('.gov') || domain.endsWith('.gov.uk')) {
      score += 2;
    }

    // Non-profit organizations
    if (domain.endsWith('.org')) {
      score += 1;
    }

    // Well-known educational platforms
    const trustedEducationalDomains = [
      'wikipedia.org', 'khanacademy.org', 'coursera.org', 'edx.org',
      'mit.edu', 'stanford.edu', 'harvard.edu'
    ];
    
    if (trustedEducationalDomains.some(trusted => domain.includes(trusted))) {
      score += 2;
    }

    return Math.min(10, Math.max(0, score));
  }
}