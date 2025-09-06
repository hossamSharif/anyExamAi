import { PrismaClient } from '@prisma/client';
import {
  ContentValidation,
  ValidationRule,
  ValidationResult,
  ContentValidationRequest,
  ContentValidationResponse
} from '@/types/content-validation';

const prisma = new PrismaClient();

export class ContentValidationService {
  private validationRules: ValidationRule[] = [
    {
      id: 'attribution-required',
      name: 'Source Attribution Required',
      description: 'Content must have proper source attribution',
      validation_type: 'ATTRIBUTION',
      severity: 'ERROR',
      enabled: true
    },
    {
      id: 'content-length-check',
      name: 'Content Length Check',
      description: 'Content must be substantive (minimum 50 characters)',
      validation_type: 'COMPLETENESS',
      severity: 'ERROR',
      enabled: true
    },
    {
      id: 'academic-language',
      name: 'Academic Language Standards',
      description: 'Content should use appropriate academic language',
      validation_type: 'ACCURACY',
      severity: 'WARNING',
      enabled: true
    },
    {
      id: 'copyright-compliance',
      name: 'Copyright Compliance',
      description: 'Content must not violate copyright restrictions',
      validation_type: 'ATTRIBUTION',
      severity: 'ERROR',
      enabled: true
    },
    {
      id: 'factual-accuracy-indicators',
      name: 'Factual Accuracy Indicators',
      description: 'Content should not contain obvious factual errors',
      validation_type: 'ACCURACY',
      severity: 'ERROR',
      enabled: true
    }
  ];

  async validateContent(request: ContentValidationRequest): Promise<ContentValidationResponse> {
    const { content_id, validation_types, force_revalidation = false } = request;

    // Get the curated content
    const curatedContent = await prisma.curated_content.findUnique({
      where: { id: content_id }
    });

    if (!curatedContent) {
      throw new Error(`Content with id ${content_id} not found`);
    }

    // Check if we need to revalidate
    if (!force_revalidation && curatedContent.last_validated && 
        curatedContent.validation_status === 'VALIDATED') {
      const timeSinceValidation = Date.now() - new Date(curatedContent.last_validated).getTime();
      // Skip if validated within the last 24 hours
      if (timeSinceValidation < 24 * 60 * 60 * 1000) {
        return this.getExistingValidation(content_id);
      }
    }

    // Run validation checks
    const validation_results: ValidationResult[] = [];
    let overall_quality_score = 1.0;

    for (const validation_type of validation_types) {
      const rules = this.validationRules.filter(r => 
        r.validation_type === validation_type && r.enabled
      );

      for (const rule of rules) {
        const result = await this.runValidationRule(rule, curatedContent);
        validation_results.push(result);

        // Adjust quality score based on results
        if (result.status === 'FAIL') {
          overall_quality_score *= rule.severity === 'ERROR' ? 0.5 : 0.8;
        }
      }
    }

    // Determine overall status
    const hasErrors = validation_results.some(r => r.status === 'FAIL');
    const overall_status = hasErrors ? 'FAIL' : 'PASS';

    // Update curated content validation status
    await prisma.curated_content.update({
      where: { id: content_id },
      data: {
        validation_status: overall_status === 'PASS' ? 'VALIDATED' : 'REJECTED',
        quality_score: Math.max(0, Math.min(1, overall_quality_score)),
        last_validated: new Date(),
        validation_details: JSON.stringify(validation_results)
      }
    });

    // Store validation records
    for (const validation_type of validation_types) {
      const typeResults = validation_results.filter(r => 
        this.validationRules.find(rule => rule.id === r.rule_id)?.validation_type === validation_type
      );
      
      const typeStatus = typeResults.some(r => r.status === 'FAIL') ? 'FAIL' : 'PASS';

      await prisma.content_validations.create({
        data: {
          content_id,
          validation_type,
          status: typeStatus,
          details: JSON.stringify(typeResults)
        }
      });
    }

    return {
      content_id,
      overall_status,
      validation_results,
      quality_score: overall_quality_score,
      last_validated: new Date()
    };
  }

  private async runValidationRule(rule: ValidationRule, content: any): Promise<ValidationResult> {
    switch (rule.id) {
      case 'attribution-required':
        return this.validateAttribution(rule, content);
      case 'content-length-check':
        return this.validateContentLength(rule, content);
      case 'academic-language':
        return this.validateAcademicLanguage(rule, content);
      case 'copyright-compliance':
        return this.validateCopyrightCompliance(rule, content);
      case 'factual-accuracy-indicators':
        return this.validateFactualAccuracy(rule, content);
      default:
        return {
          rule_id: rule.id,
          status: 'SKIP',
          message: 'Validation rule not implemented'
        };
    }
  }

  private validateAttribution(rule: ValidationRule, content: any): ValidationResult {
    const hasAttribution = content.source_attribution && 
                          content.source_attribution.trim().length > 10;
    
    return {
      rule_id: rule.id,
      status: hasAttribution ? 'PASS' : 'FAIL',
      message: hasAttribution 
        ? 'Source attribution is present'
        : 'Missing or insufficient source attribution'
    };
  }

