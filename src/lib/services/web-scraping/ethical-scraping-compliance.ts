import robotsParser from 'robots-parser';
import type {
  RateLimitConfig,
  RobotsInfo,
  WebScrapingConfig
} from '../../../types/web-scraping';

/**
 * Ethical scraping compliance metrics
 */
export interface ComplianceMetrics {
  total_requests: number;
  compliant_requests: number;
  blocked_requests: number;
  rate_limited_requests: number;
  robots_violations: number;
  compliance_score: number;
}

/**
 * Compliance check result
 */
export interface ComplianceCheckResult {
  isCompliant: boolean;
  canProceed: boolean;
  reasons: string[];
  recommendations: string[];
  waitTime?: number;
  robotsInfo?: RobotsInfo;
}

/**
 * Domain compliance status
 */
export interface DomainComplianceStatus {
  domain: string;
  robots_txt_url: string;
  robots_last_checked: Date;
  robots_compliance: boolean;
  rate_limit_status: RateLimitStatus;
  last_request_time: Date;
  total_requests: number;
  compliance_score: number;
}

/**
 * Rate limiting status
 */
export interface RateLimitStatus {
  requests_per_minute: number;
  requests_per_hour: number;
  current_minute_requests: number;
  current_hour_requests: number;
  next_allowed_request: Date;
  is_rate_limited: boolean;
}

/**
 * Compliance violation
 */
export interface ComplianceViolation {
  domain: string;
  violation_type: 'robots_txt' | 'rate_limit' | 'user_agent' | 'respect_crawl_delay';
  severity: 'low' | 'medium' | 'high' | 'critical';
  timestamp: Date;
  details: string;
  action_taken: string;
}

/**
 * EthicalScrapingComplianceService ensures web scraping follows
 * ethical guidelines, respects robots.txt, and implements rate limiting
 */
