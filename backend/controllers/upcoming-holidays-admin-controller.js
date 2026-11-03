const expressAsyncHandler = require('express-async-handler');
const UpcomingHoliday = require('../models/upcoming-holidays-model');

/**
 * @desc    Create a new upcoming holiday
 * @route   POST /api/v1/upcoming-holidays/create
 * @access  Admin
 */
exports.createUpcomingHoliday = expressAsyncHandler(async (req, res) => {
  const user = req.user._id;
  const { name, startDate, endDate, description } = req.body;

  // Basic validation
  if (!name || !startDate || !endDate) {
    return res.status(400).json({ message: 'Name, start date, and end date are required.' });
  }
  if (new Date(endDate) < new Date(startDate)) {
    return res.status(400).json({ message: 'End date cannot be before start date.' });
  }

  try {
    const upcomingHoliday = await UpcomingHoliday.create({
      user,
      name,
      startDate,
      endDate,
      description,
    });
    res.status(201).json(upcomingHoliday);
  } catch (error) {
    res.status(500).json({ message: 'Failed to create holiday', error: error.message });
  }
});




//  Get the upcoming holidays for the user
exports.getUpcomingHolidaysForUser = expressAsyncHandler(async (req, res) => {
  const user = req.user._id;
  const upcomingHolidays = await UpcomingHoliday.find({ user });
  res.status(200).json(upcomingHolidays);
});




//  Delete the upcoming holiday
exports.deleteUpcomingHoliday = expressAsyncHandler(async (req, res) => {
  const { id } = req.params;
  await UpcomingHoliday.findByIdAndDelete(id);
  res.status(200).json({ message: 'Holiday deleted successfully' });
});


//  for updating the upcoming holiday
exports.updateUpcomingHoliday = expressAsyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, startDate, endDate, description } = req.body;
  const upcomingHoliday = await UpcomingHoliday.findByIdAndUpdate(id, { name, startDate, endDate, description }, { new: true });
  res.status(200).json(upcomingHoliday);
});