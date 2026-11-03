const workerReferenceCheckTemplate = (reference, content) => `
<mjml>
  <mj-body background-color="#f4f4f4">
    <mj-section>
      <mj-column>
        <mj-image width="120px" src="https://dummyimage.com/120x40/007bff/fff&text=AECUS+Care" alt="AECUS Care" />
        <mj-divider border-color="#007bff" />
        <mj-text font-size="22px" font-weight="bold" color="#222">Reference Check Request</mj-text>
      </mj-column>
    </mj-section>
    <mj-section background-color="#fff" border-radius="8px" padding="20px">
      <mj-column>
        <mj-text font-size="16px">${content.greeting}</mj-text>
        <mj-text font-size="16px">${content.introduction}</mj-text>
        <mj-text font-size="16px">${content.instructions}</mj-text>
        <mj-text font-size="15px" font-weight="bold">Reference Details:</mj-text>
        <mj-table>
      <tr>
  <td><strong>Candidate:</strong></td>
  <td>${[reference.worker.firstName, reference.worker.lastName].filter(Boolean).join(' ') || 'N/A'}</td>
</tr>
          <tr>
            <td><strong>Your Name:</strong></td>
            <td>${reference.referenceInfo.name}</td>
          </tr>
          <tr>
            <td><strong>Company:</strong></td>
            <td>${reference.referenceInfo.company || 'N/A'}</td>
          </tr>
          <tr>
            <td><strong>Position:</strong></td>
            <td>${reference.referenceInfo.position || 'N/A'}</td>
          </tr>
        </mj-table>
        <mj-button href="${content.referenceLink}" background-color="#007bff" color="#fff" font-size="16px" border-radius="5px" padding="20px 0">Complete Reference Check</mj-button>
        <mj-text font-size="13px" color="#888">This link will expire in 14 days. If you have any issues accessing the form, please contact our support team.</mj-text>
      </mj-column>
    </mj-section>
    <mj-section>
      <mj-column>
        <mj-text font-size="13px" color="#666">${content.footer}</mj-text>
        <mj-text font-size="12px" color="#aaa">This is an automated message. Please do not reply to this email.</mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

module.exports = { workerReferenceCheckTemplate };