  private validateContentLength(rule: ValidationRule, content: any): ValidationResult {
    const hasSubstantiveContent = content.content_text && 
                                 content.content_text.trim().length >= 50;
    
    return {
      rule_id: rule.id,
      status: hasSubstantiveContent ? 'PASS' : 'FAIL',
      message: hasSubstantiveContent
        ? 'Content length is adequate'
        : 'Content is too short to be substantive'
    };
  }

  private validateAcademicLanguage(rule: ValidationRule, content: any): ValidationResult {
    const text = content.content_text.toLowerCase();
    const informalPatterns = [
      /\b(gonna|wanna|kinda|sorta)\b/,
      /\b(like|you know|um|uh)\b/,
      /!!!+/,
      /\?\?\?+/
    ];
    
    const hasInformalLanguage = informalPatterns.some(pattern => pattern.test(text));
    
    return {
      rule_id: rule.id,
      status: hasInformalLanguage ? 'FAIL' : 'PASS',
      message: hasInformalLanguage
        ? 'Content contains informal language patterns'
        : 'Content uses appropriate academic language'
    };
  }

  private validateCopyrightCompliance(rule: ValidationRule, content: any): ValidationResult {
    // Basic copyright check - look for copyright symbols or fair use indicators
    const text = content.content_text;
    const attribution = content.source_attribution;
    
    const hasCopyrightSymbol = /©|\(c\)|copyright/i.test(text);
    const hasFairUseIndicator = /fair use|educational purposes|excerpt/i.test(attribution);
    const hasPublicDomainIndicator = /public domain|creative commons|cc0/i.test(attribution);
    
    const isCompliant = !hasCopyrightSymbol || hasFairUseIndicator || hasPublicDomainIndicator;
    
    return {
      rule_id: rule.id,
      status: isCompliant ? 'PASS' : 'FAIL',
      message: isCompliant
        ? 'No copyright compliance issues detected'
        : 'Potential copyright compliance issue - review required'
    };
  }

  private validateFactualAccuracy(rule: ValidationRule, content: any): ValidationResult {
    // Basic factual accuracy check - look for obvious inconsistencies
    const text = content.content_text;
    
    // Check for contradictory statements
    const hasContradictions = /\b(never|always)\b.*\b(sometimes|maybe|might)\b/i.test(text);
    
    // Check for impossible dates or numbers
    const hasImpossibleDates = /\b(13th|14th|15th) month\b/i.test(text);
    const hasImpossiblePercentages = /\b([2-9]\d{2,}|1\d{3,})%\b/.test(text);
    
    const hasAccuracyIssues = hasContradictions || hasImpossibleDates || hasImpossiblePercentages;
    
    return {
      rule_id: rule.id,
      status: hasAccuracyIssues ? 'FAIL' : 'PASS',
      message: hasAccuracyIssues
        ? 'Potential factual accuracy issues detected'
        : 'No obvious factual accuracy issues found'
    };
  }

  private async getExistingValidation(content_id: string): Promise<ContentValidationResponse> {
    const content = await prisma.curated_content.findUnique({
      where: { id: content_id }
    });

    if (!content) {
      throw new Error(`Content with id ${content_id} not found`);
    }

    const validation_results = content.validation_details 
      ? JSON.parse(content.validation_details)
      : [];

    return {
      content_id,
      overall_status: content.validation_status === 'VALIDATED' ? 'PASS' : 'FAIL',
      validation_results,
      quality_score: content.quality_score || 0,
      last_validated: content.last_validated || new Date()
    };
  }

  async getValidationStatus(content_id: string): Promise<ContentValidationResponse | null> {
    try {
      return await this.getExistingValidation(content_id);
    } catch {
      return null;
    }
  }

  async updateContentValidation(
    content_id: string, 
    status: 'VALIDATED' | 'REJECTED', 
    details: string
  ): Promise<void> {
    await prisma.curated_content.update({
      where: { id: content_id },
      data: {
        validation_status: status,
        last_validated: new Date(),
        validation_details: details
      }
    });
  }

  async getAllValidationRules(): Promise<ValidationRule[]> {
    return this.validationRules;
  }

  async updateValidationRule(rule_id: string, enabled: boolean): Promise<void> {
    const rule = this.validationRules.find(r => r.id === rule_id);
    if (rule) {
      rule.enabled = enabled;
    }
  }

  async getContentsPendingValidation(limit: number = 50): Promise<any[]> {
    return await prisma.curated_content.findMany({
      where: {
        validation_status: 'PENDING'
      },
      take: limit,
      orderBy: {
        created_at: 'asc'
      }
    });
  }

  async getValidationHistory(content_id: string): Promise<ContentValidation[]> {
    return await prisma.content_validations.findMany({
      where: { content_id },
      orderBy: { created_at: 'desc' }
    });
  }
}