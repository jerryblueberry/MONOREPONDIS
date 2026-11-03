// services/parsers/LicenseParser.js
const BaseParser = require('../BaseParser');

class LicenseParser extends BaseParser {
  static extractInfo(text) {
    const normalizedText = this.normalizeText(text);
    
    // Extract dates first as they have special handling
    const { issueDate, expiryDate } = this.extractDates(normalizedText);
    
    const patterns = {
      licenseNo: this.getLicenseNumberPattern(),
      name: /other names\s*([a-z]+\s[a-z]+)/i,
      gender: /sex[^a-z]*([mf]|male|female)/i,
      dob: /date of birth[^0-9]*([0-9]{2}[\/\-\.][0-9]{2}[\/\-\.][0-9]{4})/i,
      county: /county of residence\s*([a-z]+\s[a-z]+)/i,
      idNo: /national id.*?([a-z]{2}\s*[a-z]{2}\s*\d+)/i,
      bloodGroup: /blood group.*?([a-z]\+?)/i
    };

    const result = { issueDate, expiryDate };
    
    for (const [field, pattern] of Object.entries(patterns)) {
      const value = this.extractField(normalizedText, pattern, field);
      if (value) result[field] = value;
    }

    return result;
  }

  static extractDates(text) {
    const dateLineMatch = text.match(
      /date of issue.*?date of expiry.*?county of residence\s*([0-9\.]+\s+[0-9\.]+)/i
    );
    
    if (dateLineMatch?.[1]) {
      const dates = dateLineMatch[1].trim().split(/\s+/);
      return {
        issueDate: dates[0] ? this.formatDate(dates[0]) : undefined,
        expiryDate: dates[1] ? this.formatDate(dates[1]) : undefined
      };
    }
    return {};
  }

  static getLicenseNumberPattern() {
    return /(?:dl|license)\s*(\w{1,3}\s*\d{5,10})/i;
  }

  static extractField(text, pattern, fieldName) {
    const match = text.match(pattern);
    if (!match?.[1]) return null;

    const value = match[1].trim();
    
    switch(fieldName) {
      case 'licenseNo':
        return this.formatLicenseNumber(value);
      case 'name':
      case 'county':
        return this.capitalizeWords(value);
      case 'gender':
        return this.normalizeGender(value);
      case 'idNo':
        return value.toUpperCase().replace(/\s+/g, ' ');
      default:
        return value;
    }
  }

  static formatLicenseNumber(value) {
    const formatted = value.toUpperCase().replace(/\s+/g, ' ');
    return formatted.startsWith('DL') ? formatted : `DL ${formatted}`;
  }

  static normalizeGender(gender) {
    const genderMap = {
      'm': 'Male',
      'male': 'Male',
      'f': 'Female',
      'female': 'Female'
    };
    return genderMap[gender.toLowerCase()] || gender;
  }
}

module.exports = LicenseParser;