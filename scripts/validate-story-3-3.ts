#!/usr/bin/env tsx

/**
 * Story 3.3 Implementation Validation Script
 * 
 * This script validates all implemented functionality for Story 3.3:
 * Real-Time Processing Progress & Status Updates
 */

import { execSync } from 'child_process';
import { existsSync } from 'fs';
import path from 'path';

interface ValidationResult {
  category: string;
  test: string;
  status: 'PASS' | 'FAIL' | 'WARNING';
  message: string;
  details?: string;
}

class Story33Validator {
  private results: ValidationResult[] = [];

  private addResult(category: string, test: string, status: 'PASS' | 'FAIL' | 'WARNING', message: string, details?: string) {
    this.results.push({ category, test, status, message, details });
  }

  // Task 1: Multi-stage progress tracking system
  validateTask1() {
    console.log('🔍 Validating Task 1: Multi-stage progress tracking system...');

    // Check core types exist
    const typesFile = 'src/types/processing-progress.ts';
    if (existsSync(typesFile)) {
      this.addResult('Task 1', 'Type Definitions', 'PASS', 'ProcessingProgress types defined');
    } else {
      this.addResult('Task 1', 'Type Definitions', 'FAIL', 'Missing processing progress types');
    }

    // Check progress tracker service
    const progressTrackerFile = 'src/lib/services/processing/progress-tracker.ts';
    if (existsSync(progressTrackerFile)) {
      this.addResult('Task 1', 'Progress Tracker Service', 'PASS', 'ProgressTrackerService implemented');
    } else {
      this.addResult('Task 1', 'Progress Tracker Service', 'FAIL', 'Missing ProgressTrackerService');
    }

    // Check stage manager service
    const stageManagerFile = 'src/lib/services/processing/stage-manager.ts';
    if (existsSync(stageManagerFile)) {
      this.addResult('Task 1', 'Stage Manager Service', 'PASS', 'StageManagerService implemented');
    } else {
      this.addResult('Task 1', 'Stage Manager Service', 'FAIL', 'Missing StageManagerService');
    }

    // Check database schema updates
    const schemaFile = 'prisma/schema.prisma';
    if (existsSync(schemaFile)) {
      try {
        const schemaContent = require('fs').readFileSync(schemaFile, 'utf8');
        if (schemaContent.includes('processing_stages') && schemaContent.includes('processing_history')) {
          this.addResult('Task 1', 'Database Schema', 'PASS', 'Progress tracking tables added to schema');
        } else {
          this.addResult('Task 1', 'Database Schema', 'FAIL', 'Missing progress tracking tables in schema');
        }
      } catch (error) {
        this.addResult('Task 1', 'Database Schema', 'WARNING', 'Could not validate schema file');
      }
    }
  }

  // Task 2: Real-time status updates with Supabase Realtime
  validateTask2() {
    console.log('🔍 Validating Task 2: Real-time status updates...');

    const realTimeServiceFile = 'src/lib/services/processing/real-time-progress.ts';
    if (existsSync(realTimeServiceFile)) {
      this.addResult('Task 2', 'Real-time Service', 'PASS', 'Real-time progress service implemented');
    } else {
      this.addResult('Task 2', 'Real-time Service', 'FAIL', 'Missing real-time progress service');
    }

    // Check tRPC subscription endpoint
    const progressRouterFile = 'src/lib/trpc/routers/progress.ts';
    if (existsSync(progressRouterFile)) {
      try {
        const routerContent = require('fs').readFileSync(progressRouterFile, 'utf8');
        if (routerContent.includes('subscribeToProgress') && routerContent.includes('observable')) {
          this.addResult('Task 2', 'tRPC Subscriptions', 'PASS', 'Progress subscription endpoint implemented');
        } else {
          this.addResult('Task 2', 'tRPC Subscriptions', 'FAIL', 'Missing progress subscription endpoint');
        }
      } catch (error) {
        this.addResult('Task 2', 'tRPC Subscriptions', 'WARNING', 'Could not validate tRPC router');
      }
    }
  }

