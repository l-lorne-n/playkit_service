/**
 * SMS Service Utility
 * Sends verification codes via SMS to China mainland phone numbers (+86)
 */

export interface SendSMSParams {
  phoneNumber: string;  // Can be with or without +86 prefix
  code: string;         // OTP verification code
}

export interface SendSMSResult {
  success: boolean;
  message: string;
  phoneNumber: string;
  region: string;
}

/**
 * Send verification code via SMS
 * Currently supports China mainland (+86) phone numbers via spug.cc service
 *
 * @param params Phone number and verification code
 * @returns Result of SMS send operation
 */
export async function sendVerificationCodeSMS(
  params: SendSMSParams
): Promise<SendSMSResult> {
  const { phoneNumber, code } = params;

  // Environment variables
  const SMS_SERVICE_URL = process.env.SMS_SERVICE_URL || 'https://push.spug.cc/send';
  const SMS_API_KEY = process.env.SMS_API_KEY;

  if (!SMS_API_KEY) {
    console.error('[SMS] SMS_API_KEY not configured in environment variables');
    return {
      success: false,
      message: 'SMS service not configured',
      phoneNumber,
      region: 'unknown'
    };
  }

  // Check if it's a China mainland phone number
  const isChina = phoneNumber.startsWith('+86');

  if (!isChina) {
    console.log(`[SMS] Non-China phone number: ${phoneNumber}`);
    return {
      success: false,
      message: 'Only China (+86) phone numbers are supported',
      phoneNumber,
      region: 'other'
    };
  }

  // Clean phone number (remove +86 prefix)
  const cleanPhoneNumber = phoneNumber.slice(3); // Remove '+86'

  // Validate phone number format (11 digits)
  if (!/^\d{11}$/.test(cleanPhoneNumber)) {
    console.error(`[SMS] Invalid China phone number format: ${cleanPhoneNumber}`);
    return {
      success: false,
      message: 'Invalid phone number format (expected 11 digits)',
      phoneNumber,
      region: 'china'
    };
  }

  // Build SMS API URL with proper encoding
  const smsApiUrl = new URL(`${SMS_SERVICE_URL}/${SMS_API_KEY}`);
  smsApiUrl.searchParams.append('code', code);
  smsApiUrl.searchParams.append('targets', cleanPhoneNumber);

  console.log(`[SMS] Sending SMS to China number: ${cleanPhoneNumber}`);

  try {
    const smsResponse = await fetch(smsApiUrl.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': 'PlayKit-SMS-Service/1.0'
      }
    });

    if (smsResponse.ok) {
      console.log(`[SMS] Successfully sent SMS to ${cleanPhoneNumber}`);
      return {
        success: true,
        message: 'SMS sent successfully via custom service',
        phoneNumber,
        region: 'china'
      };
    } else {
      const errorText = await smsResponse.text().catch(() => 'Unknown error');
      console.error(`[SMS] Failed to send SMS: HTTP ${smsResponse.status}`, errorText);
      return {
        success: false,
        message: `Failed to send SMS: HTTP ${smsResponse.status}`,
        phoneNumber,
        region: 'china'
      };
    }
  } catch (error) {
    console.error(`[SMS] Error sending SMS:`, error);
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Error sending SMS',
      phoneNumber,
      region: 'china'
    };
  }
}

/**
 * Validate if a phone number is eligible for SMS service
 * Currently only China mainland numbers (+86) are supported
 *
 * @param phoneNumber Phone number to validate
 * @returns true if eligible, false otherwise
 */
export function isEligibleForSMS(phoneNumber: string): boolean {
  // Currently only China mainland numbers are supported
  if (!phoneNumber.startsWith('+86')) {
    return false;
  }

  const cleanNumber = phoneNumber.slice(3);
  return /^\d{11}$/.test(cleanNumber);
}
