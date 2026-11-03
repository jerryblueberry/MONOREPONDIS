// services/parsers/ParserFactory.js
const LicenseParser = require('./LicenseParser');
const WorkingWithChildrenParser = require('../parser/workingWithChildParser');

const PARSER_MAP = {
  license: LicenseParser,
  workingWithChildren: WorkingWithChildrenParser,
  // Add more document types here
};

class ParserFactory {
  static getParser(documentType) {
    const Parser = PARSER_MAP[documentType];
    if (!Parser) {
      throw new Error(`Unsupported document type: ${documentType}`);
    }
    return Parser;
  }

  static getSupportedDocumentTypes() {
    return Object.keys(PARSER_MAP);
  }
}

module.exports = ParserFactory;