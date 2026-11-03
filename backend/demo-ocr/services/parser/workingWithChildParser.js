// services/parsers/WorkingWithChildrenParser.js
const BaseParser = require('../BaseParser');

class WorkingWithChildrenParser extends BaseParser {
  static extractInfo(text) {
    const normalizedText = this.normalizeText(text);
    
    const patterns = {
      certificateNumber: this.getCertificateNumberPattern(),
      // fullName: /(?:full name|name of applicant)[\s:]*([a-z]{2,}\s[a-z]{2,})/i,
      // dob: /(?:date of birth|dob)[\s:]*([0-9]{2}[\/\-\.][0-9]{2}[\/\-\.][0-9]{4})/i,
      issueDate: /(?:issue date|date issued)[\s:]*([0-9]{2}[\/\-\.][0-9]{2}[\/\-\.][0-9]{4})/i,
      expiryDate: /(?:expiry date|valid until)[\s:]*([0-9]{2}[\/\-\.][0-9]{2}[\/\-\.][0-9]{4})/i,
      verificationNumber: /(?:verification number|check number)[\s:]*([a-z0-9-]{8,20})/i,
      organization: /(?:organization|employer)[\s:]*([a-z]{2,}(?:\s[a-z]{2,})*)/i
    };

    const result = {};
    
    for (const [field, pattern] of Object.entries(patterns)) {
      const value = this.extractField(normalizedText, pattern, field);
      if (value) result[field] = value;
    }

    return result;
  }

  static getCertificateNumberPattern() {
    return /(?:certificate|card|number)[\s:]*([a-z0-9-]{8,20})/i;
  }

  static extractField(text, pattern, fieldName) {
    const match = text.match(pattern);
    if (!match?.[1]) return null;

    const value = match[1].trim();
    
    switch(fieldName) {
      case 'fullName':
      case 'organization':
        return this.capitalizeWords(value);
      case 'certificateNumber':
      case 'verificationNumber':
        return value.toUpperCase();
      default:
        return value;
    }
  }
}

module.exports = WorkingWithChildrenParser;