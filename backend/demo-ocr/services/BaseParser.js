// services/parsers/BaseParser.js
class BaseParser {
    static extractInfo(text) {
      throw new Error('extractInfo() must be implemented by subclass');
    }
  
    static formatDate(dateStr) {
      // Handle multiple date formats (DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY)
      const [day, month, year] = dateStr.split(/[\/\-\.]/);
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
  
    static normalizeText(text) {
      return text
        .replace(/[^a-zA-Z0-9\s\/\-:\.]/g, ' ')
        .replace(/\s+/g, ' ')
        .toLowerCase();
    }
  
    static capitalizeWords(str) {
      return str.split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
    }
  }
  
  module.exports = BaseParser;