const mongoose = require('mongoose');

const upcomingHolidaysSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  description: { type: String, trim: true, maxlength: 255 },
}, { timestamps: true });

module.exports = mongoose.model('UpcomingHoliday', upcomingHolidaysSchema);
