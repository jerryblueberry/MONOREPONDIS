// Utility for generating reference check email HTML

function generateReferenceCheckEmailHTML(content, reference) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Reference Check Request</title>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #f4f4f4; padding: 20px; text-align: center; border-radius: 5px; }
        .content { padding: 20px 0; }
        .button { display: inline-block; padding: 12px 24px; background: #007bff; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
        .footer { font-size: 12px; color: #666; border-top: 1px solid #eee; padding-top: 20px; margin-top: 30px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Reference Check Request</h1>
        </div>
        <div class="content">
          <p>${content.greeting}</p>
          <p>${content.introduction}</p>
          <p>${content.instructions}</p>
          <p><strong>Reference Details:</strong></p>
          <ul>
            <li><strong>Candidate:</strong> ${reference.worker.name || 'N/A'}</li>
            <li><strong>Your Name:</strong> ${reference.referenceInfo.name}</li>
            <li><strong>Company:</strong> ${reference.referenceInfo.company || 'N/A'}</li>
            <li><strong>Position:</strong> ${reference.referenceInfo.position || 'N/A'}</li>
          </ul>
          <p style="text-align: center;">
            <a href="${content.referenceLink}" class="button">Complete Reference Check</a>
          </p>
          <p><small>This link will expire in 14 days. If you have any issues accessing the form, please contact our support team.</small></p>
        </div>
        <div class="footer">
          <p>${content.footer}</p>
          <p>This is an automated message. Please do not reply to this email.</p>
        </div>
      </div>
    </body>
    </html>
  `;
}

module.exports = { generateReferenceCheckEmailHTML }; 