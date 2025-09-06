'use client';

import { ReactNode } from 'react';
import { Progress } from '@/components/ui/progress';
import { ProcessingStage } from '@/types/processing-progress';
import { cn } from '@/lib/utils';

interface StageIndicatorProps {
  stage: ProcessingStage;
  isActive: boolean;
  icon: ReactNode;
  showProgress?: boolean;
  className?: string;
}

export function StageIndicator({
  stage,
  isActive,
  icon,
  showProgress = true,
  className
}: StageIndicatorProps) {
  const getStageDisplayName = (stageName: string): string => {
    const displayNames: Record<string, string> = {
      'PARSING': 'Document Parsing',
      'EMBEDDING': 'Content Analysis', 
      'ANALYSIS': 'Quality Assessment',
      'COMPLETED': 'Processing Complete'
    };
    return displayNames[stageName] || stageName;
  };

  const getStageDescription = (stageName: string): string => {
    const descriptions: Record<string, string> = {
      'PARSING': 'Extracting text and structure from your document',
      'EMBEDDING': 'Converting content into searchable format',
      'ANALYSIS': 'Analyzing content quality and educational value',
      'COMPLETED': 'Your document is ready for exam generation'
    };
    return descriptions[stageName] || stage.stage_metadata?.description || '';
  };

  const formatDuration = (started: Date, completed: Date | null): string => {
    if (!started) return '';
    
    const end = completed || new Date();
    const durationMs = end.getTime() - started.getTime();
    const seconds = Math.round(durationMs / 1000);
    
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.round(seconds / 60)}m ${seconds % 60}s`;
    return `${Math.round(seconds / 3600)}h ${Math.round((seconds % 3600) / 60)}m`;
  };

  const getStageStatus = (): 'pending' | 'active' | 'completed' | 'error' => {
    if (stage.error_message) return 'error';
    if (stage.completed_at) return 'completed';
    if (isActive || stage.progress_percent > 0) return 'active';
    return 'pending';
  };

  const status = getStageStatus();

  return (
    <div className={cn(
      'relative p-3 rounded-lg border-2 transition-all duration-200',
      {
        'border-blue-200 bg-blue-50': status === 'active',
        'border-green-200 bg-green-50': status === 'completed',
        'border-red-200 bg-red-50': status === 'error',
        'border-gray-200 bg-gray-50': status === 'pending',
      },
      className
    )}>
      <div className="flex items-start space-x-3">
        {/* Stage Icon */}
        <div className={cn(
          'flex-shrink-0 p-1 rounded-full',
          {
            'bg-blue-100': status === 'active',
            'bg-green-100': status === 'completed',
            'bg-red-100': status === 'error',
            'bg-gray-100': status === 'pending',
          }
        )}>
          {icon}
        </div>

        {/* Stage Content */}
        <div className="flex-1 min-w-0">
          {/* Stage Header */}
          <div className="flex items-center justify-between mb-1">
            <h4 className={cn(
              'text-sm font-medium truncate',
              {
                'text-blue-900': status === 'active',
                'text-green-900': status === 'completed',
                'text-red-900': status === 'error',
                'text-gray-600': status === 'pending',
              }
            )}>
              {getStageDisplayName(stage.stage_name)}
            </h4>

            {/* Progress Percentage */}
            <span className={cn(
              'text-xs font-medium px-2 py-1 rounded-full',
              {
                'bg-blue-100 text-blue-800': status === 'active',
                'bg-green-100 text-green-800': status === 'completed',
                'bg-red-100 text-red-800': status === 'error',
                'bg-gray-100 text-gray-600': status === 'pending',
              }
            )}>
              {stage.error_message ? 'Error' : `${stage.progress_percent}%`}
            </span>
          </div>

          {/* Stage Description */}
          <p className={cn(
            'text-xs mb-2',
            {
              'text-blue-700': status === 'active',
              'text-green-700': status === 'completed',
              'text-red-700': status === 'error',
              'text-gray-500': status === 'pending',
            }
          )}>
            {stage.error_message || getStageDescription(stage.stage_name)}
          </p>

          {/* Progress Bar */}
          {showProgress && !stage.error_message && (
            <div className="mb-2">
              <Progress 
                value={stage.progress_percent} 
                className={cn(
                  'h-1',
                  {
                    '[&>div]:bg-blue-500': status === 'active',
                    '[&>div]:bg-green-500': status === 'completed',
                    '[&>div]:bg-gray-400': status === 'pending',
                  }
                )}
              />
            </div>
          )}

          {/* Stage Timing */}
          <div className="flex items-center justify-between text-xs">
            <div className={cn(
              'flex items-center space-x-2',
              {
                'text-blue-600': status === 'active',
                'text-green-600': status === 'completed',
                'text-red-600': status === 'error',
                'text-gray-400': status === 'pending',
              }
            )}>
              {stage.started_at && (
                <span>
                  {status === 'completed' ? 'Completed in' : 'Running for'}{' '}
                  {formatDuration(stage.started_at, stage.completed_at)}
                </span>
              )}
              {!stage.started_at && status === 'pending' && (
                <span>Waiting to start</span>
              )}
            </div>

            {/* Estimated Time */}
            {status === 'active' && stage.estimated_duration_seconds > 0 && (
              <span className="text-blue-600">
                ~{Math.round(stage.estimated_duration_seconds * (100 - stage.progress_percent) / 100)}s remaining
              </span>
            )}
          </div>

          {/* Stage Metadata Display */}
          {isActive && stage.stage_metadata && Object.keys(stage.stage_metadata).length > 1 && (
            <div className="mt-2 p-2 bg-white bg-opacity-50 rounded text-xs">
              <details className="cursor-pointer">
                <summary className="font-medium">Stage Details</summary>
                <div className="mt-1 space-y-1">
                  {Object.entries(stage.stage_metadata)
                    .filter(([key]) => !['description', 'status'].includes(key))
                    .map(([key, value]) => (
                      <div key={key} className="flex justify-between">
                        <span className="capitalize">{key.replace(/_/g, ' ')}:</span>
                        <span className="font-mono">
                          {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                        </span>
                      </div>
                    ))}
                </div>
              </details>
            </div>
          )}
        </div>
      </div>

      {/* Active Stage Animation */}
      {status === 'active' && (
        <div className="absolute inset-0 rounded-lg border-2 border-blue-300 animate-pulse" />
      )}
    </div>
  );
}