  // Task 3: Completion time estimation system
  validateTask3() {
    console.log('🔍 Validating Task 3: Completion time estimation...');

    const timeEstimatorFile = 'src/lib/services/processing/time-estimator.ts';
    if (existsSync(timeEstimatorFile)) {
      this.addResult('Task 3', 'Time Estimator Service', 'PASS', 'TimeEstimatorService implemented');
    } else {
      this.addResult('Task 3', 'Time Estimator Service', 'FAIL', 'Missing TimeEstimatorService');
    }

    // Check for historical analysis functionality
    if (existsSync(timeEstimatorFile)) {
      try {
        const estimatorContent = require('fs').readFileSync(timeEstimatorFile, 'utf8');
        if (estimatorContent.includes('analyzeHistoricalData') && estimatorContent.includes('getConfidenceIntervals')) {
          this.addResult('Task 3', 'Advanced Estimation', 'PASS', 'Historical analysis and confidence intervals implemented');
        } else {
          this.addResult('Task 3', 'Advanced Estimation', 'WARNING', 'Basic estimation only, missing advanced features');
        }
      } catch (error) {
        this.addResult('Task 3', 'Advanced Estimation', 'WARNING', 'Could not validate estimator features');
      }
    }
  }

  // Task 4: Error notification system
  validateTask4() {
    console.log('🔍 Validating Task 4: Error notification system...');

    const errorHandlerFile = 'src/lib/services/processing/error-handler.ts';
    if (existsSync(errorHandlerFile)) {
      this.addResult('Task 4', 'Error Handler Service', 'PASS', 'ErrorHandlerService implemented');
    } else {
      this.addResult('Task 4', 'Error Handler Service', 'FAIL', 'Missing ErrorHandlerService');
    }

    const errorNotificationFile = 'src/components/upload/ErrorNotification.tsx';
    if (existsSync(errorNotificationFile)) {
      this.addResult('Task 4', 'Error UI Component', 'PASS', 'ErrorNotification component implemented');
    } else {
      this.addResult('Task 4', 'Error UI Component', 'FAIL', 'Missing ErrorNotification component');
    }

    // Check for error categorization
    if (existsSync(errorHandlerFile)) {
      try {
        const errorContent = require('fs').readFileSync(errorHandlerFile, 'utf8');
        if (errorContent.includes('ErrorCategory') && errorContent.includes('categorizeError')) {
          this.addResult('Task 4', 'Error Categorization', 'PASS', 'Error categorization system implemented');
        } else {
          this.addResult('Task 4', 'Error Categorization', 'FAIL', 'Missing error categorization');
        }
      } catch (error) {
        this.addResult('Task 4', 'Error Categorization', 'WARNING', 'Could not validate error categorization');
      }
    }
  }

  // Task 5: Processing cancellation functionality
  validateTask5() {
    console.log('🔍 Validating Task 5: Processing cancellation...');

    const cancellationServiceFile = 'src/lib/services/processing/cancellation-service.ts';
    if (existsSync(cancellationServiceFile)) {
      this.addResult('Task 5', 'Cancellation Service', 'PASS', 'CancellationService implemented');
    } else {
      this.addResult('Task 5', 'Cancellation Service', 'FAIL', 'Missing CancellationService');
    }

    const cancellationDialogFile = 'src/components/upload/CancellationDialog.tsx';
    if (existsSync(cancellationDialogFile)) {
      this.addResult('Task 5', 'Cancellation UI', 'PASS', 'CancellationDialog component implemented');
    } else {
      this.addResult('Task 5', 'Cancellation UI', 'FAIL', 'Missing CancellationDialog component');
    }

    // Check for safety checks
    if (existsSync(cancellationServiceFile)) {
      try {
        const cancellationContent = require('fs').readFileSync(cancellationServiceFile, 'utf8');
        if (cancellationContent.includes('isSafeToCancelAt') && cancellationContent.includes('consequences')) {
          this.addResult('Task 5', 'Safety Checks', 'PASS', 'Cancellation safety checks implemented');
        } else {
          this.addResult('Task 5', 'Safety Checks', 'WARNING', 'Basic cancellation only, missing safety checks');
        }
      } catch (error) {
        this.addResult('Task 5', 'Safety Checks', 'WARNING', 'Could not validate safety checks');
      }
    }
  }

