const nodemailer = require('nodemailer');
const mjml2html = require('mjml');
const { signupVerificationTemplate } = require('../emailTemplates/sign-upVerification');
const { forgetPasswordTemplate } = require('../emailTemplates/forgetPasswordTemplate');
const { workerReferenceCheckTemplate } = require('../emailTemplates/worker-reference-checkTemplate');

let transporter = null;

const fromAddress = () => {
  const address = process.env.EMAIL_FROM || process.env.EMAIL_USER;
  if (!address) {
    throw new Error('EMAIL_FROM is not set');
  }
  return `AECUS Care <${address}>`;
};

const getTransporter = () => {
  if (transporter) return transporter;

  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  if (!user || !pass) {
    throw new Error('EMAIL_USER and EMAIL_PASS are required');
  }

  transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT || '587', 10),
    secure: process.env.EMAIL_SECURE === 'true',
    auth: { user, pass },
    pool: true,
    maxConnections: 5,
    maxMessages: 100
  });

  transporter.verify((error) => {
    if (error) {
      console.error('Email transporter verification failed:', error.message);
    } else {
      console.log('Email transporter ready');
    }
  });

  return transporter;
};

const sendMail = async (mailOptions) => {
  const mailTransporter = getTransporter();
  const retries = process.env.NODE_ENV === 'production' ? 1 : 3;
  let lastError;

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      return await mailTransporter.sendMail(mailOptions);
    } catch (error) {
      lastError = error;
      console.error(`Email attempt ${attempt}/${retries} failed: ${error.message}`);
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      }
    }
  }

  const failure = new Error(lastError?.message || 'Email sending failed');
  failure.code = lastError?.code;
  throw failure;
};

const deliver = async ({ to, subject, html }) => {
  const from = fromAddress();
  try {
    const result = await sendMail({ from, to, subject, html });
    console.log(`Email sent to ${to} from ${from}. Subject: ${subject}`);
    return { success: true, messageId: result?.messageId };
  } catch (error) {
    console.error(`Email to ${to} failed: ${error.message}`);
    if (process.env.NODE_ENV === 'production') {
      return { success: false, error: error.message, errorCode: error.code };
    }
    throw error;
  }
};

const sendRegistrationMail = async ({ email, subject, message }) => {
  const { html } = mjml2html(signupVerificationTemplate(email, message));
  return deliver({ to: email, subject, html });
};

const forgotPasswordMail = async ({ email, subject, otp }) => {
  const { html } = mjml2html(forgetPasswordTemplate(email, otp));
  return deliver({ to: email, subject, html });
};

const sendReferenceCheckMail = async ({ email, subject, content, reference }) => {
  const { html } = mjml2html(workerReferenceCheckTemplate(reference, content));
  return deliver({ to: email, subject, html });
};

const sendTeamInviteMail = async ({ email, acceptUrl, role, orgName }) => {
  const safeOrg = String(orgName || 'an organisation').replace(/[<>&]/g, '');
  const safeRole = String(role || 'staff');
  const html = `
    <div style="font-family: system-ui, sans-serif; line-height: 1.5; color: #111;">
      <h1 style="font-size: 20px;">You're invited to join ${safeOrg}</h1>
      <p>You have been invited as <strong>${safeRole}</strong> on AECUS Care.</p>
      <p>Create or sign in to your client account with this email, then open the link below to accept:</p>
      <p><a href="${acceptUrl}">Accept invitation</a></p>
      <p style="color:#555;font-size:14px;">This link expires in 7 days.</p>
    </div>
  `;
  return deliver({
    to: email,
    subject: `Team invitation — ${safeOrg}`,
    html,
  });
};

module.exports = {
  sendRegistrationMail,
  forgotPasswordMail,
  sendReferenceCheckMail,
  sendTeamInviteMail,
  deliver,
  sendMail,
};