export class EthicalScrapingComplianceService {
  private config: WebScrapingConfig;
  private rateLimitTracker: Map<string, number[]> = new Map();
  private robotsCache: Map<string, RobotsInfo> = new Map();
  private domainStatus: Map<string, DomainComplianceStatus> = new Map();
  private violations: ComplianceViolation[] = [];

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
   * Checks if a request complies with ethical scraping guidelines
   */
  async checkCompliance(
    url: string,
    userAgent?: string
  ): Promise<ComplianceCheckResult> {
    const parsedUrl = new URL(url);
    const domain = parsedUrl.hostname;
    const agent = userAgent || this.config.defaultUserAgent;

    const result: ComplianceCheckResult = {
      isCompliant: true,
      canProceed: true,
      reasons: [],
      recommendations: []
    };

    try {
      // 1. Check rate limiting compliance
      const rateLimitCheck = this.checkRateLimit(domain);
      if (!rateLimitCheck.canProceed) {
        result.isCompliant = false;
        result.canProceed = false;
        result.reasons.push('Rate limit exceeded');
        result.waitTime = rateLimitCheck.waitTime;
        result.recommendations.push(`Wait ${rateLimitCheck.waitTime}ms before next request`);

        this.recordViolation({
          domain,
          violation_type: 'rate_limit',
          severity: 'medium',
          timestamp: new Date(),
          details: `Rate limit exceeded: ${rateLimitCheck.reasons.join(', ')}`,
          action_taken: 'Request blocked'
        });
      }

      // 2. Check robots.txt compliance
      if (this.config.respectRobots) {
        const robotsCheck = await this.checkRobotsCompliance(url, agent);
        result.robotsInfo = robotsCheck;

        if (!robotsCheck.isAllowed) {
          result.isCompliant = false;
          result.canProceed = false;
          result.reasons.push('Blocked by robots.txt');
          result.recommendations.push('Respect robots.txt disallow directive');

          this.recordViolation({
            domain,
            violation_type: 'robots_txt',
            severity: 'high',
            timestamp: new Date(),
            details: `URL blocked by robots.txt: ${robotsCheck.disallowedPaths.join(', ')}`,
            action_taken: 'Request blocked'
          });
        } else if (robotsCheck.crawlDelay && robotsCheck.crawlDelay > 0) {
          const lastRequest = this.getLastRequestTime(domain);
          const timeSinceLastRequest = Date.now() - lastRequest.getTime();
          const requiredDelay = robotsCheck.crawlDelay * 1000; // Convert to milliseconds

          if (timeSinceLastRequest < requiredDelay) {
            result.reasons.push(`Crawl delay required: ${robotsCheck.crawlDelay}s`);
            result.waitTime = requiredDelay - timeSinceLastRequest;
            result.recommendations.push(`Respect crawl delay of ${robotsCheck.crawlDelay} seconds`);
          }
        }
      }

      // 3. Check user agent compliance
      if (!this.isValidUserAgent(agent)) {
        result.isCompliant = false;
        result.reasons.push('Invalid or suspicious user agent');
        result.recommendations.push('Use descriptive, educational-purpose user agent');

        this.recordViolation({
          domain,
          violation_type: 'user_agent',
          severity: 'low',
          timestamp: new Date(),
          details: `Invalid user agent: ${agent}`,
          action_taken: 'Warning logged'
        });
      }

      // 4. Update domain status
      this.updateDomainStatus(domain, result);

      return result;
    } catch (error) {
      result.isCompliant = false;
      result.canProceed = false;
      result.reasons.push(`Compliance check failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return result;
    }
  }

  /**
   * Checks rate limiting compliance for a domain
   */
  private checkRateLimit(domain: string): ComplianceCheckResult {
    const now = Date.now();
    const requests = this.rateLimitTracker.get(domain) || [];
    
    // Clean old requests (older than 1 hour)
    const validRequests = requests.filter(time => now - time < 3600000);
    
    const result: ComplianceCheckResult = {
      isCompliant: true,
      canProceed: true,
      reasons: [],
      recommendations: []
    };

    // Check hourly limit
    if (validRequests.length >= this.config.rateLimit.maxRequestsPerHour) {
      result.isCompliant = false;
      result.canProceed = false;
      result.reasons.push(`Hourly limit exceeded (${validRequests.length}/${this.config.rateLimit.maxRequestsPerHour})`);
      
      const oldestRequest = Math.min(...validRequests);
      result.waitTime = 3600000 - (now - oldestRequest);
      return result;
    }

    // Check per-minute limit
    const recentRequests = validRequests.filter(time => now - time < 60000);
    if (recentRequests.length >= this.config.rateLimit.maxRequestsPerMinute) {
      result.isCompliant = false;
      result.canProceed = false;
      result.reasons.push(`Per-minute limit exceeded (${recentRequests.length}/${this.config.rateLimit.maxRequestsPerMinute})`);
      
      const oldestRecentRequest = Math.min(...recentRequests);
      result.waitTime = 60000 - (now - oldestRecentRequest);
      return result;
    }

    // Check minimum delay between requests
    if (validRequests.length > 0) {
      const lastRequest = Math.max(...validRequests);
      const timeSinceLastRequest = now - lastRequest;
      
      if (timeSinceLastRequest < this.config.rateLimit.delayBetweenRequests) {
        result.reasons.push('Minimum delay between requests not met');
        result.waitTime = this.config.rateLimit.delayBetweenRequests - timeSinceLastRequest;
      }
    }

    return result;
  }

  /**
   * Checks robots.txt compliance for a URL
   */
  private async checkRobotsCompliance(url: string, userAgent: string): Promise<RobotsInfo> {
    try {
      const parsedUrl = new URL(url);
      const domain = parsedUrl.hostname;
      const robotsUrl = `${parsedUrl.protocol}//${domain}/robots.txt`;

      // Check cache first
      const cacheKey = `${domain}:${userAgent}`;
      if (this.robotsCache.has(cacheKey)) {
        const cached = this.robotsCache.get(cacheKey)!;
        
        // Check if cache is still valid (24 hours)
        const cacheAge = Date.now() - new Date(cached.userAgent).getTime();
        if (cacheAge < 86400000) { // 24 hours in milliseconds
          return cached;
        }
      }

      // Fetch robots.txt
      const response = await fetch(robotsUrl, {
        signal: AbortSignal.timeout(this.config.timeout),
        headers: {
          'User-Agent': userAgent
        }
      });

      let robotsContent = '';
      if (response.ok) {
        robotsContent = await response.text();
      }

      // Parse robots.txt
      const robots = robotsParser(robotsUrl, robotsContent);
      
      const robotsInfo: RobotsInfo = {
        isAllowed: robots.isAllowed(url, userAgent),
        crawlDelay: robots.getCrawlDelay(userAgent),
        disallowedPaths: robots.getMatchingLinesByField('disallow', userAgent) || [],
        allowedPaths: robots.getMatchingLinesByField('allow', userAgent) || [],
        userAgent,
        sitemapUrls: robots.getSitemaps() || []
      };

      // Cache the result
      this.robotsCache.set(cacheKey, robotsInfo);
      
      // Clean up old cache entries
      setTimeout(() => this.robotsCache.delete(cacheKey), 86400000); // 24 hours

      return robotsInfo;
    } catch (error) {
      // If robots.txt can't be fetched, assume allowed but log warning
      console.warn(`Failed to fetch robots.txt for ${url}:`, error);
      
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
   * Validates user agent string
   */
  private isValidUserAgent(userAgent: string): boolean {
    // Check for common problematic patterns
    const suspiciousPatterns = [
      /^\s*$/,           // Empty or whitespace only
      /bot/i,            // Generic "bot" (should be more specific)
      /crawler/i,        // Generic "crawler"
      /spider/i,         // Generic "spider"
      /^Mozilla\/5\.0$/, // Default Mozilla without specifics
    ];

    if (suspiciousPatterns.some(pattern => pattern.test(userAgent))) {
      return false;
    }

    // Check for required information
    const hasContact = userAgent.includes('+http') || userAgent.includes('@');
    const hasDescription = userAgent.length > 20;
    
    return hasContact && hasDescription;
  }

  /**
   * Records a compliance violation
   */
  private recordViolation(violation: ComplianceViolation): void {
    this.violations.push(violation);
    
    // Keep only last 1000 violations to prevent memory issues
    if (this.violations.length > 1000) {
      this.violations = this.violations.slice(-1000);
    }
  }

  /**
   * Updates rate limiting tracker after a successful request
   */
  public recordSuccessfulRequest(domain: string): void {
    const now = Date.now();
    const requests = this.rateLimitTracker.get(domain) || [];
    requests.push(now);
    
    // Keep only requests from the last hour
    const validRequests = requests.filter(time => now - time < 3600000);
    this.rateLimitTracker.set(domain, validRequests);
  }

  /**
   * Gets the last request time for a domain
   */
  private getLastRequestTime(domain: string): Date {
    const requests = this.rateLimitTracker.get(domain) || [];
    if (requests.length === 0) {
      return new Date(0); // Unix epoch if no requests
    }
    return new Date(Math.max(...requests));
  }

  /**
   * Updates domain compliance status
   */
  private updateDomainStatus(
    domain: string,
    checkResult: ComplianceCheckResult
  ): void {
    const now = new Date();
    const requests = this.rateLimitTracker.get(domain) || [];
    const validRequests = requests.filter(time => now.getTime() - time < 3600000);
    
    const status: DomainComplianceStatus = {
      domain,
      robots_txt_url: `https://${domain}/robots.txt`,
      robots_last_checked: now,
      robots_compliance: checkResult.robotsInfo?.isAllowed || false,
      rate_limit_status: {
        requests_per_minute: this.config.rateLimit.maxRequestsPerMinute,
        requests_per_hour: this.config.rateLimit.maxRequestsPerHour,
        current_minute_requests: validRequests.filter(time => now.getTime() - time < 60000).length,
        current_hour_requests: validRequests.length,
        next_allowed_request: new Date(now.getTime() + (checkResult.waitTime || 0)),
        is_rate_limited: !checkResult.canProceed
      },
      last_request_time: this.getLastRequestTime(domain),
      total_requests: validRequests.length,
      compliance_score: this.calculateComplianceScore(domain, checkResult)
    };
    
    this.domainStatus.set(domain, status);
  }

  /**
   * Calculates compliance score for a domain (0-10)
   */
  private calculateComplianceScore(
    domain: string,
    checkResult: ComplianceCheckResult
  ): number {
    let score = 10; // Start with perfect score
    
    // Deduct points for violations
    const domainViolations = this.violations.filter(v => v.domain === domain);
    
    domainViolations.forEach(violation => {
      switch (violation.severity) {
        case 'critical': score -= 3; break;
        case 'high': score -= 2; break;
        case 'medium': score -= 1; break;
        case 'low': score -= 0.5; break;
      }
    });
    
    // Deduct points for current non-compliance
    if (!checkResult.isCompliant) {
      score -= 1;
    }
    
    // Bonus for good behavior
    const requests = this.rateLimitTracker.get(domain) || [];
    if (requests.length > 10) { // Has some history
      const recentViolations = domainViolations.filter(
        v => Date.now() - v.timestamp.getTime() < 86400000 // Last 24 hours
      );
      
      if (recentViolations.length === 0) {
        score += 0.5; // Bonus for recent good behavior
      }
    }
    
    return Math.max(0, Math.min(10, score));
  }

  /**
   * Gets compliance metrics for all domains
   */
  public getComplianceMetrics(): ComplianceMetrics {
    const totalRequests = Array.from(this.rateLimitTracker.values())
      .reduce((sum, requests) => sum + requests.length, 0);
    
    const violationCounts = this.violations.reduce((counts, violation) => {
      counts[violation.violation_type]++;
      return counts;
    }, { robots_txt: 0, rate_limit: 0, user_agent: 0, respect_crawl_delay: 0 } as Record<string, number>);
    
    const blockedRequests = violationCounts.robots_txt + violationCounts.rate_limit;
    const compliantRequests = Math.max(0, totalRequests - blockedRequests);
    
    return {
      total_requests: totalRequests,
      compliant_requests: compliantRequests,
      blocked_requests: blockedRequests,
      rate_limited_requests: violationCounts.rate_limit,
      robots_violations: violationCounts.robots_txt,
      compliance_score: totalRequests > 0 ? (compliantRequests / totalRequests) * 10 : 10
    };
  }

  /**
   * Gets compliance status for a specific domain
   */
  public getDomainStatus(domain: string): DomainComplianceStatus | null {
    return this.domainStatus.get(domain) || null;
  }

  /**
   * Gets recent compliance violations
   */
  public getRecentViolations(limit: number = 50): ComplianceViolation[] {
    return this.violations
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Clears old data to prevent memory leaks
   */
  public cleanup(): void {
    const oneDayAgo = Date.now() - 86400000; // 24 hours ago
    
    // Clean rate limit tracker
    for (const [domain, requests] of this.rateLimitTracker.entries()) {
      const validRequests = requests.filter(time => time > oneDayAgo);
      if (validRequests.length === 0) {
        this.rateLimitTracker.delete(domain);
      } else {
        this.rateLimitTracker.set(domain, validRequests);
      }
    }
    
    // Clean violations (keep last 24 hours)
    this.violations = this.violations.filter(v => v.timestamp.getTime() > oneDayAgo);
    
    // Clean domain status (remove inactive domains)
    for (const [domain, status] of this.domainStatus.entries()) {
      if (status.last_request_time.getTime() < oneDayAgo) {
        this.domainStatus.delete(domain);
      }
    }
  }
}