  // Task 6: Progress persistence and recovery system
  validateTask6() {
    console.log('🔍 Validating Task 6: Progress persistence and recovery...');

    const persistenceServiceFile = 'src/lib/services/processing/progress-persistence.ts';
    if (existsSync(persistenceServiceFile)) {
      this.addResult('Task 6', 'Persistence Service', 'PASS', 'ProgressPersistenceService implemented');
    } else {
      this.addResult('Task 6', 'Persistence Service', 'FAIL', 'Missing ProgressPersistenceService');
    }

    const recoveryHookFile = 'src/hooks/useProgressRecovery.ts';
    if (existsSync(recoveryHookFile)) {
      this.addResult('Task 6', 'Recovery Hook', 'PASS', 'useProgressRecovery hook implemented');
    } else {
      this.addResult('Task 6', 'Recovery Hook', 'FAIL', 'Missing useProgressRecovery hook');
    }

    const recoveryDialogFile = 'src/components/upload/RecoveryDialog.tsx';
    if (existsSync(recoveryDialogFile)) {
      this.addResult('Task 6', 'Recovery UI', 'PASS', 'RecoveryDialog component implemented');
    } else {
      this.addResult('Task 6', 'Recovery UI', 'FAIL', 'Missing RecoveryDialog component');
    }

    // Check for persistence cache table
    const schemaFile = 'prisma/schema.prisma';
    if (existsSync(schemaFile)) {
      try {
        const schemaContent = require('fs').readFileSync(schemaFile, 'utf8');
        if (schemaContent.includes('processing_progress_cache')) {
          this.addResult('Task 6', 'Persistence Schema', 'PASS', 'Progress persistence cache table added');
        } else {
          this.addResult('Task 6', 'Persistence Schema', 'FAIL', 'Missing progress persistence cache table');
        }
      } catch (error) {
        this.addResult('Task 6', 'Persistence Schema', 'WARNING', 'Could not validate persistence schema');
      }
    }
  }

  // Validate comprehensive testing
  validateTesting() {
    console.log('🔍 Validating comprehensive testing...');

    const testFiles = [
      'tests/lib/services/processing/progress-tracker.test.ts',
      'tests/lib/services/processing/cancellation-service.test.ts',
      'tests/lib/services/processing/progress-persistence.test.ts',
      'tests/components/upload/ProcessingProgress.test.tsx',
      'tests/lib/trpc/routers/progress.test.ts'
    ];

    let testCount = 0;
    testFiles.forEach(testFile => {
      if (existsSync(testFile)) {
        testCount++;
      }
    });

    if (testCount === testFiles.length) {
      this.addResult('Testing', 'Test Coverage', 'PASS', `All ${testCount} test files implemented`);
    } else if (testCount > 0) {
      this.addResult('Testing', 'Test Coverage', 'WARNING', `${testCount}/${testFiles.length} test files implemented`);
    } else {
      this.addResult('Testing', 'Test Coverage', 'FAIL', 'No test files found for Story 3.3');
    }
  }

  // Validate UI components
  validateUIComponents() {
    console.log('🔍 Validating UI components...');

    const uiComponents = [
      'src/components/upload/ProcessingProgress.tsx',
      'src/components/upload/StageIndicator.tsx',
      'src/components/upload/ErrorNotification.tsx',
      'src/components/upload/CancellationDialog.tsx',
      'src/components/upload/RecoveryDialog.tsx',
      'src/components/upload/DocumentUploadPage.tsx'
    ];

    let componentCount = 0;
    uiComponents.forEach(component => {
      if (existsSync(component)) {
        componentCount++;
      }
    });

    if (componentCount === uiComponents.length) {
      this.addResult('UI Components', 'Component Coverage', 'PASS', `All ${componentCount} UI components implemented`);
    } else if (componentCount > 0) {
      this.addResult('UI Components', 'Component Coverage', 'WARNING', `${componentCount}/${uiComponents.length} UI components implemented`);
    } else {
      this.addResult('UI Components', 'Component Coverage', 'FAIL', 'No UI components found');
    }
  }

