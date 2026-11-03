const Tesseract = require('tesseract.js');
const fs = require('fs');
const axios = require('axios');
const pdfParse = require('pdf-parse');
const fileType = require('file-type');

class VisionService {
  async detectTextFromImage(buffer) {
    const result = await Tesseract.recognize(buffer, 'eng');
    return result.data.text;
  }

  async extractTextFromPdf(buffer) {
    const data = await pdfParse(buffer);
    return data.text;
  }

  async detectTextFromUrl(url) {
    const response = await axios.get(url, { responseType: 'arraybuffer' });
    const buffer = Buffer.from(response.data, 'binary');
    const type = await fileType.fromBuffer(buffer);

    if (type.mime.includes('pdf')) {
      return await this.extractTextFromPdf(buffer);
    } else if (type.mime.startsWith('image')) {
      return await this.detectTextFromImage(buffer);
    } else {
      throw new Error('Unsupported file type');
    }
  }
}

module.exports = new VisionService();
