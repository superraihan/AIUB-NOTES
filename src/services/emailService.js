const nodemailer = require('nodemailer');
require('dotenv').config();

const fs = require('fs');
const path = require('path');

const logEmailStatus = (msg) => {
    const logPath = path.join(__dirname, '../../email-delivery.log');
    const timestamp = new Date().toISOString();
    fs.appendFileSync(logPath, `[${timestamp}] ${msg}\n`);
};

// Returns true when SMTP credentials are present in .env
const isEmailConfigured = () => {
    return !!(process.env.EMAIL_USER && process.env.EMAIL_PASS);
};

// Create the transporter lazily and only when credentials exist,
// so a missing configuration fails fast with a clear message
// instead of the cryptic "Missing credentials for PLAIN" SMTP error.
let transporter = null;
const getTransporter = () => {
    if (!isEmailConfigured()) return null;
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: process.env.EMAIL_HOST || 'smtp.gmail.com', // Default to Gmail
            port: parseInt(process.env.EMAIL_PORT) || 587,
            secure: parseInt(process.env.EMAIL_PORT) === 465, // true for 465, false for other ports (587 uses STARTTLS)
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            },
            tls: {
                rejectUnauthorized: true // Gmail requires valid certificates
            }
        });
    }
    return transporter;
};

const emailNotConfiguredWarning = (to) => {
    const msg = `SKIPPED: Email to ${to} NOT sent. SMTP is not configured. ` +
        `Set EMAIL_HOST / EMAIL_PORT / EMAIL_USER / EMAIL_PASS in .env to enable real delivery.`;
    logEmailStatus(msg);
    console.log(`\n>>> ⚠️ ${msg} <<<\n`);
};

const sendVerificationEmail = async (to, code) => {
    if (!isEmailConfigured()) {
        emailNotConfiguredWarning(to);
        return false;
    }
    try {
        const info = await getTransporter().sendMail({
            from: `AIUB Notes <${process.env.EMAIL_USER}>`, // More professional sender format
            to: to,
            subject: 'AIUB Library Verification Code',
            html: `
                <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f3f4f6; padding: 40px 20px;">
                    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.05);">
                        <div style="background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 30px 20px; text-align: center;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 700; letter-spacing: 1px;">AIUB NOTES</h1>
                        </div>
                        <div style="padding: 40px 30px; text-align: center;">
                            <h2 style="color: #1f2937; margin-top: 0; font-size: 24px;">Verify Your Account</h2>
                            <p style="color: #6b7280; font-size: 16px; line-height: 1.6; margin-bottom: 30px;">
                                Welcome to AIUB Notes! <br>Use the code below to complete your registration.
                            </p>
                            <div style="background-color: #f5f3ff; border: 2px dashed #8b5cf6; border-radius: 12px; padding: 20px; display: inline-block; margin-bottom: 30px;">
                                <span style="font-size: 36px; font-weight: 800; color: #7c3aed; letter-spacing: 8px; font-family: monospace;">${code}</span>
                            </div>
                            <p style="color: #9ca3af; font-size: 14px; margin-top: 0;">
                                If you did not request this, please ignore this email.
                            </p>
                        </div>
                        <div style="background-color: #f9fafb; padding: 20px; text-align: center; border-top: 1px solid #e5e7eb;">
                            <p style="color: #d1d5db; font-size: 12px; margin: 0;">
                                &copy; ${new Date().getFullYear()} AIUB Notes
                            </p>
                        </div>
                    </div>
                </div>
            `
        });
        logEmailStatus(`SUCCESS: Verification email sent to ${to}. ID: ${info.messageId}`);
        return true;
    } catch (error) {
        logEmailStatus(`ERROR: Failed to send verification email to ${to}. Reason: ${error.message}`);
        console.error('Error sending email:', error);
        return false;
    }
};


const sendPasswordResetEmail = async (to, code) => {
    if (!isEmailConfigured()) {
        emailNotConfiguredWarning(to);
        return false;
    }
    try {
        const info = await getTransporter().sendMail({
            from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
            to: to,
            subject: 'AIUB Library Password Reset',
            html: `
                <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f3f4f6; padding: 40px 20px;">
                    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.05);">
                        <div style="background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 30px 20px; text-align: center;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 700; letter-spacing: 1px;">AIUB NOTES</h1>
                        </div>
                        <div style="padding: 40px 30px; text-align: center;">
                            <h2 style="color: #1f2937; margin-top: 0; font-size: 24px;">Reset Your Password</h2>
                            <p style="color: #6b7280; font-size: 16px; line-height: 1.6; margin-bottom: 30px;">
                                We received a request to reset your password. <br>Use the code below to reset it:
                            </p>
                            <div style="background-color: #f5f3ff; border: 2px dashed #8b5cf6; border-radius: 12px; padding: 20px; display: inline-block; margin-bottom: 30px;">
                                <span style="font-size: 36px; font-weight: 800; color: #7c3aed; letter-spacing: 8px; font-family: monospace;">${code}</span>
                            </div>
                            <p style="color: #9ca3af; font-size: 14px; margin-top: 0;">
                                This code will expire in 15 minutes.
                            </p>
                            <p style="color: #9ca3af; font-size: 14px; margin-top: 5px;">
                                If you did not request this, please ignore this email.
                            </p>
                        </div>
                        <div style="background-color: #f9fafb; padding: 20px; text-align: center; border-top: 1px solid #e5e7eb;">
                            <p style="color: #d1d5db; font-size: 12px; margin: 0;">
                                &copy; ${new Date().getFullYear()} AIUB Notes
                            </p>
                        </div>
                    </div>
                </div>
            `
        });
        logEmailStatus(`SUCCESS: Password reset email sent to ${to}. ID: ${info.messageId}`);
        return true;
    } catch (error) {
        logEmailStatus(`ERROR: Failed to send password reset email to ${to}. Reason: ${error.message}`);
        console.error('Error sending reset email:', error);
        return false;
    }
};

// Sends a plain test email so SMTP credentials can be verified quickly
// (used by POST /api/email-test, admin only)
const sendTestEmail = async (to) => {
    if (!isEmailConfigured()) {
        emailNotConfiguredWarning(to);
        return false;
    }
    try {
        const info = await getTransporter().sendMail({
            from: `AIUB Notes <${process.env.EMAIL_USER}>`,
            to: to,
            subject: 'AIUB Notes - SMTP Test',
            text: 'If you received this email, your SMTP configuration works. Verification codes will now be delivered to student mailboxes.'
        });
        logEmailStatus(`SUCCESS: Test email sent to ${to}. ID: ${info.messageId}`);
        return true;
    } catch (error) {
        logEmailStatus(`ERROR: Failed to send test email to ${to}. Reason: ${error.message}`);
        console.error('Error sending test email:', error);
        return false;
    }
};

module.exports = { sendVerificationEmail, sendPasswordResetEmail, sendTestEmail, isEmailConfigured };
