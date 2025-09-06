import { Resend } from 'resend'
import { config } from '@/lib/config'

// Initialize Resend only if API key is available
export const resend = config.resend.apiKey ? new Resend(config.resend.apiKey) : null

export interface EmailTemplate {
  to: string
  subject: string
  html: string
  from?: string
}

export class EmailService {
  /**
   * Send email verification email
   */
  static async sendVerificationEmail(
    email: string, 
    verificationUrl: string,
    name?: string
  ): Promise<void> {
    if (!resend) {
      console.warn('Resend API key not configured, skipping email verification')
      return
    }

    const template = this.createVerificationEmailTemplate(email, verificationUrl, name)
    
    try {
      await resend.emails.send({
        from: 'AnyExam AI <noreply@anyexam.ai>',
        to: template.to,
        subject: template.subject,
        html: template.html,
      })
    } catch (error) {
      console.error('Failed to send verification email:', error)
      throw new Error('Failed to send verification email')
    }
  }

  /**
   * Create email verification template
   */
  private static createVerificationEmailTemplate(
    email: string,
    verificationUrl: string,
    name?: string
  ): EmailTemplate {
    const displayName = name || 'there'
    
    return {
      to: email,
      subject: 'Verify your AnyExam AI account',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Verify your AnyExam AI account</title>
        </head>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
            <h1 style="color: white; margin: 0; font-size: 28px;">Welcome to AnyExam AI!</h1>
          </div>
          
          <div style="background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
            <h2 style="color: #333; margin-bottom: 20px;">Hi ${displayName},</h2>
            
            <p style="font-size: 16px; margin-bottom: 20px;">
              Thank you for signing up for AnyExam AI! We're excited to help you on your learning journey with AI-powered exam preparation.
            </p>
            
            <p style="font-size: 16px; margin-bottom: 25px;">
              To get started, please verify your email address by clicking the button below:
            </p>
            
            <div style="text-align: center; margin: 30px 0;">
              <a href="${verificationUrl}" 
                 style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); 
                        color: white; 
                        text-decoration: none; 
                        padding: 15px 30px; 
                        border-radius: 25px; 
                        font-size: 16px; 
                        font-weight: bold; 
                        display: inline-block; 
                        box-shadow: 0 2px 10px rgba(0,0,0,0.2);">
                Verify Email Address
              </a>
            </div>
            
            <p style="font-size: 14px; color: #666; margin-top: 25px;">
              If the button doesn't work, you can copy and paste this link into your browser:
            </p>
            <p style="font-size: 14px; color: #667eea; word-break: break-all;">
              ${verificationUrl}
            </p>
            
            <hr style="border: none; height: 1px; background: #e0e0e0; margin: 25px 0;">
            
            <p style="font-size: 14px; color: #666; margin-bottom: 10px;">
              Once verified, you'll be able to:
            </p>
            <ul style="font-size: 14px; color: #666; padding-left: 20px;">
              <li>Access personalized AI-generated exams</li>
              <li>Track your learning progress</li>
              <li>Get instant feedback on your performance</li>
              <li>Save and review your exam history</li>
            </ul>
            
            <p style="font-size: 14px; color: #666; margin-top: 25px;">
              If you didn't create an account with us, you can safely ignore this email.
            </p>
            
            <p style="font-size: 14px; color: #666; margin-top: 20px;">
              Best regards,<br>
              The AnyExam AI Team
            </p>
          </div>
          
          <div style="text-align: center; margin-top: 20px; padding: 20px;">
            <p style="font-size: 12px; color: #999;">
              This email was sent to ${email}. 
              If you have questions, contact us at support@anyexam.ai
            </p>
          </div>
        </body>
        </html>
      `,
    }
  }

  /**
   * Send password reset email (for future use)
   */
  static async sendPasswordResetEmail(
    email: string, 
    resetUrl: string,
    name?: string
  ): Promise<void> {
    if (!resend) {
      console.warn('Resend API key not configured, skipping password reset email')
      return
    }

    const displayName = name || 'there'
    
    try {
      await resend.emails.send({
        from: 'AnyExam AI <noreply@anyexam.ai>',
        to: email,
        subject: 'Reset your AnyExam AI password',
        html: `
          <!DOCTYPE html>
          <html>
          <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <h1>Password Reset Request</h1>
            <p>Hi ${displayName},</p>
            <p>You requested to reset your password for your AnyExam AI account.</p>
            <p>Click the button below to reset your password:</p>
            <a href="${resetUrl}" style="background: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; display: inline-block; margin: 20px 0;">Reset Password</a>
            <p>If you didn't request this, you can safely ignore this email.</p>
            <p>This link will expire in 1 hour.</p>
          </body>
          </html>
        `,
      })
    } catch (error) {
      console.error('Failed to send password reset email:', error)
      throw new Error('Failed to send password reset email')
    }
  }
}