export interface ContentValidation {
  id: string;
  content_id: string;
  validation_type: 'ACCURACY' | 'COMPLETENESS' | 'ATTRIBUTION';
  status: 'PASS' | 'FAIL' | 'PENDING';
  details: string;
  created_at: Date;
  updated_at?: Date;
}

export interface CuratedContentValidation {
  id: string;
  validation_status: 'PENDING' | 'VALIDATED' | 'REJECTED';
  quality_score: number;
  last_validated: Date | null;
  source_verification_status: 'VERIFIED' | 'PENDING' | 'FAILED';
  validation_details?: string;
}

export interface ValidationRule {
  id: string;
  name: string;
  description: string;
  validation_type: 'ACCURACY' | 'COMPLETENESS' | 'ATTRIBUTION';
  severity: 'ERROR' | 'WARNING' | 'INFO';
  pattern?: string;
  enabled: boolean;
}

export interface ValidationResult {
  rule_id: string;
  status: 'PASS' | 'FAIL' | 'SKIP';
  message: string;
  details?: any;
}

export interface ContentValidationRequest {
  content_id: string;
  validation_types: ('ACCURACY' | 'COMPLETENESS' | 'ATTRIBUTION')[];
  force_revalidation?: boolean;
}

export interface ContentValidationResponse {
  content_id: string;
  overall_status: 'PASS' | 'FAIL' | 'PENDING';
  validation_results: ValidationResult[];
  quality_score: number;
  last_validated: Date;
}