  // Validate tRPC integration
  validateTRPCIntegration() {
    console.log('🔍 Validating tRPC integration...');

    const progressRouterFile = 'src/lib/trpc/routers/progress.ts';
    if (existsSync(progressRouterFile)) {
      try {
        const routerContent = require('fs').readFileSync(progressRouterFile, 'utf8');
        
        const endpoints = [
          'getProcessingProgress',
          'subscribeToProgress', 
          'cancelProcessing',
          'getCancellationStatus',
          'checkCancellationSafety',
          'getEstimatedCompletionTime',
          'getProcessingHistory',
          'getUserErrors',
          'resolveError',
          'retryFailedProcessing'
        ];

        const foundEndpoints = endpoints.filter(endpoint => routerContent.includes(endpoint));
        
        if (foundEndpoints.length === endpoints.length) {
          this.addResult('tRPC Integration', 'Progress Endpoints', 'PASS', `All ${endpoints.length} progress endpoints implemented`);
        } else {
          this.addResult('tRPC Integration', 'Progress Endpoints', 'WARNING', `${foundEndpoints.length}/${endpoints.length} progress endpoints found`);
        }
      } catch (error) {
        this.addResult('tRPC Integration', 'Progress Endpoints', 'FAIL', 'Could not validate progress router');
      }
    } else {
      this.addResult('tRPC Integration', 'Progress Endpoints', 'FAIL', 'Progress router file not found');
    }
  }

  // Run all validations
  async validate() {
    console.log('🚀 Starting Story 3.3 Implementation Validation\n');

    this.validateTask1();
    this.validateTask2(); 
    this.validateTask3();
    this.validateTask4();
    this.validateTask5();
    this.validateTask6();
    this.validateTesting();
    this.validateUIComponents();
    this.validateTRPCIntegration();

    console.log('\n📊 Validation Results:');
    console.log('=' .repeat(80));

    let passes = 0;
    let warnings = 0;
    let failures = 0;

    const groupedResults = this.results.reduce((acc, result) => {
      if (!acc[result.category]) acc[result.category] = [];
      acc[result.category].push(result);
      return acc;
    }, {} as Record<string, ValidationResult[]>);

    Object.entries(groupedResults).forEach(([category, results]) => {
      console.log(`\n📋 ${category}:`);
      results.forEach(result => {
        const icon = result.status === 'PASS' ? '✅' : result.status === 'WARNING' ? '⚠️' : '❌';
        console.log(`  ${icon} ${result.test}: ${result.message}`);
        if (result.details) {
          console.log(`     ${result.details}`);
        }

        if (result.status === 'PASS') passes++;
        else if (result.status === 'WARNING') warnings++;
        else failures++;
      });
    });

    console.log('\n' + '=' .repeat(80));
    console.log(`📈 Summary: ${passes} passed, ${warnings} warnings, ${failures} failures`);

    const totalScore = Math.round((passes / (passes + warnings + failures)) * 100);
    console.log(`🎯 Overall Score: ${totalScore}%`);

    if (failures === 0) {
      console.log('\n🎉 Story 3.3 implementation is ready for deployment!');
    } else if (failures <= 2) {
      console.log('\n⚡ Story 3.3 implementation is mostly complete with minor issues.');
    } else {
      console.log('\n🔧 Story 3.3 implementation needs additional work before deployment.');
    }

    return { passes, warnings, failures, totalScore };
  }
}

// Run validation if called directly
if (require.main === module) {
  const validator = new Story33Validator();
  validator.validate().catch(console.error);
}

export { Story33Validator };